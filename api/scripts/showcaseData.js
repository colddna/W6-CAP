// The predefined entries guests see in the showcase vault.
// Edit this file and run `npm run seed:showcase` again to reset the showcase to it.

import { BUILD_GUIDE_ENTRIES, BUILD_GUIDE_TOPIC_DESCRIPTION } from './buildGuide.js';

export const SHOWCASE_TOPICS = [
  {
    name: 'EXPO',
    description: 'React Native apps with Expo: screens, gestures, storage, notifications. (Built in CMMS.)',
    entries: [
      {
        title: 'Long press to mark a task done',
        language: 'tsx',
        week: 5,
        tags: ['gesture', 'pressable', 'confirm'],
        prompt:
          'In my task row, add a long press gesture that asks "Mark as done?" before logging the task to History. A normal tap should still open the task.',
        notes:
          'Pressable has both onPress and onLongPress, so one row can do two different things. Always confirm before changing data, so nobody marks something done by accident.',
        code: `<Pressable
  onPress={() => router.push(\`/task/\${task.id}\`)}
  onLongPress={handleLongPress}
  delayLongPress={400}
  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
>
  <Text style={styles.title}>{task.name}</Text>
</Pressable>

function handleLongPress() {
  Alert.alert("Mark as done?", task.name, [
    { text: "Cancel", style: "cancel" },
    { text: "Yes", onPress: () => markDone(task.id) },
  ]);
}`,
      },
      {
        title: 'Save a list with AsyncStorage',
        language: 'ts',
        week: 5,
        tags: ['asyncstorage', 'persistence', 'storage'],
        prompt:
          'Save my equipment list on the device so it is still there after the app reloads. If nothing is saved yet, use the demo equipment.',
        notes:
          'AsyncStorage only stores strings, so JSON.stringify on save and JSON.parse on load. Check the shape of what you load: old saves might not match the current type.',
        code: `import AsyncStorage from "@react-native-async-storage/async-storage";

const EQUIPMENT_STORAGE_KEY = "equipmentList";

export async function loadEquipmentList(): Promise<Equipment[]> {
  try {
    const saved = await AsyncStorage.getItem(EQUIPMENT_STORAGE_KEY);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (isEquipmentList(parsed)) return parsed;
    }
  } catch (error) {
    console.warn("Couldn't load the equipment list:", error);
  }
  return EQUIPMENT; // first launch: demo data
}

export async function saveEquipmentList(list: Equipment[]) {
  await AsyncStorage.setItem(EQUIPMENT_STORAGE_KEY, JSON.stringify(list));
}`,
      },
      {
        title: 'Daily reminder notification',
        language: 'ts',
        week: 5,
        tags: ['notifications', 'permissions', 'android'],
        prompt:
          'Add a Reminders switch in Settings. When it is turned on, ask for notification permission, then schedule a daily reminder at the time I pick. Turning it off cancels everything.',
        notes:
          'On Android 13+, create a notification channel before asking for permission or the prompt may not show. Give each reminder a fixed identifier so you never schedule duplicates.',
        code: `import * as Notifications from "expo-notifications";

export async function turnOnReminders(time: { hour: number; minute: number }) {
  await Notifications.setNotificationChannelAsync("reminders", {
    name: "Reminders",
    importance: Notifications.AndroidImportance.HIGH,
  });

  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return false;

  await Notifications.scheduleNotificationAsync({
    identifier: "daily-tasks",
    content: { title: "CMMS", body: "Time to check your daily tasks." },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: time.hour,
      minute: time.minute,
      channelId: "reminders",
    },
  });
  return true;
}`,
      },
    ],
  },
  {
    name: 'ASTRO',
    description: 'Content sites with Astro: pages, layouts, content collections, islands.',
    entries: [
      {
        title: 'React island with client:load',
        language: 'astro',
        week: 5,
        tags: ['islands', 'hydration', 'react'],
        prompt:
          'Add a Save button to each article page. The page itself should stay static HTML; only the button should be interactive and remember its state.',
        notes:
          'Astro ships zero JavaScript by default. A client:* directive turns one component into an "island" that hydrates in the browser. client:load hydrates right away; client:idle waits until the browser is idle; client:visible waits until it scrolls into view.',
        code: `---
import BaseLayout from '../../layouts/BaseLayout.astro';
import SaveButton from '../../components/SaveButton.jsx';
const { entry } = Astro.props;
const { Content } = await render(entry);
---
<BaseLayout title={entry.data.title}>
  <article>
    <h1>{entry.data.title}</h1>
    <Content />
    <SaveButton client:load articleSlug={entry.id} />
  </article>
</BaseLayout>`,
      },
      {
        title: 'Island state saved in localStorage',
        language: 'jsx',
        week: 5,
        tags: ['islands', 'localstorage', 'usestate'],
        prompt: 'Make the Save button remember whether each article is saved, using localStorage.',
        notes:
          'localStorage only exists in the browser, so read it inside useEffect (after hydration), never at the top of the component.',
        code: `import { useEffect, useState } from 'react';

export default function SaveButton({ articleSlug }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(localStorage.getItem(\`save:\${articleSlug}\`) === 'saved');
  }, [articleSlug]);

  function handleClick() {
    const next = !saved;
    setSaved(next);
    localStorage.setItem(\`save:\${articleSlug}\`, next ? 'saved' : 'unsaved');
  }

  return <button onClick={handleClick}>{saved ? 'SAVED' : 'SAVE'}</button>;
}`,
      },
      {
        title: 'Dynamic article pages with getStaticPaths',
        language: 'astro',
        week: 5,
        tags: ['routing', 'content collections', 'static'],
        prompt: 'Generate one page per article in my content collection at /articles/[slug].',
        notes:
          'In a static Astro site, a [slug] page must export getStaticPaths so Astro knows every page to build ahead of time.',
        code: `---
import { getCollection } from 'astro:content';

export async function getStaticPaths() {
  const articles = await getCollection('articles');
  return articles.map((entry) => ({
    params: { slug: entry.id },
    props: { entry },
  }));
}
---`,
      },
    ],
  },
  {
    name: 'NEXT.JS',
    description: BUILD_GUIDE_TOPIC_DESCRIPTION,
    // The step-by-step build guide lives in buildGuide.js, shared with scripts/addBuildGuide.js.
    entries: BUILD_GUIDE_ENTRIES,
  },
  {
    name: 'EXPRESS & MONGODB',
    description: 'APIs with Express, Mongoose and JWT login. (Built in first-server and the Code Vault API.)',
    entries: [
      {
        title: 'requireAuth middleware (JWT)',
        language: 'js',
        week: 6,
        tags: ['jwt', 'auth', 'middleware', 'express'],
        prompt:
          'Protect my routes: require an "Authorization: Bearer <token>" header with a valid JWT, and put the decoded user on req.user.',
        notes:
          'Pin the algorithm (HS256) so a token cannot choose a weaker one. Return 401 for a missing, malformed, invalid or expired token.',
        code: `import jwt from 'jsonwebtoken';

export function requireAuth(req, res, next) {
  const match = req.headers.authorization?.match(/^Bearer\\s+(\\S+)$/i);
  if (!match) return res.status(401).json({ error: 'Authorization header missing' });

  try {
    req.user = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    return res.status(401).json({ error: message });
  }
}`,
      },
      {
        title: 'Hash passwords with a pre-save hook',
        language: 'js',
        week: 6,
        tags: ['bcrypt', 'mongoose', 'security'],
        prompt: 'Store passwords as bcrypt hashes, never plain text, and only re-hash when the password changes.',
        notes: 'isModified("password") stops the hook from hashing an already-hashed password when other fields are saved.',
        code: `import bcrypt from 'bcryptjs';

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});`,
      },
      {
        title: 'Ranked search with a text index',
        language: 'js',
        week: 6,
        tags: ['search', 'mongodb', 'text index', 'untaught'],
        prompt:
          'Search entries by title, tags, prompt, notes and code, with the best matches first. A match in the title should count more than one in the code.',
        notes:
          'One text index per collection. Weights decide how much each field counts. Gotcha: a field called "language" is read as the human language of the document, so set language_override to another name.',
        code: `entrySchema.index(
  { title: 'text', tags: 'text', prompt: 'text', notes: 'text', code: 'text' },
  {
    weights: { title: 10, tags: 6, prompt: 3, notes: 2, code: 1 },
    language_override: 'searchLanguage',
  }
);

const results = await Entry.find(
  { userId, $text: { $search: q } },
  { score: { $meta: 'textScore' } }
).sort({ score: { $meta: 'textScore' } });`,
      },
    ],
  },
];
