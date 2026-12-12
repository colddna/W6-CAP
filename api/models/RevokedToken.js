import mongoose from 'mongoose';

// Tokens that were logged out before they expired. A JWT stays valid until its expiry on its own,
// so logout records the token's unique id (jti) here and requireAuth refuses any id on this list.
const revokedTokenSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  // When the token would have expired anyway. MongoDB's TTL index deletes the record then,
  // so this list only ever holds tokens that could still be used.
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

const RevokedToken = mongoose.model('RevokedToken', revokedTokenSchema);

export default RevokedToken;
