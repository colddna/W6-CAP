// Read queries shared by the logged-in routes (routes/entries.js) and the guest routes (routes/public.js).
// Every function takes ownerId first, so a query can never return someone else's entries.
import mongoose from 'mongoose';
import Entry from '../models/Entry.js';
import Topic from '../models/Topic.js';
import { isValidId } from './http.js';

const LIST_LIMIT = 100;
const SEARCH_LIMIT = 20;
const MAX_QUERY_LENGTH = 100;

// Cards in a list don't need the whole snippet: send a short preview instead.
const CARD_FIELDS = 'title language tags week topicId createdAt updatedAt code';

function toCard(entry) {
  const obj = entry.toObject ? entry.toObject() : entry;
  const { code = '', ...rest } = obj;
  return { ...rest, preview: code.split('\n').slice(0, 4).join('\n').slice(0, 300) };
}

export async function listTopics(ownerId) {
  const topics = await Topic.find({ userId: ownerId }).sort({ order: 1, createdAt: 1 }).lean();
  // Entry count per topic, for the Knowledge Panel ("EXPO (12)").
  // aggregate() doesn't convert strings to ObjectIds the way find() does, so do it here.
  const counts = await Entry.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(String(ownerId)) } },
    { $group: { _id: '$topicId', count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [c._id.toString(), c.count]));
  return topics.map((t) => ({ ...t, entryCount: countById.get(t._id.toString()) ?? 0 }));
}

// ?topic=<id> lists one topic; without it, the most recently updated entries across all topics.
export async function listEntries(ownerId, topicId) {
  const filter = { userId: ownerId };
  if (topicId !== undefined) {
    if (!isValidId(topicId)) return { status: 400, body: { error: 'Invalid topic id' } };
    filter.topicId = topicId;
  }
  const entries = await Entry.find(filter)
    .select(CARD_FIELDS)
    .sort({ updatedAt: -1 })
    .limit(topicId ? LIST_LIMIT : 12)
    .populate('topicId', 'name');
  return { status: 200, body: entries.map(toCard) };
}

export async function getEntry(ownerId, id) {
  if (!isValidId(id)) return { status: 400, body: { error: 'Invalid ID format' } };
  // Filtering by owner means someone else's entry looks exactly like a missing one: 404, no hints.
  const entry = await Entry.findOne({ _id: id, userId: ownerId }).populate('topicId', 'name');
  if (!entry) return { status: 404, body: { error: 'Entry not found' } };
  return { status: 200, body: entry };
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// THE UNTAUGHT FEATURE: ranked full-text search.
// 1. $text finds whole-word matches using the text index on Entry, and
//    { $meta: 'textScore' } gives each match a relevance score (title matches weigh most).
// 2. Text search only matches whole words ("use" won't find "useState"), so when it finds
//    nothing we fall back to a plain "contains" search on the title, tags and code.
export async function searchEntries(ownerId, rawQuery) {
  const q = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  if (!q) return { status: 400, body: { error: 'Search text is required (?q=...)' } };
  if (q.length > MAX_QUERY_LENGTH) {
    return { status: 400, body: { error: `Search text must be ${MAX_QUERY_LENGTH} characters or fewer` } };
  }

  const ranked = await Entry.find(
    { userId: ownerId, $text: { $search: q } },
    { score: { $meta: 'textScore' } }
  )
    .select(CARD_FIELDS)
    .sort({ score: { $meta: 'textScore' } })
    .limit(SEARCH_LIMIT)
    .populate('topicId', 'name');

  if (ranked.length > 0) {
    return { status: 200, body: { query: q, mode: 'ranked', results: ranked.map(toCard) } };
  }

  const pattern = new RegExp(escapeRegex(q), 'i');
  const partial = await Entry.find({
    userId: ownerId,
    $or: [{ title: pattern }, { tags: pattern }, { code: pattern }],
  })
    .select(CARD_FIELDS)
    .sort({ updatedAt: -1 })
    .limit(SEARCH_LIMIT)
    .populate('topicId', 'name');

  return { status: 200, body: { query: q, mode: 'partial', results: partial.map(toCard) } };
}
