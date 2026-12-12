import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { errorHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import topicsRouter from './routes/topics.js';
import entriesRouter from './routes/entries.js';
import publicRouter from './routes/public.js';

// Builds the Express app without connecting to MongoDB or listening on a port,
// so tests can import it and send requests straight to it with Supertest.
const app = express();

// On Render (and most hosts) requests arrive through a proxy. Trusting one proxy hop makes
// req.ip the visitor's real address, so the login/signup rate limits apply per visitor
// instead of to everyone at once. Off locally, where there is no proxy.
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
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

// TEMPORARY (rate-limit audit): shows how Render forwards the caller's own IP.
// Returns only the requester's own request details. Removed in the next commit.
app.get('/api/debug/ip', (req, res) => {
  const h = req.headers;
  res.json({
    ip: req.ip,
    ips: req.ips,
    xForwardedFor: h['x-forwarded-for'] ?? null,
    trueClientIp: h['true-client-ip'] ?? null,
    cfConnectingIp: h['cf-connecting-ip'] ?? null,
    xRealIp: h['x-real-ip'] ?? null,
    remoteAddress: req.socket.remoteAddress,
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

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use(errorHandler);

export default app;
