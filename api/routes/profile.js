import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import User from '../models/User.js';
import { detectImageType, ALLOWED_IMAGE_TYPES } from '../lib/imageType.js';

// Profile picture upload, download and removal. Logged-in users only, and only their own picture.
const router = express.Router();
router.use(requireAuth);

// The website crops and shrinks the picture to 256x256 first (about 20-60 KB), so 512 KB leaves
// plenty of room while stopping anyone from storing large files through the API directly.
export const MAX_AVATAR_BYTES = 512 * 1024;

// Read the body as raw bytes, but only when it claims to be one of the allowed image types.
// Anything else (multipart forms, SVG, text...) is left unread and refused below.
const readImage = express.raw({ type: ALLOWED_IMAGE_TYPES, limit: MAX_AVATAR_BYTES });

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  keyGenerator: (req) => req.user.sub,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many uploads. Please wait a minute and try again.' },
});

const WRONG_TYPE = 'Picture must be a PNG, JPEG or WebP image';

// PUT /api/profile/avatar  (body: the image bytes, Content-Type: image/png | image/jpeg | image/webp)
router.put('/avatar', uploadLimiter, readImage, async (req, res) => {
  // express.raw only fills req.body with a Buffer for an allowed Content-Type.
  if (!Buffer.isBuffer(req.body)) return res.status(415).json({ error: WRONG_TYPE });
  if (req.body.length === 0) return res.status(400).json({ error: 'The picture is empty' });

  // The bytes must really be an allowed image, and match the type the client claimed.
  const actualType = detectImageType(req.body);
  const claimedType = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (!actualType || actualType !== claimedType) return res.status(415).json({ error: WRONG_TYPE });

  try {
    const updatedAt = new Date();
    const result = await User.updateOne(
      { _id: req.user.sub },
      { avatar: { data: req.body, contentType: actualType, updatedAt } },
      { runValidators: true }
    );
    if (result.matchedCount === 0) return res.status(401).json({ error: 'Invalid token' });
    return res.status(200).json({ message: 'Picture saved', updatedAt });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong' });
  }
});

// GET /api/profile/avatar: the picture itself, or 404 if there isn't one.
router.get('/avatar', async (req, res) => {
  try {
    const user = await User.findById(req.user.sub).select('+avatar');
    if (!user?.avatar?.data) return res.status(404).json({ error: 'No profile picture' });

    // Only ever served as the image type its bytes proved to be, and locked down so a browser
    // can't treat it as a page or a script even if something odd got stored.
    res.set({
      'Content-Type': user.avatar.contentType,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Disposition': 'inline; filename="avatar"',
      'Cache-Control': 'private, no-store',
    });
    return res.send(user.avatar.data);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong' });
  }
});

// DELETE /api/profile/avatar
router.delete('/avatar', async (req, res) => {
  try {
    await User.updateOne({ _id: req.user.sub }, { $unset: { avatar: 1 } });
    return res.json({ message: 'Picture removed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong' });
  }
});

export default router;
