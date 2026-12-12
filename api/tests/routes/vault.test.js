import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../testDb.js';
import { resetRateLimits } from '../../routes/auth.js';
import { resetShowcaseCache } from '../../routes/public.js';
import User from '../../models/User.js';
import Topic from '../../models/Topic.js';
import Entry from '../../models/Entry.js';

beforeAll(async () => {
  await connectTestDb();
});

afterEach(async () => {
  await clearTestDb();
  await resetRateLimits();
  resetShowcaseCache();
  delete process.env.SHOWCASE_USER_ID;
});

afterAll(async () => {
  await disconnectTestDb();
});

// Sign up through the real route; returns { token, user, auth } where auth is the header value.
async function signUp(email = 'me@example.com', name = 'Me') {
  const res = await request(app).post('/api/auth/signup').send({ email, password: 'password123', name });
  return { ...res.body, auth: `Bearer ${res.body.token}` };
}

async function topicsOf(auth) {
  const res = await request(app).get('/api/topics').set('Authorization', auth);
  return res.body;
}

async function addEntry(auth, fields) {
  return request(app).post('/api/entries').set('Authorization', auth).send(fields);
}

describe('root address', () => {
  test('says what the API is instead of "Not found"', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Code Vault API');
    expect(res.body.try).toContain('/api/health');
  });
});

describe('auth', () => {
  test('signup logs you in and creates the 3 starter topics', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'new@example.com', password: 'password123', name: 'New' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.password).toBeUndefined();

    const topics = await topicsOf(`Bearer ${res.body.token}`);
    expect(topics.map((t) => t.name)).toEqual(['EXPO', 'ASTRO', 'NEXT.JS']);
    expect(topics.every((t) => t.entryCount === 0)).toBe(true);
  });

  test('login returns a token for the right password and 401 for the wrong one', async () => {
    await signUp('login@example.com');
    const ok = await request(app).post('/api/auth/login').send({ email: 'login@example.com', password: 'password123' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeDefined();

    const bad = await request(app).post('/api/auth/login').send({ email: 'login@example.com', password: 'nope-nope' });
    expect(bad.status).toBe(401);
  });
});

describe('tampered tokens', () => {
  test('editing the middle part (payload) of a real token gets 401, not 500', async () => {
    const { token } = await signUp();
    // Change the payload's 2nd character: it encodes the opening {" of the JSON, so the
    // payload no longer parses, the exact case that used to crash with a 500.
    const [header, payload, signature] = token.split('.');
    const edited = payload[0] + (payload[1] === 'A' ? 'B' : 'A') + payload.slice(2);
    const tampered = [header, edited, signature].join('.');

    const res = await request(app).get('/api/topics').set('Authorization', `Bearer ${tampered}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Invalid token' });
  });

  test('changing any single character anywhere in the token never gets in and never causes a 500', async () => {
    const { token } = await signUp();
    expect((await request(app).get('/api/topics').set('Authorization', `Bearer ${token}`)).status).toBe(200);

    // The last character of a base64 segment can carry unused bits, so a change there may decode
    // to the exact same bytes and still be valid (the token's content is unchanged). Every other
    // change must be refused with 401, and nothing may ever crash the server.
    const segmentEnds = new Set();
    token.split('.').reduce((start, part) => {
      segmentEnds.add(start + part.length - 1);
      return start + part.length + 1;
    }, 0);

    const problems = [];
    for (let i = 0; i < token.length; i++) {
      if (token[i] === '.') continue;
      const tampered = token.slice(0, i) + (token[i] === 'A' ? 'B' : 'A') + token.slice(i + 1);
      const { status } = await request(app).get('/api/topics').set('Authorization', `Bearer ${tampered}`);
      const allowed = status === 401 || (status === 200 && segmentEnds.has(i));
      if (!allowed) problems.push(`char ${i} → ${status}`);
    }
    expect(problems).toEqual([]);
  });
});

describe('logout', () => {
  const login = async (email) =>
    (await request(app).post('/api/auth/login').send({ email, password: 'password123' })).body.token;
  const topicsWith = (token) => request(app).get('/api/topics').set('Authorization', `Bearer ${token}`);

  test('a token copied before logout stops working after logout', async () => {
    await signUp('replay@example.com');
    const token = await login('replay@example.com');
    expect((await topicsWith(token)).status).toBe(200);

    const out = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    expect(out.status).toBe(200);
    expect(out.body).toEqual({ message: 'Logged out' });

    const replay = await topicsWith(token);
    expect(replay.status).toBe(401);
    expect(replay.body).toEqual({ error: 'Logged out. Please log in again.' });
    const write = await request(app).post('/api/topics').set('Authorization', `Bearer ${token}`).send({ name: 'x' });
    expect(write.status).toBe(401);
  });

  test('logging out ends only that session, not the same user on another device', async () => {
    await signUp('two@example.com');
    const laptop = await login('two@example.com');
    const phone = await login('two@example.com');
    await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${laptop}`);

    expect((await topicsWith(laptop)).status).toBe(401);
    expect((await topicsWith(phone)).status).toBe(200);
  });

  test('logout needs a valid token, and logging out twice is harmless', async () => {
    expect((await request(app).post('/api/auth/logout')).status).toBe(401);

    const { token } = await signUp('twice@example.com');
    const first = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    const second = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(200);
    expect(second.status).toBe(401);   // the token is already logged out
  });

  test('a correctly signed token without an id (jti) is refused, since it could never be logged out', async () => {
    const { user } = await signUp('nojti@example.com');
    const old = jwt.sign({ sub: user.id, email: user.email, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '1d' });
    expect((await topicsWith(old)).status).toBe(401);
  });
});

describe('oversized input', () => {
  const big = (n) => 'x'.repeat(n);

  test('a request body over 200 KB is refused with 413', async () => {
    const { token } = await signUp();
    const res = await request(app)
      .post('/api/entries')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 't', code: big(250 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request body too large' });
  });

  test('signup refuses a huge name, email or password and saves nothing', async () => {
    const cases = [
      [{ name: big(61) }, 'Name must be 60 characters or fewer'],
      [{ email: `${big(250)}@example.com` }, 'Email must be 254 characters or fewer'],
      [{ password: big(73) }, 'Password must be 72 characters or fewer'],
      [{ name: big(150 * 1024) }, 'Name must be 60 characters or fewer'],
    ];
    for (const [override, error] of cases) {
      const res = await request(app)
        .post('/api/auth/signup')
        .send({ name: 'Big', email: 'big@example.com', password: 'password123', ...override });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
    }
    expect(await User.countDocuments()).toBe(0);
  });

  test('login with an over-long password is refused like a wrong password', async () => {
    await signUp('long@example.com');
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'long@example.com', password: 'password123' + big(100) });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Invalid email or password' });
  });

  test('a tag over 30 characters is refused', async () => {
    const { token, auth } = await signUp();
    const [topic] = await topicsOf(auth);
    const res = await request(app)
      .post('/api/entries')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 't', code: 'c', topicId: topic._id, tags: ['ok', big(31)] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Each tag must be 30 characters or fewer' });
  });

  test('responses do not advertise the server framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('rate limits', () => {
  test('the 6th login attempt in a minute is blocked with 429', async () => {
    const tries = [];
    for (let i = 0; i < 6; i++) {
      tries.push((await request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'wrong-pass' })).status);
    }
    expect(tries).toEqual([401, 401, 401, 401, 401, 429]);
  });

  test('the 6th signup attempt in a minute is blocked, even when the attempts are invalid', async () => {
    const tries = [];
    for (let i = 0; i < 6; i++) {
      tries.push((await request(app).post('/api/auth/signup').send({ email: 'bad', password: 'x', name: 'x' })).status);
    }
    expect(tries).toEqual([400, 400, 400, 400, 400, 429]);
  });

  test('login and signup count separately', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'wrong-pass' });
    }
    const signup = await request(app).post('/api/auth/signup').send({ email: 'ok@example.com', password: 'password123', name: 'Ok' });
    expect(signup.status).toBe(201);
  });
});

describe('topics', () => {
  test('create, rename and delete a topic; deleting removes its entries', async () => {
    const { auth } = await signUp();

    const created = await request(app).post('/api/topics').set('Authorization', auth).send({ name: 'Express' });
    expect(created.status).toBe(201);
    expect(created.body.order).toBe(3);

    const dupe = await request(app).post('/api/topics').set('Authorization', auth).send({ name: 'express' });
    expect(dupe.status).toBe(409);

    const renamed = await request(app)
      .put(`/api/topics/${created.body._id}`)
      .set('Authorization', auth)
      .send({ name: 'Express & MongoDB' });
    expect(renamed.body.name).toBe('Express & MongoDB');

    await addEntry(auth, { title: 'Router', code: 'express.Router()', topicId: created.body._id });
    const removed = await request(app).delete(`/api/topics/${created.body._id}`).set('Authorization', auth);
    expect(removed.status).toBe(200);
    expect(removed.body.entriesDeleted).toBe(1);

    const list = await request(app).get('/api/entries').set('Authorization', auth);
    expect(list.body).toHaveLength(0);
  });

  test('needs a login', async () => {
    const res = await request(app).get('/api/topics');
    expect(res.status).toBe(401);
  });
});

describe('entries', () => {
  test('full CRUD on an entry', async () => {
    const { auth } = await signUp();
    const [expo] = await topicsOf(auth);

    const created = await addEntry(auth, {
      title: 'Long press to mark done',
      code: '<Pressable onLongPress={markDone}>',
      language: 'jsx',
      prompt: 'Add a long press that asks before marking a task done',
      notes: 'Uses Alert.alert for the confirm',
      tags: 'gesture, Expo, gesture',
      week: '5',
      topicId: expo._id,
    });
    expect(created.status).toBe(201);
    expect(created.body.tags).toEqual(['gesture', 'expo']);
    expect(created.body.week).toBe(5);
    expect(created.body.topicId.name).toBe('EXPO');

    const id = created.body._id;
    const one = await request(app).get(`/api/entries/${id}`).set('Authorization', auth);
    expect(one.body.code).toBe('<Pressable onLongPress={markDone}>');

    const inTopic = await request(app).get(`/api/entries?topic=${expo._id}`).set('Authorization', auth);
    expect(inTopic.body).toHaveLength(1);
    expect(inTopic.body[0].preview).toContain('Pressable');

    const updated = await request(app).put(`/api/entries/${id}`).set('Authorization', auth).send({ title: 'Long press' });
    expect(updated.body.title).toBe('Long press');

    const topics = await topicsOf(auth);
    expect(topics[0].entryCount).toBe(1);

    const deleted = await request(app).delete(`/api/entries/${id}`).set('Authorization', auth);
    expect(deleted.status).toBe(200);
    const gone = await request(app).get(`/api/entries/${id}`).set('Authorization', auth);
    expect(gone.status).toBe(404);
  });

  test('rejects missing fields, bad languages and other users\' topics', async () => {
    const me = await signUp('me@example.com');
    const them = await signUp('them@example.com');
    const [theirTopic] = await topicsOf(them.auth);
    const [myTopic] = await topicsOf(me.auth);

    expect((await addEntry(me.auth, { code: 'x', topicId: myTopic._id })).status).toBe(400);
    expect((await addEntry(me.auth, { title: 'x', code: 'x', language: 'cobol', topicId: myTopic._id })).status).toBe(400);
    expect((await addEntry(me.auth, { title: 'x', code: 'x', topicId: theirTopic._id })).status).toBe(400);
  });

  test('you cannot read, edit or delete someone else\'s entry', async () => {
    const me = await signUp('me@example.com');
    const them = await signUp('them@example.com');
    const [theirTopic] = await topicsOf(them.auth);
    const theirs = await addEntry(them.auth, { title: 'Secret', code: 'x', topicId: theirTopic._id });
    const url = `/api/entries/${theirs.body._id}`;

    expect((await request(app).get(url).set('Authorization', me.auth)).status).toBe(404);
    expect((await request(app).put(url).set('Authorization', me.auth).send({ title: 'Hacked' })).status).toBe(404);
    expect((await request(app).delete(url).set('Authorization', me.auth)).status).toBe(404);
  });
});

describe('search (untaught feature)', () => {
  test('ranks a title match above a match buried in the code, and only searches my entries', async () => {
    const me = await signUp('me@example.com');
    const them = await signUp('them@example.com');
    const [topic] = await topicsOf(me.auth);
    const [theirTopic] = await topicsOf(them.auth);

    await addEntry(me.auth, { title: 'Fetch weather', code: 'const jwt = null; // unrelated', topicId: topic._id });
    await addEntry(me.auth, { title: 'JWT login route', code: 'jwt.sign(payload, secret)', tags: 'auth', topicId: topic._id });
    await addEntry(me.auth, { title: 'Swipe to delete', code: 'PanResponder', topicId: topic._id });
    await addEntry(them.auth, { title: 'JWT their notes', code: 'jwt', topicId: theirTopic._id });

    const res = await request(app).get('/api/entries/search?q=jwt').set('Authorization', me.auth);
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('ranked');
    expect(res.body.results.map((r) => r.title)).toEqual(['JWT login route', 'Fetch weather']);
  });

  test('falls back to a partial match when no whole word matches', async () => {
    const { auth } = await signUp();
    const [topic] = await topicsOf(auth);
    await addEntry(auth, { title: 'Counter', code: 'const [n, setN] = useState(0)', topicId: topic._id });

    const res = await request(app).get('/api/entries/search?q=useSta').set('Authorization', auth);
    expect(res.body.mode).toBe('partial');
    expect(res.body.results[0].title).toBe('Counter');
  });

  test('needs search text', async () => {
    const { auth } = await signUp();
    const res = await request(app).get('/api/entries/search?q=').set('Authorization', auth);
    expect(res.status).toBe(400);
  });
});

// A showcase account like scripts/seedShowcase.js makes: role "showcase", one topic, one entry.
async function makeShowcase() {
  const owner = await User.create({
    email: 'showcase@code-vault.invalid',
    name: 'Showcase',
    password: 'showcase-password',
    role: 'showcase',
  });
  const topic = await Topic.create({ name: 'ASTRO', userId: owner._id });
  const entry = await Entry.create({
    title: 'Islands',
    code: '<Counter client:load />',
    topicId: topic._id,
    userId: owner._id,
  });
  process.env.SHOWCASE_USER_ID = owner.id;
  return { owner, topic, entry };
}

describe('guest browsing', () => {
  test('guests can read the showcase vault without logging in', async () => {
    const { topic, entry } = await makeShowcase();

    const topics = await request(app).get('/api/public/topics');
    expect(topics.status).toBe(200);
    expect(topics.body[0].entryCount).toBe(1);

    const list = await request(app).get(`/api/public/entries?topic=${topic._id}`);
    expect(list.body[0].title).toBe('Islands');

    const one = await request(app).get(`/api/public/entries/${entry._id}`);
    expect(one.body.code).toBe('<Counter client:load />');

    const search = await request(app).get('/api/public/entries/search?q=islands');
    expect(search.body.results).toHaveLength(1);
  });

  test('guests never see real accounts, even if SHOWCASE_USER_ID points at one', async () => {
    await makeShowcase();
    const real = await signUp('real@example.com');
    const [realTopic] = await topicsOf(real.auth);
    const privateEntry = await addEntry(real.auth, { title: 'Private', code: 'x', topicId: realTopic._id });

    // The showcase can't be used to reach a real user's entry...
    expect((await request(app).get(`/api/public/entries/${privateEntry.body._id}`)).status).toBe(404);

    // ...and pointing SHOWCASE_USER_ID at the real user serves nothing at all.
    process.env.SHOWCASE_USER_ID = real.user.id;
    expect((await request(app).get('/api/public/topics')).status).toBe(503);
    expect((await request(app).get(`/api/public/entries/${privateEntry.body._id}`)).status).toBe(503);
  });

  test('nobody can log in as the showcase account', async () => {
    await makeShowcase();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'showcase@code-vault.invalid', password: 'showcase-password' });
    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  test('guests cannot change anything', async () => {
    const { topic, entry } = await makeShowcase();

    expect((await request(app).post('/api/public/entries').send({ title: 'x' })).status).toBe(404);
    expect((await request(app).post('/api/entries').send({ title: 'x', code: 'x', topicId: topic._id })).status).toBe(401);
    expect((await request(app).put(`/api/entries/${entry._id}`).send({ title: 'x' })).status).toBe(401);
    expect((await request(app).delete(`/api/entries/${entry._id}`)).status).toBe(401);
    expect((await request(app).post('/api/topics').send({ name: 'x' })).status).toBe(401);
  });

  test('says so when the showcase is not set up', async () => {
    const res = await request(app).get('/api/public/topics');
    expect(res.status).toBe(503);
  });
});
