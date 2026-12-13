// "How to build an app like Code Vault", one entry per step, filed under NEXT.JS.
// Used by showcaseData.js (guest vault) and scripts/addBuildGuide.js (copies it into a real account).
// Order matters: the first step is Step 00.

export const BUILD_GUIDE_TOPIC_DESCRIPTION =
  'Step by step: build a full-stack app like Code Vault: Next.js frontend, Express + MongoDB API, JWT login, ranked search, deployed on Vercel and Render.';

// Steps in order. Titles get their "Step NN: " number from their position (see the bottom of the file),
// so a step can be added or moved without renumbering anything by hand.
const STEPS = [
  {
    title: 'Start here: what you need and how to use this guide',
    language: 'text',
    week: 6,
    tags: ['start', 'setup', 'accounts', 'overview'],
    prompt:
      'I want to build a full-stack app like Code Vault: a Next.js site and an Express + MongoDB API with login, per-user data, ranked search and a read-only guest mode, deployed on Vercel and Render. What accounts and tools do I need, and in what order should I build it?',
    notes:
      'These steps explain HOW and WHY, with the key code for each part. The complete working code (every file, styles included) is in the public repo: https://github.com/colddna/W6-CAP. Use both: follow a step, build it yourself (or prompt for it), then compare with the repo when you get stuck. Commit after every step that works.',
    code: `WHAT YOU'RE BUILDING
A Next.js website (Vercel)  →  an Express API (Render)  →  MongoDB Atlas
Login with bcrypt + JWT, each user sees only their own data, full CRUD,
ranked search, a read-only guest showcase.

FREE ACCOUNTS YOU NEED
1. GitHub          github.com           (holds the code; Render + Vercel deploy from it)
2. MongoDB Atlas   cloud.mongodb.com    (create a free M0 cluster → Database Access: add a user
                                         → Connect → Drivers → copy the mongodb+srv:// string)
3. Render          render.com           (runs the API; sign in with GitHub)
4. Vercel          vercel.com           (runs the website; sign in with GitHub)

TOOLS ON YOUR COMPUTER
- Node.js 22+   (node -v)          - Git   (git --version)
- A code editor (VS Code)          - An AI assistant for the prompts in each step

THE COMPLETE CODE
git clone https://github.com/colddna/W6-CAP.git
W6-CAP/
├── render.yaml          API deploy settings
├── api/                 Express + MongoDB  (models, routes, middleware, lib, scripts, tests)
└── web/                 Next.js            (src/app pages, src/components, src/lib)

RUN THE FINISHED APP LOCALLY
cd api && npm install && (create api/.env, Step 03) && npm run seed:showcase && npm run dev
cd web && npm install && echo NEXT_PUBLIC_API_URL=http://localhost:4000 > .env.local && npm run dev
→ http://localhost:3000

THE ORDER
Plan (01) → API (02-14) → Website (15-21) → Deploy (22-23)`,
  },
  {
    title: 'Plan the data model and routes',
    language: 'text',
    week: 6,
    tags: ['planning', 'data model', 'routes'],
    prompt:
      'Help me plan a full-stack app where users save code snippets with the prompt that produced them, grouped by topic. Give me the entities with fields and types, the relationships, every CRUD + auth route, and the screens.',
    notes:
      'Plan before you code. Write down: (1) entities and fields, (2) which ones reference each other (the relationship), (3) every route for CRUD + login, (4) every screen. Keep this page open while you build: every later step comes from it.',
    code: `ENTITIES
User   { name, email (unique), password (bcrypt hash), role }
Topic  { name, description, order, userId → User }
Entry  { title, code, language, prompt, notes, tags[], week,
         topicId → Topic, userId → User }

RELATIONSHIPS
User 1 ── * Topic 1 ── * Entry   (every entry also stores its owner)

ROUTES
POST   /api/auth/signup        POST /api/auth/login
GET    /api/topics             POST /api/topics
PUT    /api/topics/:id         DELETE /api/topics/:id
GET    /api/entries?topic=     GET  /api/entries/search?q=
GET    /api/entries/:id        POST /api/entries
PUT    /api/entries/:id        DELETE /api/entries/:id
GET    /api/public/...         (guest, read-only)

SCREENS
/login  /signup  /  /topics/[id]  /entries/[id]  /entries/new  /entries/[id]/edit`,
  },
  {
    title: 'Create the API project',
    language: 'bash',
    week: 6,
    tags: ['setup', 'express', 'npm'],
    prompt:
      'Set up a new Express 5 API in an api/ folder using ES modules, with Mongoose, bcrypt, JWT, CORS, rate limiting, and Jest + Supertest for tests. Give me the folder layout and npm scripts.',
    notes:
      'Keep the API and the website in one repo, two folders: api/ and web/. "type": "module" lets you use import/export. node --env-file loads .env without extra code.',
    code: `mkdir W6-CAP && cd W6-CAP && git init -b main
mkdir api && cd api
npm init -y
npm install express mongoose bcryptjs jsonwebtoken cors express-rate-limit morgan dotenv
npm install -D jest supertest nodemon
mkdir config middleware models routes lib scripts tests

# package.json
"type": "module",
"scripts": {
  "start": "node --env-file-if-exists=.env server.js",
  "dev": "nodemon --exec \\"node --env-file-if-exists=.env server.js\\"",
  "test": "node --env-file-if-exists=.env --experimental-vm-modules node_modules/jest/bin/jest.js"
}`,
  },
  {
    title: 'Connect MongoDB and keep secrets in .env',
    language: 'js',
    week: 6,
    tags: ['mongodb', 'env', 'secrets', 'gitignore'],
    prompt:
      'Connect my Express app to MongoDB Atlas with Mongoose. Read the connection string and JWT secret from .env, use a named database, and make sure .env is never committed.',
    notes:
      'Add .gitignore BEFORE your first commit. Pass dbName so this app never writes into another project\'s database. Split app.js (builds the app) from server.js (connects + listens) so tests can import the app without starting a server.',
    code: `# api/.env   (never committed)
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/
JWT_SECRET=<long random string>
DB_NAME=code-vault
PORT=4000
CLIENT_URL=http://localhost:3000

# .gitignore
node_modules/
.env
.env*.local

// api/server.js
import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';

await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME });
app.listen(process.env.PORT ?? 4000, () => console.log('API running'));`,
  },
  {
    title: 'User model with bcrypt hashing',
    language: 'js',
    week: 6,
    tags: ['bcrypt', 'mongoose', 'auth'],
    prompt:
      'Create a Mongoose User model with name, unique lowercase email, password and role. Hash the password with bcrypt in a pre-save hook, only when it changed.',
    notes:
      'The hook runs on save() and create(), so the plain password never reaches the database. Never write users with insertMany/updateOne: those skip the hook. Give every text field a maxlength: without one, signup (which needs no login) lets anyone store huge junk. 254 is the longest an email can be.',
    code: `import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: true, minlength: 8 },   // max 72 is checked in the route (Step 05)
  name: { type: String, required: true, trim: true, maxlength: 60 },
  role: { type: String, enum: ['user', 'admin', 'showcase'], default: 'user' },
}, { timestamps: true });

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

export default mongoose.model('User', userSchema);`,
  },
  {
    title: 'Signup and login routes (JWT + rate limit)',
    language: 'js',
    week: 6,
    tags: ['jwt', 'auth', 'rate limit', 'express'],
    prompt:
      'Write POST /api/auth/signup and /api/auth/login. Validate input types, return a 1-day JWT and safe user fields only, use the same error for unknown email and wrong password, and rate-limit each route to 5 tries per minute.',
    notes:
      'Check that email/password are strings, or an object like {"$ne": null} becomes a NoSQL injection. Never send the password hash back. Cap every signup field (name 60, email 254, password 72 bytes): the request-size limit doesn\'t stop one huge field. Each route gets its own limiter so login attempts don\'t use up signup attempts.',
    code: `// A real hash to compare against when the email doesn't exist, so a missing user
// takes as long as a wrong password and timing doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-never-matches', 10);

const limiter = () => rateLimit({ windowMs: 60_000, limit: 5,
  message: { error: 'Too many attempts. Please wait a minute and try again.' } });

const signToken = (user) =>
  jwt.sign({ sub: user._id, email: user.email, role: user.role },
           process.env.JWT_SECRET, { expiresIn: '1d' });

// bcrypt only uses a password's first 72 bytes and silently ignores the rest,
// so two long passwords that start the same would both work. Refuse longer ones.
const MAX_PASSWORD_BYTES = 72;

router.post('/signup', limiter(), async (req, res) => {
  const { email, password, name } = req.body ?? {};       // role, _id... are never read
  if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string') {
    return res.status(400).json({ error: 'Email, password, and name are required' });
  }
  const cleanEmail = email.trim().toLowerCase(), cleanName = name.trim();
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: 'Email must be a valid email address' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  // Size caps BEFORE touching the database (the 200 KB body limit alone still lets a 150 KB name in)
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) return res.status(400).json({ error: 'Password must be 72 characters or fewer' });
  if (cleanEmail.length > 254) return res.status(400).json({ error: 'Email must be 254 characters or fewer' });
  if (!cleanName || cleanName.length > 60) return res.status(400).json({ error: 'Name must be 1 to 60 characters' });
  if (await User.exists({ email: cleanEmail })) return res.status(409).json({ error: 'Email already registered' });
  const user = await User.create({ email: cleanEmail, password, name: cleanName });   // hook hashes it
  // + starter topics (Step 11)
  res.status(201).json({ token: signToken(user), user: { id: user._id, name: user.name, email: user.email } });
});

router.post('/login', limiter(), async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  // Signup never allows more than 72 bytes, so a longer password is simply wrong.
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const user = await User.findOne({ email: email.trim().toLowerCase() });
  const ok = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !ok || user.role === 'showcase') {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json({ token: signToken(user), user: { id: user._id, name: user.name, email: user.email } });
});`,
  },
  {
    title: 'requireAuth middleware',
    language: 'js',
    week: 6,
    tags: ['jwt', 'middleware', 'auth'],
    prompt:
      'Write Express middleware that requires "Authorization: Bearer <token>", verifies the JWT with HS256 only, puts the payload on req.user, and returns 401 for missing, invalid or expired tokens.',
    notes:
      'Put router.use(requireAuth) at the TOP of every private router: every route below it is protected, including ones you add later. Pinning algorithms: [\'HS256\'] blocks "alg: none" forged tokens. A JWT keeps working until it expires, so deleting it from the browser is NOT a logout: anyone who copied it can keep using the account. Give each token an id (jti) and have /logout record it; a TTL index cleans the list up by itself. Return 401 for every verify failure: an edited payload throws a plain SyntaxError, which must not become a 500.',
    code: `import jwt from 'jsonwebtoken';

export async function requireAuth(req, res, next) {
  const match = req.headers.authorization?.match(/^Bearer\\s+(\\S+)$/i);
  if (!match) return res.status(401).json({ error: 'Authorization header missing' });
  let payload;
  try {
    payload = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    return res.status(401).json({ error: msg });   // EVERY verify failure is 401, never 500
  }
  // Logged-out tokens are refused even though they're still signed and unexpired
  if (typeof payload.jti !== 'string') return res.status(401).json({ error: 'Invalid token' });
  if (await RevokedToken.exists({ jti: payload.jti })) {
    return res.status(401).json({ error: 'Logged out. Please log in again.' });
  }
  req.user = payload;
  next();
}

// models/RevokedToken.js: logged-out token ids, auto-deleted when the token would expire anyway
const schema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },   // TTL index
});

// routes/auth.js: give every token its own id...
jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1d', jwtid: crypto.randomUUID() });
// ...and a real logout that ends this one session on the server
router.post('/logout', requireAuth, async (req, res) => {
  await RevokedToken.updateOne({ jti: req.user.jti },
    { $setOnInsert: { jti: req.user.jti, expiresAt: new Date(req.user.exp * 1000) } }, { upsert: true });
  res.json({ message: 'Logged out' });
});
// Website: the Log out button POSTs /api/auth/logout with the token, then clears localStorage

// routes/entries.js
router.use(requireAuth);   // every route in this file now needs a login`,
  },
  {
    title: 'Models with references + owner-scoped CRUD',
    language: 'js',
    week: 6,
    tags: ['crud', 'ownership', 'mongoose', 'relationships'],
    prompt:
      'Create Topic and Entry models where Entry references Topic and User. Write CRUD routes where every query filters by the logged-in user id from the token, so nobody can touch anyone else\'s data.',
    notes:
      'The owner ALWAYS comes from req.user.sub (the verified token), never from the request body. Filtering by { _id, userId } makes someone else\'s entry look exactly like a missing one: 404, no hints. Check the user owns the topic before filing an entry under it.',
    code: `const entrySchema = new mongoose.Schema({
  title:   { type: String, required: true, maxlength: 120 },
  code:    { type: String, required: true, maxlength: 20000 },
  topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
  userId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User',  required: true },
}, { timestamps: true });

router.get('/:id', async (req, res) => {
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!entry) return res.status(404).json({ error: 'Entry not found' });
  res.json(entry);
});

router.post('/', async (req, res) => {
  const { fields, error } = pickEntryFields(req.body);   // Step 08: returns { fields } or { error }
  if (error) return res.status(400).json({ error });
  if (!(await Topic.exists({ _id: fields.topicId, userId: req.user.sub }))) {
    return res.status(400).json({ error: 'That topic does not exist' });
  }
  try {
    const entry = await Entry.create({ ...fields, userId: req.user.sub });
    res.status(201).json(entry);
  } catch (err) {
    sendError(res, err);   // from Step 08: schema errors (missing title, too long...) → 400
  }
});

router.put('/:id', async (req, res) => {
  const { fields, error } = pickEntryFields(req.body);
  if (error) return res.status(400).json({ error });
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!entry) return res.status(404).json({ error: 'Entry not found' });
  if (fields.topicId && !(await Topic.exists({ _id: fields.topicId, userId: req.user.sub }))) {
    return res.status(400).json({ error: 'That topic does not exist' });
  }
  entry.set(fields);
  await entry.save();          // save() runs the schema validators on edits too
  res.json(entry);
});

router.delete('/:id', async (req, res) => {
  const gone = await Entry.findOneAndDelete({ _id: req.params.id, userId: req.user.sub });
  if (!gone) return res.status(404).json({ error: 'Entry not found' });
  res.json({ message: 'Entry deleted' });
});`,
  },
  {
    title: 'Server-side validation',
    language: 'js',
    week: 6,
    tags: ['validation', 'security', 'express'],
    prompt:
      'Validate every POST and PUT on the server: copy only allowed fields, check types, required fields and ID format, and turn Mongoose validation errors into clear 400 messages.',
    notes:
      'Three layers: express.json({ limit }) caps body size, the route allowlists fields and checks types, and the schema enforces lengths/enums/ranges. Cap the length of EVERY field, including the items inside arrays: capping the number of tags at 10 does nothing if one tag can be 150 KB. In Mongoose, put the cap on the items: tags: { type: [{ type: String, maxlength: 30 }] }. Use doc.set() + doc.save() for updates so schema validators run on edits too.',
    code: `app.use(express.json({ limit: '200kb' }));   // 413 if bigger

const TEXT_FIELDS = ['title', 'code', 'language', 'prompt', 'notes'];
function pickEntryFields(body = {}) {
  const fields = {};
  for (const name of TEXT_FIELDS) {
    if (body[name] === undefined) continue;
    if (typeof body[name] !== 'string') return { error: name + ' must be text' };
    fields[name] = body[name];
  }
  // Tags: an array or "a, b, c" → lowercase, no repeats
  if (body.tags !== undefined) {
    const raw = typeof body.tags === 'string' ? body.tags.split(',') : body.tags;
    if (!Array.isArray(raw) || raw.some((t) => typeof t !== 'string')) {
      return { error: 'tags must be a list of words' };
    }
    fields.tags = [...new Set(raw.map((t) => t.trim().toLowerCase()).filter(Boolean))];
    if (fields.tags.some((t) => t.length > 30)) return { error: 'Each tag must be 30 characters or fewer' };
  }
  // Week: blank, or a whole number (the schema checks 1-52)
  if (body.week !== undefined && body.week !== '' && body.week !== null) {
    if (!Number.isInteger(Number(body.week))) return { error: 'week must be a whole number' };
    fields.week = Number(body.week);
  }
  if (body.topicId !== undefined) fields.topicId = body.topicId;   // ownership checked in the route
  return { fields };   // userId, _id, role... are simply never copied
}

// In the route, before saving:
if (!fields.title?.trim()) return res.status(400).json({ error: 'Title is required' });
if (!fields.code?.trim())  return res.status(400).json({ error: 'Code is required' });
if (!fields.topicId)       return res.status(400).json({ error: 'Pick a topic' });

function sendError(res, err) {
  if (err.name === 'ValidationError') {
    const msgs = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: msgs.join(', ') });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: 'Invalid ID format' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
}`,
  },
  {
    title: 'Ranked search with a text index',
    language: 'js',
    week: 6,
    tags: ['search', 'mongodb', 'text index'],
    prompt:
      'Add search across title, tags, prompt, notes and code with the best match first, where a title match counts more than a code match. Fall back to a partial "contains" match when no whole word matches.',
    notes:
      'One text index per collection. Weights decide ranking. Gotcha: a field named "language" is read as the human language of the document: set language_override or every insert fails. Text search is whole-word only, hence the regex fallback (escape the user\'s text first).',
    code: `entrySchema.index(
  { title: 'text', tags: 'text', prompt: 'text', notes: 'text', code: 'text' },
  { weights: { title: 10, tags: 6, prompt: 3, notes: 2, code: 1 },
    language_override: 'searchLanguage' }
);

router.get('/search', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (!q) return res.status(400).json({ error: 'Search text is required' });

  let results = await Entry.find(
    { userId: req.user.sub, $text: { $search: q } },
    { score: { $meta: 'textScore' } }
  ).sort({ score: { $meta: 'textScore' } }).limit(20);

  if (results.length === 0) {
    const pattern = new RegExp(q.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&'), 'i');
    results = await Entry.find({ userId: req.user.sub,
      $or: [{ title: pattern }, { tags: pattern }, { code: pattern }] }).limit(20);
  }
  res.json({ query: q, results });
});`,
  },
  {
    title: 'Guest mode with a read-only showcase',
    language: 'js',
    week: 6,
    tags: ['guest', 'showcase', 'read-only', 'security'],
    prompt:
      'Add guest browsing: read-only GET routes with no login that serve a separate showcase account with predefined entries. Guests must never see a real user\'s data, and nobody can log in as the showcase.',
    notes:
      'Never point guest mode at a real account. Make a dedicated account with role "showcase" and a random password nobody knows, refuse that role at login, and only serve SHOWCASE_USER_ID if it really has that role. Guest routes are GET only: there is nothing to write with.',
    code: `// routes/public.js
async function showcaseOwner() {
  const id = process.env.SHOWCASE_USER_ID;
  if (!mongoose.isValidObjectId(id)) return null;
  return (await User.exists({ _id: id, role: 'showcase' })) ? id : null;
}

router.get('/entries/:id', async (req, res) => {
  const ownerId = await showcaseOwner();
  if (!ownerId) return res.status(503).json({ error: 'Guest browsing is not set up yet' });
  const entry = await Entry.findOne({ _id: req.params.id, userId: ownerId });
  if (!entry) return res.status(404).json({ error: 'Entry not found' });
  res.json(entry);
});

// scripts/seedShowcase.js
await User.create({ email: 'example@example.com', name: 'Showcase',
  role: 'showcase', password: crypto.randomBytes(32).toString('hex') });`,
  },
  {
    title: 'Wire the API together (app.js, topics, starter topics)',
    language: 'js',
    week: 6,
    tags: ['express', 'app.js', 'routers', 'wiring'],
    prompt:
      'Wire my Express API together in app.js: CORS for my site only, JSON body limit, a root and health route, mount the auth, topics, entries and public routers, a JSON 404, and an error handler that never leaks details. Also give me the topics router and create 3 starter topics at signup.',
    notes:
      'Turn off x-powered-by so responses don\'t advertise the framework. Order matters in app.js: proxy setting → CORS → body parser → routes → 404 → error handler (last, with 4 arguments). Keep app.js free of mongoose.connect/listen (that\'s server.js) so tests can import it. The topics router follows the same owner-scoped pattern as entries; deleting a topic deletes its entries too.',
    code: `// api/app.js
import express from 'express';
import cors from 'cors';
import authRouter from './routes/auth.js';
import topicsRouter from './routes/topics.js';
import entriesRouter from './routes/entries.js';
import publicRouter from './routes/public.js';

const app = express();
app.disable('x-powered-by');          // don't send "X-Powered-By: Express" on every response
if (process.env.RENDER) app.set('trust proxy', 3);                 // Step 22
app.use(cors({ origin: (process.env.CLIENT_URL ?? 'http://localhost:3000').split(',') }));
app.use(express.json({ limit: '200kb' }));

app.get('/', (req, res) => res.json({ name: 'Code Vault API', status: 'ok' }));
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api/auth', authRouter);
app.use('/api/topics', topicsRouter);
app.use('/api/entries', entriesRouter);
app.use('/api/public', publicRouter);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {                // 4 args = error handler
  if (err.expose && err.status < 500) return res.status(err.status).json({ error: 'Bad request' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});
export default app;

// routes/topics.js (same pattern as entries)
router.use(requireAuth);
router.get('/', async (req, res) => res.json(await Topic.find({ userId: req.user.sub }).sort({ order: 1 })));
router.post('/', async (req, res) => {
  if (typeof req.body.name !== 'string' || !req.body.name.trim()) {
    return res.status(400).json({ error: 'Name is required' });
  }
  res.status(201).json(await Topic.create({ name: req.body.name, userId: req.user.sub }));
});
router.delete('/:id', async (req, res) => {
  const topic = await Topic.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!topic) return res.status(404).json({ error: 'Topic not found' });
  await Entry.deleteMany({ topicId: topic._id, userId: req.user.sub });   // its entries go too
  await topic.deleteOne();
  res.json({ message: 'Topic deleted' });
});

// routes/auth.js signup: after User.create, give every account 3 starter topics
await Topic.insertMany(['EXPO', 'ASTRO', 'NEXT.JS'].map((name, order) => ({ name, order, userId: user._id })));`,
  },
  {
    title: 'Call a third-party API from the server (weather)',
    language: 'js',
    week: 6,
    tags: ['third-party api', 'api key', 'weather', 'fetch', 'cache'],
    prompt:
      'Add weather to my Express API with OpenWeatherMap. The key must stay on the server: the browser only calls my API. Let a logged-in user save a city (look it up first so typos are refused), then return the current weather for it. Add a timeout, a 10-minute cache, a per-user rate limit, and errors that never leak details or the key.',
    notes:
      'The rule: a third-party key is used ONLY on the server (api/.env locally, the Render dashboard in production, never in a NEXT_PUBLIC_ variable). The site calls your own /api/weather, and your server calls the outside service. Never log the request URL: the key is in it. Pick the fields you return instead of passing the outside response through. Validate input before calling out, so junk never costs you a request. In tests, replace fetch with a fake so they never call the real service or need the real key.',
    code: `// lib/weather.js: the only file that talks to OpenWeatherMap
export class WeatherUnavailableError extends Error {
  constructor() { super('Weather is unavailable right now. Please try again later.'); }
}

async function callOpenWeather(path, params) {
  const key = process.env.OPENWEATHER_API_KEY;              // server-only
  if (!key) throw new WeatherUnavailableError();
  const url = 'https://api.openweathermap.org' + path + '?' + new URLSearchParams({ ...params, appid: key });
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(8000) });   // never hang
  } catch (err) {
    console.error('Weather request failed (' + err.name + ')');      // NOT the url: it has the key
    throw new WeatherUnavailableError();
  }
  if (!res.ok) { console.error('Weather answered ' + res.status); throw new WeatherUnavailableError(); }
  return res.json();
}

export async function findCity(text) {                      // "Austin, TX, US" → one place, or null
  const [place] = await callOpenWeather('/geo/1.0/direct', { q: text, limit: '1' });
  return place ? { name: place.name, region: place.state, country: place.country, lat: place.lat, lon: place.lon } : null;
}

const cache = new Map();                                     // weather barely changes in 10 minutes
export async function currentWeather(loc) {
  const key = loc.lat.toFixed(2) + ',' + loc.lon.toFixed(2);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.weather;
  const data = await callOpenWeather('/data/2.5/weather', { lat: loc.lat, lon: loc.lon, units: 'imperial' });
  const weather = {                                          // only what the site needs
    tempF: Math.round(data.main.temp),
    tempC: Math.round((data.main.temp - 32) * 5 / 9),
    condition: data.weather[0].main,
    description: data.weather[0].description,
  };
  cache.set(key, { at: Date.now(), weather });
  return weather;
}

// routes/weather.js (app.use('/api/weather', weatherRouter))
router.use(requireAuth);
const limiter = rateLimit({ windowMs: 60_000, limit: 10, keyGenerator: (req) => req.user.sub });

router.put('/location', limiter, async (req, res) => {
  const city = typeof req.body.city === 'string' ? req.body.city.trim() : '';
  if (!city || city.length > 100 || !/^[\\p{L}\\p{M} .,'’-]+$/u.test(city)) {
    return res.status(400).json({ error: 'Type a city, like "Austin, TX, US"' });   // checked BEFORE calling out
  }
  try {
    const place = await findCity(city);
    if (!place) return res.status(400).json({ error: 'City not found' });
    await User.updateOne({ _id: req.user.sub }, { location: place });              // only your own account
    res.json({ location: { name: place.name, region: place.region, country: place.country } });
  } catch (err) {
    if (err instanceof WeatherUnavailableError) return res.status(503).json({ error: err.message });
    throw err;
  }
});

router.get('/', async (req, res) => {
  const user = await User.findById(req.user.sub).select('location');
  if (!user?.location) return res.status(404).json({ error: 'No city set. Choose one in Settings.' });
  try {
    res.json({ location: { name: user.location.name }, ...(await currentWeather(user.location)) });
  } catch (err) {
    if (err instanceof WeatherUnavailableError) return res.status(503).json({ error: err.message });
    throw err;
  }
});

// tests: fake the outside service, never call it
import { jest } from '@jest/globals';
jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
  new Response(JSON.stringify(fakeAnswerFor(new URL(url))), { status: 200 }));`,
  },
  {
    title: 'Safe file uploads (profile picture)',
    language: 'js',
    week: 6,
    tags: ['upload', 'file type', 'magic bytes', 'images', 'security'],
    prompt:
      'Let a logged-in user upload a profile picture to my Express API. Only allow PNG, JPEG and WebP, checked by the file\'s real bytes, not its name. Cap the size, refuse SVG, store it in MongoDB (my host wipes its disk on deploy), and serve it back only to its owner so a browser can never run it as a page.',
    notes:
      'Never trust the file name or the Content-Type header: both come from the client. Check the first bytes ("magic bytes"). Refuse SVG: it is XML that can carry scripts. Read raw bytes with express.raw() on this one route, with its own size limit. Serve with the type the bytes proved, X-Content-Type-Options: nosniff and a strict Content-Security-Policy. Shrinking the picture in the browser first keeps uploads tiny and removes hidden metadata such as GPS location. select: false keeps the bytes out of every other user query.',
    code: `// lib/imageType.js: what the file REALLY is, from its first bytes
export function detectImageType(b) {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;                                   // SVG, GIF, HTML, scripts... all refused
}

// models/User.js
avatar: {
  type: new mongoose.Schema({ data: Buffer, contentType: String, updatedAt: Date }, { _id: false }),
  select: false,                                 // never loaded unless asked for
},

// routes/profile.js (app.use('/api/profile', profileRouter))
router.use(requireAuth);
const readImage = express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: 512 * 1024 }); // 413 if bigger

router.put('/avatar', readImage, async (req, res) => {
  if (!Buffer.isBuffer(req.body)) return res.status(415).json({ error: 'Picture must be a PNG, JPEG or WebP image' });
  const actual = detectImageType(req.body);
  const claimed = req.headers['content-type']?.split(';')[0].trim();
  if (!actual || actual !== claimed) return res.status(415).json({ error: 'Picture must be a PNG, JPEG or WebP image' });
  await User.updateOne({ _id: req.user.sub }, { avatar: { data: req.body, contentType: actual, updatedAt: new Date() } });
  res.json({ message: 'Picture saved' });
});

router.get('/avatar', async (req, res) => {
  const user = await User.findById(req.user.sub).select('+avatar');   // only your own
  if (!user?.avatar) return res.status(404).json({ error: 'No profile picture' });
  res.set({
    'Content-Type': user.avatar.contentType,
    'X-Content-Type-Options': 'nosniff',                              // don't guess the type
    'Content-Security-Policy': "default-src 'none'; sandbox",          // never run anything in it
  });
  res.send(user.avatar.data);
});

// Website: crop to a square, shrink to 256x256, send the raw bytes
const bitmap = await createImageBitmap(file);
const side = Math.min(bitmap.width, bitmap.height);
ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.85));
await fetch(API_URL + '/api/profile/avatar', { method: 'PUT', body: blob,
  headers: { 'Content-Type': blob.type, Authorization: 'Bearer ' + token } });
// The picture needs the login token, so fetch it as a Blob and show it as a data: URL
// (a plain <img src="/api/profile/avatar"> can't send the token).`,
  },
  {
    title: 'Test the API with Jest + Supertest',
    language: 'js',
    week: 6,
    tags: ['testing', 'jest', 'supertest'],
    prompt:
      'Write Jest + Supertest tests against a separate test database: signup/login, CRUD, a second user unable to read or edit the first user\'s data, search ranking, guests being read-only, and the 6th login attempt getting 429.',
    notes:
      'Point tests at their own database (dbName: "code-vault-test") and refuse to clear anything else. Empty the collections and reset rate limits after each test. Test the attacks, not just the happy path: other users\' data, tampered tokens, injection and oversized input.',
    code: `// package.json: Jest needs these settings for ES modules ("type": "module")
"jest": { "testEnvironment": "node", "maxWorkers": 1, "transform": {} }

// tests/testDb.js: a separate database, never the real one
export const TEST_DB_NAME = 'code-vault-test';
export async function connectTestDb() {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: TEST_DB_NAME });
  if (mongoose.connection.name !== TEST_DB_NAME) throw new Error('Refusing to use the real database');
  await Promise.all([User.syncIndexes(), Topic.syncIndexes(), Entry.syncIndexes()]); // builds the text index
}
export async function clearTestDb() {
  if (mongoose.connection.name !== TEST_DB_NAME) throw new Error('Refusing to clear the real database');
  for (const c of await mongoose.connection.db.collections()) await c.deleteMany({});
}

// tests/routes/vault.test.js
import request from 'supertest';
import app from '../../app.js';

beforeAll(connectTestDb);
afterEach(async () => { await clearTestDb(); await resetRateLimits(); });
afterAll(() => mongoose.disconnect());

async function signUp(email) {
  const res = await request(app).post('/api/auth/signup').send({ email, password: 'password123', name: 'Test' });
  return { ...res.body, auth: 'Bearer ' + res.body.token };
}
const topicsOf = async (auth) => (await request(app).get('/api/topics').set('Authorization', auth)).body;
const addEntry = (auth, fields) => request(app).post('/api/entries').set('Authorization', auth).send(fields);

test("you cannot read, edit or delete someone else's entry", async () => {
  const me = await signUp('example@example.com');
  const them = await signUp('example2@example.com');
  const [topic] = await topicsOf(them.auth);
  const theirs = await addEntry(them.auth, { title: 'Secret', code: 'x', topicId: topic._id });
  const url = '/api/entries/' + theirs.body._id;

  expect((await request(app).get(url).set('Authorization', me.auth)).status).toBe(404);
  expect((await request(app).put(url).set('Authorization', me.auth).send({ title: 'x' })).status).toBe(404);
  expect((await request(app).delete(url).set('Authorization', me.auth)).status).toBe(404);
});

test('signup refuses huge fields and saves nothing', async () => {
  for (const extra of [{ name: 'x'.repeat(150 * 1024) }, { password: 'x'.repeat(73) }]) {
    const res = await request(app).post('/api/auth/signup')
      .send({ name: 'Big', email: 'example@example.com', password: 'password123', ...extra });
    expect(res.status).toBe(400);
  }
  expect(await User.countDocuments()).toBe(0);
});

test('a tampered token gets 401, never 500', async () => {
  const { token } = await signUp('example@example.com');
  const [h, p, s] = token.split('.');
  const bad = [h, p[0] + (p[1] === 'A' ? 'B' : 'A') + p.slice(2), s].join('.');   // breaks the payload JSON
  expect((await request(app).get('/api/topics').set('Authorization', 'Bearer ' + bad)).status).toBe(401);
});

// npm test  →  Tests: 26 passed`,
  },
  {
    title: 'Create the Next.js app + API client',
    language: 'ts',
    week: 6,
    tags: ['nextjs', 'setup', 'fetch'],
    prompt:
      'Create a Next.js app in web/ with TypeScript and CSS Modules, and write one fetch helper that adds the JWT, times out after 10 seconds, and turns errors into readable messages.',
    notes:
      'NEXT_PUBLIC_ variables are baked into the browser code, so only put public values there (the API URL), never secrets. One helper means every request handles errors the same way.',
    code: `// npx create-next-app@latest web --ts --eslint --app --src-dir --no-tailwind
// web/.env.local:  NEXT_PUBLIC_API_URL=http://localhost:4000

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function apiFetch<T>(path: string, { method = "GET", body, token, signal }: Options = {}) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;

  let res: Response;
  try {
    res = await fetch(API_URL + path, { method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Request failed", res.status);
  return data as T;
}`,
  },
  {
    title: 'Login session + guest mode in the browser',
    language: 'tsx',
    week: 6,
    tags: ['session', 'localstorage', 'auth', 'nextjs'],
    prompt:
      'Keep the login in localStorage with three modes: logged out, guest (read-only) and user (with token). Redirect logged-out visitors to /login, and treat an expired token as logged out.',
    notes:
      'useSyncExternalStore reads localStorage safely (no hydration mismatch) and updates every tab. The UI hides edit buttons from guests, but the SERVER is what actually blocks them: hidden buttons are not security.',
    code: `type Session =
  | { mode: "loading" } | { mode: "out" } | { mode: "guest" }
  | { mode: "user"; token: string; user: User };

const session = useSyncExternalStore(subscribe, getSnapshot, () => ({ mode: "loading" }));

const login = async (email: string, password: string) => {
  const { token, user } = await apiFetch<AuthResponse>("/api/auth/login",
    { method: "POST", body: { email, password } });
  save({ mode: "user", token, user });
};
const continueAsGuest = () => save({ mode: "guest" });

// AppShell: send logged-out visitors to the login page
useEffect(() => {
  if (session.mode === "out" && !onAuthPage) router.replace("/login");
}, [session.mode, onAuthPage, router]);`,
  },
  {
    title: 'The data layer in the browser (useLoad + useVault)',
    language: 'tsx',
    week: 6,
    tags: ['hooks', 'context', 'state', 'react'],
    prompt:
      'Give me (1) a useLoad hook that loads data with loading / ready / error states, a retry(), and ignores late answers from an older request, and (2) a React context that holds the topic list, knows if the user can edit, and exposes read and write functions. Logged-in users read /api, guests read /api/public. Every change should make visible lists refetch.',
    notes:
      'useLoad is keyed: when the key changes it aborts the old fetch and loads again, so pages never show stale data. The "version" number goes up after every write; putting it in a key ("entry:123:v4") makes that list refetch after any add, edit or delete. A 401 means the token expired: log out and send the user to /login.',
    code: `// lib/hooks.ts
export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const fullKey = key === null ? null : key + "#" + attempt;
  const [result, setResult] = useState<{ key: string | null; state: LoadState<T> }>(
    { key: null, state: { status: "loading", data: null, error: "" } });

  useEffect(() => {
    if (fullKey === null) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => setResult({ key: fullKey, state: { status: "ready", data, error: "" } }),
      (err) => { if (!controller.signal.aborted)
        setResult({ key: fullKey, state: { status: "error", data: null, error: err.message } }); });
    return () => controller.abort();          // new key → cancel the old request
  }, [fullKey]);

  const state = result.key === fullKey ? result.state : { status: "loading", data: null, error: "" };
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

// lib/vault.tsx
export function VaultProvider({ children }: { children: ReactNode }) {
  const { session, logout } = useSession();
  const token = session.mode === "user" ? session.token : null;
  const canEdit = session.mode === "user";
  const readBase = canEdit ? "/api" : "/api/public";        // guests read the showcase
  const [topics, setTopics] = useState<Topic[]>([]);
  const [version, setVersion] = useState(0);

  const read = <T,>(path: string, signal?: AbortSignal) => apiFetch<T>(readBase + path, { token, signal });
  const write = async <T,>(path: string, method: "POST" | "PUT" | "DELETE", body?: unknown) => {
    const result = await apiFetch<T>("/api" + path, { method, body, token });
    setVersion((v) => v + 1);                               // lists on screen refetch
    return result;
  };

  useEffect(() => { read<Topic[]>("/topics").then(setTopics).catch(() => {}); }, [readBase, token, version]);

  const value = { canEdit, topics, version,
    getEntry: (id: string, s?: AbortSignal) => read<Entry>("/entries/" + id, s),
    search: (q: string, s?: AbortSignal) => read<SearchResult>("/entries/search?q=" + encodeURIComponent(q), s),
    createEntry: (input: EntryInput) => write<Entry>("/entries", "POST", input),
    deleteEntry: (id: string) => write("/entries/" + id, "DELETE") };
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}`,
  },
  {
    title: 'Sidebar that never reloads (layout)',
    language: 'tsx',
    week: 6,
    tags: ['layout', 'app router', 'suspense', 'nextjs'],
    prompt:
      'Put a sidebar with search and the topic list on every page, in the root layout, so it keeps its state while moving between pages. Fix the Next 16 build error about usePathname outside Suspense.',
    notes:
      'Anything in app/layout.tsx stays mounted across navigation; only {children} changes. A client component that reads the URL (usePathname, useParams, useSearchParams) must sit inside <Suspense> or next build fails.',
    code: `// web/src/app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>
          <Suspense fallback={<div className="splash">Loading…</div>}>
            <AppShell>{children}</AppShell>   {/* sidebar lives in here */}
          </Suspense>
        </SessionProvider>
      </body>
    </html>
  );
}`,
  },
  {
    title: 'Pages with loading, error and empty states',
    language: 'tsx',
    week: 6,
    tags: ['useparams', 'states', 'ux', 'nextjs'],
    prompt:
      'Build /entries/[id] that loads one entry by the id in the URL and shows a loading message, an error with a Retry button, a "not found" message, and the entry with a Copy button.',
    notes:
      'Handle all four states on every screen that loads data. Make one useLoad hook that tracks loading/ready/error, ignores late responses from an older request, and offers retry().',
    code: `"use client";
import { useParams } from "next/navigation";

export default function EntryPage() {
  const { id } = useParams<{ id: string }>();
  const { getEntry, version } = useVault();
  const entry = useLoad(\`entry:\${id}:\${version}\`, (signal) => getEntry(id, signal));

  if (entry.status === "loading") return <StatusBox kind="loading">Loading entry…</StatusBox>;
  if (entry.status === "error")
    return <StatusBox kind="error" onRetry={entry.retry}>{entry.error}</StatusBox>;

  return (
    <article>
      <h1>{entry.data.title}</h1>
      <CodeBlock code={entry.data.code} language={entry.data.language} />
    </article>
  );
}`,
  },
  {
    title: 'Forms for create and edit',
    language: 'tsx',
    week: 6,
    tags: ['forms', 'crud', 'validation'],
    prompt:
      'Make one form component used for both new and edit entries, with client-side checks, a Saving… state, and the server\'s error message shown above the buttons.',
    notes:
      'One form, two pages: /entries/new passes an empty entry and createEntry, /entries/[id]/edit passes the loaded entry and updateEntry. Check on the client for fast feedback, but the server must check again: the client can be bypassed.',
    code: `export function EntryForm({ initial, submitLabel, onSubmit }: Props) {
  const [values, setValues] = useState<EntryInput>(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!values.title.trim()) return setError("Give the entry a title.");
    if (!values.topicId) return setError("Pick a topic.");
    if (!values.code.trim()) return setError("Paste in the code.");
    setSaving(true);
    try {
      await onSubmit(values);              // createEntry or updateEntry
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the entry.");
      setSaving(false);
    }
  };
  // ...inputs for title, topic, language, week, code, prompt, notes, tags
}

// app/entries/new/page.tsx
<EntryForm initial={EMPTY} submitLabel="Save entry"
  onSubmit={async (input) => router.push("/entries/" + (await createEntry(input))._id)} />`,
  },
  {
    title: 'Live search box wired to the API',
    language: 'tsx',
    week: 6,
    tags: ['search', 'debounce', 'abortcontroller', 'ranked'],
    prompt:
      'Wire the sidebar search box to GET /api/entries/search. Wait until I stop typing for 300 ms, cancel any older request that is still running, and show Searching…, an error with Retry, "No results", or the results best match first with their topic. Say when they are only partial matches.',
    notes:
      'This is what turns Step 09 (search on the server) into real search on screen. Three pieces work together: (1) useDebouncedValue waits for a pause; (2) useLoad is keyed on the search text, so a new search aborts the old fetch with AbortController and a slow old response can never overwrite newer results; (3) the API answers { mode, results }: "ranked" = whole-word text-index match sorted by score, "partial" = the contains-match fallback. Esc clears the box. Because the panel lives in the layout (Step 18), the search survives moving between pages.',
    code: `// 1. Wait until typing pauses
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);       // each keystroke cancels the last timer
  }, [value, delay]);
  return debounced;
}

// 2. The API call (passes the AbortSignal through to fetch)
const search = (q: string, signal?: AbortSignal) =>
  apiFetch<SearchResult>("/api/entries/search?q=" + encodeURIComponent(q), { token, signal });

// 3. The results list in the sidebar
function SearchResults({ query }: { query: string }) {
  const debounced = useDebouncedValue(query, 300);
  const typing = debounced !== query;
  // New key = new request; useLoad aborts the previous one.
  const results = useLoad(debounced ? "search:" + debounced : null, (signal) => search(debounced, signal));

  if (typing || results.status === "loading") return <p>Searching…</p>;
  if (results.status === "error")
    return <p>{results.error} <button onClick={results.retry}>Retry</button></p>;

  const { results: hits, mode } = results.data;
  if (hits.length === 0) return <p>No results for “{query}”.</p>;

  return (
    <>
      <p>{hits.length} results{mode === "ranked" ? ", best match first" : " (partial matches)"}</p>
      <ul>
        {hits.map((hit) => (
          <li key={hit._id}>
            <Link href={"/entries/" + hit._id}>
              {hit.title} <small>{hit.topicId?.name} · {hit.language}</small>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

// In the panel: show results while there is text, topics otherwise
<input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
       onKeyDown={(e) => e.key === "Escape" && setQuery("")} maxLength={100} />
{query.trim() ? <SearchResults query={query.trim()} /> : <TopicList />}`,
  },
  {
    title: 'Deploy the API on Render',
    language: 'bash',
    week: 6,
    tags: ['deploy', 'render', 'atlas', 'env'],
    prompt:
      'Deploy my Express API from the api/ folder of my GitHub repo to Render with a render.yaml blueprint, with secrets in Render\'s dashboard and rate limits working behind Render\'s proxies.',
    notes:
      'Atlas → Network Access → allow 0.0.0.0/0 (Render free has no fixed IP). Build with --omit=dev or Jest\'s native module can fail the build. Render puts 3 proxies in front of the app: trust exactly 3 hops or the rate limiter counts the load balancers instead of visitors. Free plan sleeps after 15 min (first request ~30-50 s).',
    code: `# render.yaml (repo root)
services:
  - type: web
    name: code-vault-api
    runtime: node
    plan: free
    rootDir: api
    buildCommand: npm ci --omit=dev
    startCommand: npm start
    healthCheckPath: /api/health
    envVars:
      - key: NODE_VERSION
        value: "22"
      - key: TRUST_PROXY_HOPS
        value: "3"
      - key: JWT_SECRET
        generateValue: true      # new random secret for production
      - key: MONGODB_URI
        sync: false              # typed into the dashboard, never committed
      - key: CLIENT_URL
        sync: false              # your exact Vercel URL
      - key: OPENWEATHER_API_KEY
        sync: false              # third-party key: server only (Step 12)

# Render: New + → Blueprint → pick the repo → fill the sync:false values → Apply`,
  },
  {
    title: 'Deploy the site on Vercel + lock CORS',
    language: 'bash',
    week: 6,
    tags: ['deploy', 'vercel', 'cors'],
    prompt:
      'Deploy the Next.js app in web/ to Vercel pointed at my Render API, then allow only my exact Vercel URL in the API\'s CORS settings.',
    notes:
      'Root Directory must be web/. After deploying, set CLIENT_URL on Render to the exact site URL (https, no trailing slash): no wildcard. Then audit live in a private window: guest, signup, CRUD, search, and the 6th wrong login returning 429.',
    code: `# Vercel: Add New → Project → import the repo
#   Root Directory:  web
#   Environment:     NEXT_PUBLIC_API_URL = https://code-vault-api.onrender.com
#   → Deploy

# Render → code-vault-api → Environment
CLIENT_URL=https://w6-cap.vercel.app

// api/app.js: exact allowlist, never '*'
const allowedOrigins = process.env.CLIENT_URL.split(',').map((o) => o.trim());
app.use(cors({ origin: allowedOrigins }));

# Live checks
curl https://code-vault-api.onrender.com/api/health          # {"ok":true}
curl -H "Origin: https://evil.example" -I .../api/health     # no Allow-Origin header`,
  },
];

export const BUILD_GUIDE_ENTRIES = STEPS.map((step, i) => ({
  ...step,
  title: `Step ${String(i).padStart(2, '0')}: ${step.title}`,
}));
