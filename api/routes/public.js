// Guest browsing: read-only routes with no login, limited to the showcase vault
// (the account named by SHOWCASE_USER_ID). There are deliberately no POST, PUT or DELETE
// routes here, so a guest has no way to change anything, whatever the website shows or hides.
import express from 'express';
import { isValidId, sendError } from '../lib/http.js';
import { listTopics, listEntries, getEntry, searchEntries } from '../lib/entryQueries.js';

const router = express.Router();

// Read at request time (not import time), so tests and .env changes are picked up.
function showcaseOwner(res) {
  const id = process.env.SHOWCASE_USER_ID;
  if (!isValidId(id)) {
    res.status(503).json({ error: 'Guest browsing is not set up yet' });
    return null;
  }
  return id;
}

// Wraps a read query so each route is one line.
function publicRoute(run) {
  return async (req, res) => {
    const ownerId = showcaseOwner(res);
    if (!ownerId) return;
    try {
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
