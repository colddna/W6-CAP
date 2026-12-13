import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { errorHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import topicsRouter from './routes/topics.js';
import entriesRouter from './routes/entries.js';
import publicRouter from './routes/public.js';
import weatherRouter from './routes/weather.js';
import profileRouter from './routes/profile.js';

// Builds the Express app without connecting to MongoDB or listening on a port,
// so tests can import it and send requests straight to it with Supertest.
const app = express();
// Don't advertise the framework: Express adds "X-Powered-By: Express" to every response by default.
app.disable('x-powered-by');

// Which address counts as "the visitor" for the login/signup rate limits.
// On Render a request passes through 3 proxies before reaching the app:
//   visitor → Cloudflare → Render load balancer → local proxy → app
// and each one adds the address it got the request from to X-Forwarded-For.
// Trusting exactly 3 hops makes req.ip the visitor's real address:
// - trusting 1 hop picked the load balancer, and several of those take turns, so
//   attempts were split across counters and the limit never triggered;
// - a visitor who forges X-Forwarded-For only adds to the left of the list, past the
//   3 trusted hops, so they can't pick their own address to dodge the limit.
// Set TRUST_PROXY_HOPS to override; Render sets RENDER=true on its servers. Off locally.
const proxyHops = Number(process.env.TRUST_PROXY_HOPS) || (process.env.RENDER ? 3 : 0);
if (proxyHops > 0) {
  app.set('trust proxy', proxyHops);
}

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Only the Next.js site may call this API from a browser.
// CLIENT_URL can list several origins separated by commas (e.g. localhost and the live site).
const allowedOrigins = (process.env.CLIENT_URL ?? 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins }));

app.use(express.json({ limit: '200kb' }));

// The bare address has no page of its own (this is an API, not a website), so say what this is
// and where to go, instead of answering "Not found" to someone who opens the link.
app.get('/', (req, res) => {
  res.json({
    name: 'Code Vault API',
    status: 'ok',
    website: process.env.SITE_URL ?? 'https://w6-cap.vercel.app',
    try: ['/api/health', '/api/public/topics', '/api/public/entries/search?q=jwt'],
  });
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/topics', topicsRouter);
app.use('/api/entries', entriesRouter);
// Read-only routes for guests: no login, showcase vault only.
app.use('/api/public', publicRouter);
app.use('/api/weather', weatherRouter);
app.use('/api/profile', profileRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use(errorHandler);

export default app;
