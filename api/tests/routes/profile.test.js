import request from 'supertest';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../testDb.js';
import { resetRateLimits } from '../../routes/auth.js';
import { MAX_AVATAR_BYTES } from '../../routes/profile.js';
import User from '../../models/User.js';

beforeAll(connectTestDb);
afterEach(async () => {
  await clearTestDb();
  await resetRateLimits();
});
afterAll(disconnectTestDb);

// Tiny but real image headers, padded with bytes: enough for the magic-byte check.
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 1)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 2)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([100, 0, 0, 0]), Buffer.from('WEBP'), Buffer.alloc(100, 3)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>');
const HTML = Buffer.from('<!DOCTYPE html><script>alert(document.cookie)</script>');
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(100, 4)]);

async function signUp(email = 'example@example.com') {
  const res = await request(app).post('/api/auth/signup').send({ email, password: 'password123', name: 'Test' });
  return `Bearer ${res.body.token}`;
}
const upload = (auth, bytes, type) =>
  request(app).put('/api/profile/avatar').set('Authorization', auth).set('Content-Type', type).send(bytes);
const download = (auth) =>
  request(app).get('/api/profile/avatar').set('Authorization', auth).buffer(true).parse((res, cb) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  });

describe('profile picture upload', () => {
  test('every picture route needs a login', async () => {
    expect((await request(app).get('/api/profile/avatar')).status).toBe(401);
    expect((await request(app).put('/api/profile/avatar').set('Content-Type', 'image/png').send(PNG)).status).toBe(401);
    expect((await request(app).delete('/api/profile/avatar')).status).toBe(401);
  });

  test.each([
    ['PNG', PNG, 'image/png'],
    ['JPEG', JPEG, 'image/jpeg'],
    ['WebP', WEBP, 'image/webp'],
  ])('a real %s is saved and served back exactly, with locked-down headers', async (_name, bytes, type) => {
    const auth = await signUp();
    expect((await download(auth)).status).toBe(404);

    const res = await upload(auth, bytes, type);
    expect(res.status).toBe(200);

    const got = await download(auth);
    expect(got.status).toBe(200);
    expect(got.headers['content-type']).toBe(type);
    expect(got.headers['x-content-type-options']).toBe('nosniff');
    expect(got.headers['content-security-policy']).toMatch(/default-src 'none'/);
    expect(Buffer.compare(got.body, bytes)).toBe(0);
  });

  test.each([
    ['an SVG (can carry scripts)', SVG, 'image/svg+xml'],
    ['an SVG pretending to be a PNG', SVG, 'image/png'],
    ['an HTML page pretending to be a JPEG', HTML, 'image/jpeg'],
    ['a GIF (not on the allowlist)', GIF, 'image/gif'],
    ['a GIF pretending to be a PNG', GIF, 'image/png'],
    ['a real PNG labelled as JPEG', PNG, 'image/jpeg'],
    ['plain text', Buffer.from('hello'), 'text/plain'],
    ['JSON', Buffer.from('{"data":"x"}'), 'application/json'],
  ])('%s is refused with 415 and nothing is saved', async (_name, bytes, type) => {
    const auth = await signUp();
    const res = await upload(auth, bytes, type);
    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: 'Picture must be a PNG, JPEG or WebP image' });
    expect((await download(auth)).status).toBe(404);
  });

  test('a multipart file upload is refused', async () => {
    const auth = await signUp();
    const res = await request(app)
      .put('/api/profile/avatar')
      .set('Authorization', auth)
      .attach('file', PNG, { filename: 'photo.png', contentType: 'image/png' });
    expect(res.status).toBe(415);
  });

  test('a picture over 512 KB is refused with 413 and nothing is saved', async () => {
    const auth = await signUp();
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_AVATAR_BYTES, 0)]);
    const res = await upload(auth, big, 'image/png');
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request body too large' });
    expect((await download(auth)).status).toBe(404);
  });

  test('an empty upload is refused', async () => {
    const auth = await signUp();
    expect((await upload(auth, Buffer.alloc(0), 'image/png')).status).toBe(400);
  });

  test("each user only ever gets their own picture", async () => {
    const me = await signUp('example@example.com');
    const them = await signUp('example2@example.com');
    await upload(them, PNG, 'image/png');
    expect((await download(me)).status).toBe(404);
  });

  test('the picture bytes are never loaded or sent with normal user data', async () => {
    const auth = await signUp();
    await upload(auth, PNG, 'image/png');
    const user = await User.findOne({ email: 'example@example.com' });
    expect(user.avatar).toBeUndefined();
    const login = await request(app).post('/api/auth/login').send({ email: 'example@example.com', password: 'password123' });
    expect(JSON.stringify(login.body)).not.toMatch(/avatar|data/i);
  });

  test('removing the picture works', async () => {
    const auth = await signUp();
    await upload(auth, PNG, 'image/png');
    expect((await request(app).delete('/api/profile/avatar').set('Authorization', auth)).status).toBe(200);
    expect((await download(auth)).status).toBe(404);
  });
});
