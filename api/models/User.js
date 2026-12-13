import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      // 254 is the longest an email address can be (RFC 5321).
      maxlength: [254, 'Email must be 254 characters or fewer'],
    },
    // Stored as a bcrypt hash by the pre-save hook below, never as plain text.
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [60, 'Name must be 60 characters or fewer'],
    },
    // The city chosen in Settings for the weather, as OpenWeatherMap's geocoding matched it.
    // Saving the matched place (not the raw text) means a typo can't be stored, and the
    // weather is looked up by exact coordinates.
    location: {
      type: new mongoose.Schema(
        {
          name: { type: String, required: true, maxlength: 100 },
          region: { type: String, maxlength: 100 },
          country: { type: String, maxlength: 2 },
          lat: { type: Number, required: true, min: -90, max: 90 },
          lon: { type: Number, required: true, min: -180, max: 180 },
        },
        { _id: false }
      ),
      default: undefined,
    },
    // Profile picture, chosen in Settings. Stored here (not on disk: Render's disk is wiped on
    // every deploy). select: false keeps the image bytes out of every normal user query;
    // only the avatar route asks for them.
    avatar: {
      type: new mongoose.Schema(
        {
          data: { type: Buffer, required: true },
          contentType: { type: String, required: true, enum: ['image/png', 'image/jpeg', 'image/webp'] },
          updatedAt: { type: Date, required: true },
        },
        { _id: false }
      ),
      default: undefined,
      select: false,
    },
    role: {
      type: String,
      enum: {
        // "showcase" is the read-only account guests browse (scripts/seedShowcase.js). It can't log in.
        values: ['user', 'admin', 'showcase'],
        message: 'Role must be user, admin or showcase',
      },
      default: 'user',
    },
  },
  { timestamps: true }
);

// Hash the password before saving, but only when it was set or changed.
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

const User = mongoose.model('User', userSchema);

export default User;
