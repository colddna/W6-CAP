import express from 'express';
import Entry from '../models/Entry.js';
import Topic from '../models/Topic.js';
import { requireAuth } from '../middleware/auth.js';
import { sendError, isValidId } from '../lib/http.js';
import { listEntries, getEntry, searchEntries } from '../lib/entryQueries.js';

const router = express.Router();

// Every entry route needs a login. Guests use the read-only copies in routes/public.js.
router.use(requireAuth);

const STRING_FIELDS = ['title', 'code', 'language', 'prompt', 'notes'];

// Copy only fields the client may set, so they can't change userId, _id or timestamps.
// Returns { fields } or { error }.
function pickEntryFields(body = {}) {
  const fields = {};
  for (const name of STRING_FIELDS) {
    if (body[name] === undefined) continue;
    if (typeof body[name] !== 'string') return { error: `${name} must be text` };
    fields[name] = body[name];
  }

  // Tags may arrive as an array or as "jwt, auth, express". Stored lowercase with no repeats.
  if (body.tags !== undefined) {
    const raw = typeof body.tags === 'string' ? body.tags.split(',') : body.tags;
    if (!Array.isArray(raw) || raw.some((t) => typeof t !== 'string')) {
      return { error: 'tags must be a list of words' };
    }
    fields.tags = [...new Set(raw.map((t) => t.trim().toLowerCase()).filter(Boolean))];
    if (fields.tags.some((t) => t.length > 30)) {
      return { error: 'Each tag must be 30 characters or fewer' };
    }
  }

  // Week may be blank (no week), or a whole number.
  if (body.week !== undefined) {
    if (body.week === null || body.week === '') {
      fields.week = undefined;
    } else {
      const week = Number(body.week);
      if (!Number.isInteger(week)) return { error: 'week must be a whole number' };
      fields.week = week;
    }
  }

  if (body.topicId !== undefined) fields.topicId = body.topicId;
  return { fields };
}

// An entry may only be filed under one of the caller's own topics.
async function ownsTopic(userId, topicId) {
  if (!isValidId(topicId)) return false;
  return Boolean(await Topic.exists({ _id: topicId, userId }));
}

// GET /api/entries?topic=<id>: a topic's entries. Without ?topic, the 12 most recently updated.
router.get('/', async (req, res) => {
  try {
    const { status, body } = await listEntries(req.user.sub, req.query.topic);
    res.status(status).json(body);
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/entries/search?q=jwt: ranked search across all my entries.
// Declared before /:id, otherwise Express would treat "search" as an id.
router.get('/search', async (req, res) => {
  try {
    const { status, body } = await searchEntries(req.user.sub, req.query.q);
    res.status(status).json(body);
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { status, body } = await getEntry(req.user.sub, req.params.id);
    res.status(status).json(body);
  } catch (err) {
    sendError(res, err);
  }
});

router.post('/', async (req, res) => {
  const { fields, error } = pickEntryFields(req.body);
  if (error) return res.status(400).json({ error });
  if (!fields.title?.trim()) return res.status(400).json({ error: 'Title is required' });
  if (!fields.code?.trim()) return res.status(400).json({ error: 'Code is required' });
  if (!fields.topicId) return res.status(400).json({ error: 'Pick a topic' });

  try {
    if (!(await ownsTopic(req.user.sub, fields.topicId))) {
      return res.status(400).json({ error: 'That topic does not exist' });
    }
    const entry = await Entry.create({ ...fields, userId: req.user.sub });
    await entry.populate('topicId', 'name');
    res.status(201).json(entry);
  } catch (err) {
    sendError(res, err);
  }
});

router.put('/:id', async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid ID format' });
  const { fields, error } = pickEntryFields(req.body);
  if (error) return res.status(400).json({ error });
  if (fields.title !== undefined && !fields.title.trim()) {
    return res.status(400).json({ error: 'Title cannot be empty' });
  }
  if (fields.code !== undefined && !fields.code.trim()) {
    return res.status(400).json({ error: 'Code cannot be empty' });
  }

  try {
    const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.sub });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    if (fields.topicId !== undefined && !(await ownsTopic(req.user.sub, fields.topicId))) {
      return res.status(400).json({ error: 'That topic does not exist' });
    }
    // save() runs the schema validators, so a bad language or week still gets a 400.
    entry.set(fields);
    await entry.save();
    await entry.populate('topicId', 'name');
    res.json(entry);
  } catch (err) {
    sendError(res, err);
  }
});

router.delete('/:id', async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid ID format' });
  try {
    const entry = await Entry.findOneAndDelete({ _id: req.params.id, userId: req.user.sub });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    res.json({ message: 'Entry deleted', entryId: entry._id });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
