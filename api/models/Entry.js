import mongoose from 'mongoose';

export const LANGUAGES = ['js', 'jsx', 'ts', 'tsx', 'astro', 'html', 'css', 'json', 'bash', 'text'];

const entrySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [120, 'Title must be 120 characters or fewer'],
    },
    // The code snippet itself.
    code: {
      type: String,
      required: [true, 'Code is required'],
      maxlength: [20000, 'Code must be 20,000 characters or fewer'],
    },
    language: {
      type: String,
      enum: { values: LANGUAGES, message: `Language must be one of: ${LANGUAGES.join(', ')}` },
      default: 'js',
    },
    // The prompt that produced the code.
    prompt: {
      type: String,
      trim: true,
      maxlength: [5000, 'Prompt must be 5,000 characters or fewer'],
      default: '',
    },
    // What the code does and when to use it.
    notes: {
      type: String,
      trim: true,
      maxlength: [5000, 'Notes must be 5,000 characters or fewer'],
      default: '',
    },
    tags: {
      // Each tag is short: 30 characters at most.
      type: [{ type: String, maxlength: [30, 'Each tag must be 30 characters or fewer'] }],
      default: [],
      validate: {
        validator: (tags) => tags.length <= 10,
        message: 'An entry can have at most 10 tags',
      },
    },
    // The course week it came from.
    week: {
      type: Number,
      min: [1, 'Week must be 1 or more'],
      max: [52, 'Week must be 52 or less'],
    },
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      required: [true, 'topicId is required'],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
  },
  { timestamps: true }
);

// Listing a topic's entries: "this user's entries in this topic, newest first".
entrySchema.index({ userId: 1, topicId: 1, updatedAt: -1 });

// THE UNTAUGHT FEATURE: a text index powers ranked search.
// MongoDB splits these fields into words, and a $text query scores each entry by how well it matches.
// Weights make a match in the title count 10x as much as a match buried in the code.
entrySchema.index(
  { title: 'text', tags: 'text', prompt: 'text', notes: 'text', code: 'text' },
  {
    name: 'entry_search',
    weights: { title: 10, tags: 6, prompt: 3, notes: 2, code: 1 },
    default_language: 'english',
    // By default MongoDB reads a field called "language" as the human language of each document
    // ("english", "spanish"...). Ours holds "js" or "css", which would make every insert fail,
    // so point that setting at a field we never use.
    language_override: 'searchLanguage',
  }
);

const Entry = mongoose.model('Entry', entrySchema);

export default Entry;
