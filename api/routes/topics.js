import express from 'express';
import Topic from '../models/Topic.js';
import Entry from '../models/Entry.js';
import { requireAuth } from '../middleware/auth.js';
import { sendError, isValidId } from '../lib/http.js';
import { listTopics } from '../lib/entryQueries.js';

const router = express.Router();

// Every topic route needs a login. The owner always comes from the token, never the request body.
router.use(requireAuth);

// Copy only fields the client may set.
function pickTopicFields(body = {}) {
  const fields = {};
  if (typeof body.name === 'string') fields.name = body.name;
  if (typeof body.description === 'string') fields.description = body.description;
  return fields;
}

// Load the topic in :id only if it belongs to the caller; otherwise answer 400/404 and return null.
async function findOwnTopic(req, res) {
  if (!isValidId(req.params.id)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return null;
  }
  const topic = await Topic.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!topic) {
    res.status(404).json({ error: 'Topic not found' });
    return null;
  }
  return topic;
}

// GET /api/topics: my topics in panel order, each with its entry count.
router.get('/', async (req, res) => {
  try {
    res.json(await listTopics(req.user.sub));
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/topics: add a topic at the bottom of the panel.
router.post('/', async (req, res) => {
  const fields = pickTopicFields(req.body);
  if (!fields.name?.trim()) {
    return res.status(400).json({ error: 'Name is required' });
  }
  try {
    const last = await Topic.findOne({ userId: req.user.sub }).sort({ order: -1 });
    const topic = await Topic.create({ ...fields, order: (last?.order ?? -1) + 1, userId: req.user.sub });
    res.status(201).json({ ...topic.toObject(), entryCount: 0 });
  } catch (err) {
    sendError(res, err);
  }
});

// PUT /api/topics/:id: rename or change the description.
router.put('/:id', async (req, res) => {
  try {
    const topic = await findOwnTopic(req, res);
    if (!topic) return;
    const fields = pickTopicFields(req.body);
    if (fields.name !== undefined && !fields.name.trim()) {
      return res.status(400).json({ error: 'Name cannot be empty' });
    }
    topic.set(fields);
    await topic.save();
    res.json(topic);
  } catch (err) {
    sendError(res, err);
  }
});

// DELETE /api/topics/:id: delete the topic and every entry in it.
router.delete('/:id', async (req, res) => {
  try {
    const topic = await findOwnTopic(req, res);
    if (!topic) return;
    const { deletedCount } = await Entry.deleteMany({ topicId: topic._id, userId: req.user.sub });
    await topic.deleteOne();
    res.json({ message: 'Topic deleted', topicId: topic._id, entriesDeleted: deletedCount });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
