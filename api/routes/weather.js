import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import User from '../models/User.js';
import { findCity, currentWeather, WeatherUnavailableError } from '../lib/weather.js';

// Weather for logged-in users, for the city they chose in Settings.
// Every call to OpenWeatherMap happens here on the server, so its key never reaches the browser.
const router = express.Router();
router.use(requireAuth);

// Letters (any language), spaces and the punctuation real place names use: "St. John's, NL, CA".
const CITY_PATTERN = /^[\p{L}\p{M} .,'’-]+$/u;
const MAX_CITY_LENGTH = 100;

// Each city lookup is a call to the outside service, so limit how fast one account can make them.
const lookupLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  keyGenerator: (req) => req.user.sub, // per account, not per IP: every route here needs a login
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many city lookups. Please wait a minute and try again.' },
});

// Weather is cached for 10 minutes, but still cap how often one account can ask.
const weatherLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: (req) => req.user.sub,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many weather requests. Please wait a minute and try again.' },
});

const publicLocation = (loc) =>
  loc ? { name: loc.name, region: loc.region ?? null, country: loc.country ?? null } : null;

function sendWeatherError(res, err) {
  if (err instanceof WeatherUnavailableError) return res.status(503).json({ error: err.message });
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong' });
}

// GET /api/weather/location: the saved city, or null.
router.get('/location', async (req, res) => {
  try {
    const user = await User.findById(req.user.sub).select('location');
    if (!user) return res.status(401).json({ error: 'Invalid token' });
    return res.json({ location: publicLocation(user.location) });
  } catch (err) {
    return sendWeatherError(res, err);
  }
});

// PUT /api/weather/location { city }: look the city up, then save the place that matched.
router.put('/location', lookupLimiter, async (req, res) => {
  const city = typeof req.body?.city === 'string' ? req.body.city.trim().replace(/\s+/g, ' ') : null;
  if (!city) return res.status(400).json({ error: 'Type a city, like "Austin, TX, US"' });
  if (city.length > MAX_CITY_LENGTH) {
    return res.status(400).json({ error: `City must be ${MAX_CITY_LENGTH} characters or fewer` });
  }
  if (!CITY_PATTERN.test(city)) {
    return res.status(400).json({ error: 'City can only contain letters, spaces, commas, periods, hyphens and apostrophes' });
  }

  try {
    const place = await findCity(city);
    if (!place) {
      return res.status(400).json({ error: 'City not found. Try adding the country, like "Paris, FR".' });
    }
    const user = await User.findByIdAndUpdate(
      req.user.sub,
      { location: place },
      { new: true, runValidators: true }
    ).select('location');
    if (!user) return res.status(401).json({ error: 'Invalid token' });
    return res.json({ location: publicLocation(user.location) });
  } catch (err) {
    return sendWeatherError(res, err);
  }
});

// DELETE /api/weather/location: stop showing weather.
router.delete('/location', async (req, res) => {
  try {
    await User.updateOne({ _id: req.user.sub }, { $unset: { location: 1 } });
    return res.json({ location: null });
  } catch (err) {
    return sendWeatherError(res, err);
  }
});

// GET /api/weather: the current weather for the saved city.
router.get('/', weatherLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.user.sub).select('location');
    if (!user) return res.status(401).json({ error: 'Invalid token' });
    if (!user.location) {
      return res.status(404).json({ error: 'No city set. Choose one in Settings.' });
    }
    const weather = await currentWeather(user.location);
    return res.json({ location: publicLocation(user.location), ...weather });
  } catch (err) {
    return sendWeatherError(res, err);
  }
});

export default router;
