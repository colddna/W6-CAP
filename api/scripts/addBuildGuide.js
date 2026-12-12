// Copies the step-by-step build guide (scripts/buildGuide.js) into a real account's NEXT.JS topic.
//
//   npm run add:guide -- you@example.com
//
// Safe to run again: it replaces earlier copies of the guide (entries in NEXT.JS titled "Step NN: ..."),
// and never touches the account's other entries. Creates the NEXT.JS topic if it's missing.
import mongoose from 'mongoose';
import { loadConfig } from '../config/db.js';
import User from '../models/User.js';
import Topic from '../models/Topic.js';
import Entry from '../models/Entry.js';
import { BUILD_GUIDE_ENTRIES, BUILD_GUIDE_TOPIC_DESCRIPTION } from './buildGuide.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: npm run add:guide -- you@example.com');
  process.exit(1);
}

const { mongoUri, dbName } = loadConfig();
await mongoose.connect(mongoUri, { dbName });

try {
  const user = await User.findOne({ email });
  if (!user) {
    console.error(`No account with the email ${email}.`);
    process.exitCode = 1;
  } else if (user.role === 'showcase') {
    console.error('That is the showcase account: use npm run seed:showcase instead.');
    process.exitCode = 1;
  } else {
    let topic = await Topic.findOne({ userId: user._id, name: 'NEXT.JS' }).collation({ locale: 'en', strength: 2 });
    if (!topic) {
      const last = await Topic.findOne({ userId: user._id }).sort({ order: -1 });
      topic = await Topic.create({
        name: 'NEXT.JS',
        description: BUILD_GUIDE_TOPIC_DESCRIPTION,
        order: (last?.order ?? -1) + 1,
        userId: user._id,
      });
    }

    // Earlier copies of the guide, including steps that were renamed or renumbered since.
    const { deletedCount } = await Entry.deleteMany({ userId: user._id, topicId: topic._id, title: /^Step \d{2}: / });

    // Insert last step first, so Step 01 is the most recently updated and lists at the top.
    for (const entry of [...BUILD_GUIDE_ENTRIES].reverse()) {
      await Entry.create({ ...entry, topicId: topic._id, userId: user._id });
    }

    const total = await Entry.countDocuments({ userId: user._id, topicId: topic._id });
    console.log(`✅ Added ${BUILD_GUIDE_ENTRIES.length} guide steps to ${user.name}'s NEXT.JS topic` +
      (deletedCount ? ` (replaced ${deletedCount} older copies)` : '') + `. NEXT.JS now has ${total} entries.`);
  }
} finally {
  await mongoose.disconnect();
}
