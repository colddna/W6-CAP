// Guest browsing: read-only routes with no login, limited to the showcase vault.
//
// The showcase is its own account (role "showcase", created by scripts/seedShowcase.js),
// separate from every real user. These routes only serve an account with that role, so even
// if SHOWCASE_USER_ID were pointed at a real person by mistake, guests would see nothing of theirs.
// There are deliberately no POST, PUT or DELETE routes here: a guest cannot change anything.
import express from 'express';
import User from '../models/User.js';
import { isValidId, sendError } from '../lib/http.js';
import { listTopics, listEntries, getEntry, searchEntries } from '../lib/entryQueries.js';

const router = express.Router();

const NOT_SET_UP = { error: 'Guest browsing is not set up yet' };

// Remembers which ids were confirmed as showcase accounts, so it's one lookup per id, not per request.
const confirmedShowcaseIds = new Set();

// Read at request time (not import time), so tests and .env changes are picked up.
async function showcaseOwner() {
  const id = process.env.SHOWCASE_USER_ID;
  if (!isValidId(id)) return null;
  if (confirmedShowcaseIds.has(id)) return id;
  if (await User.exists({ _id: id, role: 'showcase' })) {
    confirmedShowcaseIds.add(id);
    return id;
  }
  return null;
}

// For tests, which create and delete showcase accounts between runs.
export function resetShowcaseCache() {
  confirmedShowcaseIds.clear();
}

// Wraps a read query so each route is one line.
function publicRoute(run) {
  return async (req, res) => {
    try {
      const ownerId = await showcaseOwner();
      if (!ownerId) return res.status(503).json(NOT_SET_UP);
      const result = await run(ownerId, req);
      if (result.status) return res.status(result.status).json(result.body);
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  };
}

router.get('/topics', publicRoute((ownerId) => listTopics(ownerId)));
router.get('/entries', publicRoute((ownerId, req) => listEntries(ownerId, req.query.topic)));
router.get('/entries/search', publicRoute((ownerId, req) => searchEntries(ownerId, req.query.q)));
router.get('/entries/:id', publicRoute((ownerId, req) => getEntry(ownerId, req.params.id)));

export default router;
