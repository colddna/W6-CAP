import mongoose from 'mongoose';

// Turn an error from a database call into a safe response.
// The client only ever gets a short message; the real error stays in the server log.
export function sendError(res, err) {
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) =>
      e.name === 'CastError' ? `Invalid value for ${e.path}` : e.message
    );
    return res.status(400).json({ error: messages.join(', ') });
  }
  if (err.name === 'CastError') {
    const message = err.path === '_id' ? 'Invalid ID format' : `Invalid value for ${err.path}`;
    return res.status(400).json({ error: message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: 'You already have a topic with that name' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong' });
}

export function isValidId(id) {
  return typeof id === 'string' && mongoose.isValidObjectId(id) && /^[a-f\d]{24}$/i.test(id);
}
