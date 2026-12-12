import mongoose from 'mongoose';

// The topics every new account starts with (created in POST /api/auth/signup).
export const STARTER_TOPICS = [
  { name: 'EXPO', description: 'React Native apps with Expo: screens, gestures, storage, notifications.' },
  { name: 'ASTRO', description: 'Content sites with Astro: pages, layouts, content collections, islands.' },
  { name: 'NEXT.JS', description: 'React apps with Next.js: App Router, layouts, dynamic routes.' },
];

const topicSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [60, 'Name must be 60 characters or fewer'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Description must be 300 characters or fewer'],
      default: '',
    },
    // Order in the Knowledge Panel; starter topics get 0, 1, 2 and new ones go after them.
    order: {
      type: Number,
      default: 0,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
  },
  { timestamps: true }
);

// One user can't have two topics with the same name ("EXPO" twice). Other users can.
topicSchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

const Topic = mongoose.model('Topic', topicSchema);

export default Topic;
