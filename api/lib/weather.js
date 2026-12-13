// THE THIRD-PARTY API: OpenWeatherMap, called only from this server.
// The key lives in the server's environment (OPENWEATHER_API_KEY) and is never sent to the
// browser, never put in a response, and never logged (request URLs contain it, so they aren't logged).

const BASE = 'https://api.openweathermap.org';
const TIMEOUT_MS = 8000;
const CACHE_MS = 10 * 60 * 1000; // weather barely changes in 10 minutes
const CACHE_MAX = 500;

// Thrown when the weather service can't be used. The message is safe to show to users.
export class WeatherUnavailableError extends Error {
  constructor() {
    super('Weather is unavailable right now. Please try again later.');
    this.name = 'WeatherUnavailableError';
  }
}

async function callOpenWeather(path, params) {
  const key = process.env.OPENWEATHER_API_KEY;
  if (!key) {
    console.error('Weather: OPENWEATHER_API_KEY is not set');
    throw new WeatherUnavailableError();
  }
  const url = `${BASE}${path}?${new URLSearchParams({ ...params, appid: key })}`;

  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    // Timeout or network failure. Log the kind of error only: the URL holds the key.
    console.error(`Weather: request to ${path} failed (${err.name})`);
    throw new WeatherUnavailableError();
  }
  if (!res.ok) {
    console.error(`Weather: ${path} answered ${res.status}`);
    throw new WeatherUnavailableError();
  }
  try {
    return await res.json();
  } catch {
    console.error(`Weather: ${path} sent a response that isn't JSON`);
    throw new WeatherUnavailableError();
  }
}

/** Turns "Austin, TX, US" into one matched place, or null if nothing matches. */
export async function findCity(text) {
  const places = await callOpenWeather('/geo/1.0/direct', { q: text, limit: '1' });
  const place = Array.isArray(places) ? places[0] : null;
  if (!place || typeof place.lat !== 'number' || typeof place.lon !== 'number') return null;
  return {
    name: String(place.name ?? text).slice(0, 100),
    region: typeof place.state === 'string' ? place.state.slice(0, 100) : undefined,
    country: typeof place.country === 'string' ? place.country.slice(0, 2) : undefined,
    lat: place.lat,
    lon: place.lon,
  };
}

// One cache for everyone, keyed by rounded coordinates: two users in the same city share it.
const cache = new Map();

export function clearWeatherCache() {
  cache.clear();
}

/** The current weather at a saved location, in both °F and °C. */
export async function currentWeather(location) {
  const key = `${location.lat.toFixed(2)},${location.lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.weather;

  const data = await callOpenWeather('/data/2.5/weather', {
    lat: String(location.lat),
    lon: String(location.lon),
    units: 'imperial',
  });
  const temp = data?.main?.temp;
  if (typeof temp !== 'number') {
    console.error('Weather: unexpected response shape');
    throw new WeatherUnavailableError();
  }

  const toC = (f) => Math.round(((f - 32) * 5) / 9);
  const condition = data.weather?.[0] ?? {};
  // Only these fields are passed on: nothing else from the outside service reaches the browser.
  const weather = {
    tempF: Math.round(temp),
    tempC: toC(temp),
    feelsLikeF: Math.round(data.main.feels_like ?? temp),
    feelsLikeC: toC(data.main.feels_like ?? temp),
    condition: String(condition.main ?? 'Unknown'),
    description: String(condition.description ?? ''),
    isDay: String(condition.icon ?? '').endsWith('d'),
    humidity: typeof data.main.humidity === 'number' ? data.main.humidity : null,
    windMph: typeof data.wind?.speed === 'number' ? Math.round(data.wind.speed) : null,
    observedAt: typeof data.dt === 'number' ? new Date(data.dt * 1000).toISOString() : null,
  };

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value); // drop the oldest
  cache.set(key, { at: Date.now(), weather });
  return weather;
}
