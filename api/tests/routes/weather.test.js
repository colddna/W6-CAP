import request from 'supertest';
import { jest } from '@jest/globals';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../testDb.js';
import { resetRateLimits } from '../../routes/auth.js';
import { clearWeatherCache } from '../../lib/weather.js';
import User from '../../models/User.js';

// The real OpenWeatherMap is never called here: fetch is replaced with a fake that answers like it.
// A fake key is used too, so tests can check it never leaks.
const FAKE_KEY = 'test-key-1234567890abcdef';

const AUSTIN = { name: 'Austin', state: 'Texas', country: 'US', lat: 30.2711, lon: -97.7437 };
const WEATHER = {
  dt: 1700000000,
  main: { temp: 72.4, feels_like: 75.1, humidity: 40 },
  weather: [{ main: 'Clear', description: 'clear sky', icon: '01d' }],
  wind: { speed: 6.2 },
};

let fetchSpy;
// Each test sets how the fake service answers: (url) => ({ status, body }), or throws.
let fakeOpenWeather;

beforeAll(connectTestDb);

beforeEach(() => {
  process.env.OPENWEATHER_API_KEY = FAKE_KEY;
  clearWeatherCache();
  fakeOpenWeather = (url) => {
    if (url.pathname === '/geo/1.0/direct') {
      return { status: 200, body: url.searchParams.get('q').startsWith('Austin') ? [AUSTIN] : [] };
    }
    return { status: 200, body: WEATHER };
  };
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(input);
    if (url.hostname !== 'api.openweathermap.org') throw new Error(`Unexpected fetch to ${url.hostname}`);
    const { status, body } = fakeOpenWeather(url);
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
});

afterEach(async () => {
  fetchSpy.mockRestore();
  await clearTestDb();
  await resetRateLimits();
});

afterAll(disconnectTestDb);

async function signUp(email = 'example@example.com') {
  const res = await request(app).post('/api/auth/signup').send({ email, password: 'password123', name: 'Test' });
  return `Bearer ${res.body.token}`;
}
const setCity = (auth, city) => request(app).put('/api/weather/location').set('Authorization', auth).send({ city });
const getWeather = (auth) => request(app).get('/api/weather').set('Authorization', auth);

describe('weather (third-party API)', () => {
  test('every weather route needs a login', async () => {
    expect((await request(app).get('/api/weather')).status).toBe(401);
    expect((await request(app).get('/api/weather/location')).status).toBe(401);
    expect((await request(app).put('/api/weather/location').send({ city: 'Austin' })).status).toBe(401);
    expect((await request(app).delete('/api/weather/location')).status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('saving a city stores the matched place, then the weather is shown for it', async () => {
    const auth = await signUp();
    const saved = await setCity(auth, '  Austin,   TX, US ');
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ location: { name: 'Austin', region: 'Texas', country: 'US' } });

    const res = await getWeather(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      location: { name: 'Austin', region: 'Texas', country: 'US' },
      tempF: 72,
      tempC: 22,
      condition: 'Clear',
      description: 'clear sky',
      isDay: true,
      humidity: 40,
      windMph: 6,
    });
    // Coordinates are kept on the server; the browser doesn't need them.
    expect(res.body.location.lat).toBeUndefined();
  });

  test('the API key is sent to OpenWeatherMap but never appears in a response', async () => {
    const auth = await signUp();
    const saved = await setCity(auth, 'Austin');
    const weather = await getWeather(auth);

    const sentUrls = fetchSpy.mock.calls.map(([u]) => new URL(u));
    expect(sentUrls.every((u) => u.searchParams.get('appid') === FAKE_KEY)).toBe(true);
    for (const res of [saved, weather]) {
      expect(JSON.stringify(res.body)).not.toContain(FAKE_KEY);
      expect(JSON.stringify(res.headers)).not.toContain(FAKE_KEY);
    }
  });

  test('an unknown city is refused and nothing is saved', async () => {
    const auth = await signUp();
    const res = await setCity(auth, 'Notarealplace');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/City not found/);
    expect((await getWeather(auth)).status).toBe(404);
  });

  test('bad city input is refused before calling the outside service', async () => {
    const auth = await signUp();
    for (const city of ['', '   ', 'x'.repeat(101), 'Austin<script>', 'a&appid=stolen', { $ne: null }, ['Austin']]) {
      const res = await setCity(auth, city);
      expect(res.status).toBe(400);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('when OpenWeatherMap fails, the user gets a plain 503 with no details', async () => {
    const auth = await signUp();
    await setCity(auth, 'Austin');

    fakeOpenWeather = () => ({ status: 401, body: { cod: 401, message: `Invalid API key ${FAKE_KEY}` } });
    let res = await getWeather(auth);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'Weather is unavailable right now. Please try again later.' });

    fakeOpenWeather = () => {
      throw new TypeError('fetch failed');
    };
    res = await getWeather(auth);
    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toMatch(/openweather|appid|fetch failed|key/i);
  });

  test('weather is cached for 10 minutes, so repeat visits do not call the service again', async () => {
    const auth = await signUp();
    await setCity(auth, 'Austin');
    fetchSpy.mockClear();

    await getWeather(auth);
    await getWeather(auth);
    await getWeather(auth);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  test('each user only ever gets the weather for their own city', async () => {
    const me = await signUp('example@example.com');
    const them = await signUp('example2@example.com');
    await setCity(them, 'Austin');

    expect((await getWeather(me)).status).toBe(404); // my city isn't set; theirs is never used
    expect((await request(app).get('/api/weather/location').set('Authorization', me)).body).toEqual({ location: null });
  });

  test('removing the city stops the weather', async () => {
    const auth = await signUp();
    await setCity(auth, 'Austin');
    const del = await request(app).delete('/api/weather/location').set('Authorization', auth);
    expect(del.status).toBe(200);
    expect((await getWeather(auth)).status).toBe(404);
    expect((await User.findOne({ email: 'example@example.com' })).location).toBeUndefined();
  });
});
