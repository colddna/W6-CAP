// Creates (or resets) the showcase vault that guests browse.
//
//   npm run seed:showcase
//
// The showcase is its own account, separate from every real user:
// - It gets a long random password that is never printed or stored anywhere,
//   and the role "showcase", which POST /api/auth/login refuses. Nobody can log in as it.
// - Its topics and entries come from scripts/showcaseData.js. Running this again
//   wipes them and loads that file fresh.
// - Its id is written to .env as SHOWCASE_USER_ID. Restart the API afterwards.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { loadConfig } from '../config/db.js';
import User from '../models/User.js';
import Topic from '../models/Topic.js';
import Entry from '../models/Entry.js';
import { SHOWCASE_TOPICS } from './showcaseData.js';

export const SHOWCASE_EMAIL = 'showcase@code-vault.invalid';

const { mongoUri, dbName } = loadConfig();
await mongoose.connect(mongoUri, { dbName });

try {
  let user = await User.findOne({ email: SHOWCASE_EMAIL });
  if (!user) {
    user = await User.create({
      email: SHOWCASE_EMAIL,
      name: 'Code Vault Showcase',
      password: crypto.randomBytes(32).toString('hex'),
      role: 'showcase',
    });
  }

  // Start clean, then load the predefined topics and entries.
  await Entry.deleteMany({ userId: user._id });
  await Topic.deleteMany({ userId: user._id });

  let entryCount = 0;
  for (const [order, { entries, ...topicFields }] of SHOWCASE_TOPICS.entries()) {
    const topic = await Topic.create({ ...topicFields, order, userId: user._id });
    // Insert oldest-first so the first entry in the file ends up at the top of "recent".
    for (const entry of [...entries].reverse()) {
      await Entry.create({ ...entry, topicId: topic._id, userId: user._id });
      entryCount += 1;
    }
  }
  await Entry.syncIndexes();

  // Point the API at this account.
  const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
  const env = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  const line = `SHOWCASE_USER_ID=${user.id}`;
  const updated = /^SHOWCASE_USER_ID=.*$/m.test(env)
    ? env.replace(/^SHOWCASE_USER_ID=.*$/m, line)
    : `${env.trimEnd()}\n${line}\n`;
  fs.writeFileSync(envPath, updated);

  console.log(`✅ Showcase vault ready: ${SHOWCASE_TOPICS.length} topics, ${entryCount} entries.`);
  console.log(`   SHOWCASE_USER_ID=${user.id} saved in .env. Restart the API to use it.`);
} finally {
  await mongoose.disconnect();
}
