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
