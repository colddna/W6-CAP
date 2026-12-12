# Code Vault

**Everything I learned in the course, the code, and the prompts that produced it.**

Code Vault is a web app for saving what you learn while coding with AI. Each entry holds a code snippet, the prompt that produced it, and a note on what it does and when to use it. Entries are grouped into topics like EXPO, ASTRO and NEXT.JS, and a ranked search finds anything across all of them.

It's built for students who learn by prompting: the code is only half the lesson, and the prompt that got you there is the other half.

- **Live site:** https://w6-cap.vercel.app (click **Continue as guest** to look around without an account)
- **API:** https://code-vault-api.onrender.com/api/health (free Render plan: the first request after a quiet spell takes about 30–50 seconds while the server wakes up)

## Features

- **Accounts.** Sign up and log in with email and password (bcrypt + JWT). Every user sees only their own topics and entries.
- **Starter topics.** New accounts start with EXPO, ASTRO and NEXT.JS, and you can add more.
- **Full CRUD.**
  - Topics: create, rename, delete. Deleting a topic also removes its entries, after a warning.
  - Entries: create, view, edit, delete.
- **Knowledge Panel.** A sidebar on every page with search and the topic list. It's part of the root layout, so it never reloads: your search text, results and open topics stay put as you move between pages.
- **Ranked search** _(the untaught feature)_. Searches the title, tags, prompt, notes and code of every entry, with the best matches first.
- **Copy buttons** for the code and the prompt.
- **Guest mode.** "Continue as guest" opens a read-only showcase vault with 12 example entries. Guests can browse, search and copy, but can't change anything.
- **Every state handled.** Loading, empty ("No entries yet"), no results, and "Can't reach the server" with a Retry button. Deletes always ask first.
- **Works on phones.** On small screens the Knowledge Panel slides in from the left.

## Tech stack

| Part | Tech |
|---|---|
| Frontend (`web/`) | Next.js 16 (App Router), React 19, TypeScript, CSS Modules |
| Backend (`api/`) | Node.js, Express 5, Mongoose 9 |
| Database | MongoDB Atlas |
| Auth | bcrypt password hashes, JWT (HS256), rate-limited login and signup |
| Tests | Jest + Supertest (15 API tests) |

## Data model

```
User 1 ──── * Topic 1 ──── * Entry
  └──────────────────────────┘ (each entry also references its owner)
```

**User**

| Field | Type | Notes |
|---|---|---|
| `name` | String | required |
| `email` | String | required, unique, lowercase |
| `password` | String | bcrypt hash, never sent to the browser |
| `role` | String | `user`, `admin` or `showcase` |

**Topic**

| Field | Type | Notes |
|---|---|---|
| `name` | String | required, unique per user |
| `description` | String | optional |
| `order` | Number | position in the Knowledge Panel |
| `userId` | ObjectId → User | the owner |

**Entry**

| Field | Type | Notes |
|---|---|---|
| `title` | String | required |
| `code` | String | required |
| `language` | String | js, jsx, ts, tsx, astro, html, css, json, bash, text |
| `prompt` | String | the prompt that produced the code |
| `notes` | String | what it does and when to use it |
| `tags` | [String] | up to 10 |
| `week` | Number | the course week it came from |
| `topicId` | ObjectId → Topic | the topic it belongs to |
| `userId` | ObjectId → User | the owner |

Topics and entries also get `createdAt` and `updatedAt` automatically.

## API routes

**Auth**

| Method | Route | What it does |
|---|---|---|
| POST | `/api/auth/signup` | Create an account and its 3 starter topics; returns a token |
| POST | `/api/auth/login` | Log in; returns a token |

**Topics** (login required)

| Method | Route | What it does |
|---|---|---|
| GET | `/api/topics` | My topics, each with its entry count |
| POST | `/api/topics` | Add a topic |
| PUT | `/api/topics/:id` | Rename or change the description |
| DELETE | `/api/topics/:id` | Delete a topic and its entries |

**Entries** (login required)

| Method | Route | What it does |
|---|---|---|
| GET | `/api/entries?topic=<id>` | Entries in a topic (or the 12 most recent) |
| GET | `/api/entries/search?q=<text>` | Ranked search across my entries |
| GET | `/api/entries/:id` | One entry |
| POST | `/api/entries` | Create an entry |
| PUT | `/api/entries/:id` | Update an entry |
| DELETE | `/api/entries/:id` | Delete an entry |

**Guest** (no login, read-only, showcase vault only)

| Method | Route |
|---|---|
| GET | `/api/public/topics` |
| GET | `/api/public/entries?topic=<id>` |
| GET | `/api/public/entries/search?q=<text>` |
| GET | `/api/public/entries/:id` |

## Screens

| Page | What you see |
|---|---|
| `/login`, `/signup` | Login and sign-up forms, plus **Continue as guest** |
| `/` | Library: topic cards and recently updated entries |
| `/topics/[id]` | A topic's entries as cards; rename and delete the topic |
| `/entries/[id]` | The code and the prompt (both with Copy buttons), the notes and tags, plus Edit and Delete |
| `/entries/new` | New entry form (opens with the topic already chosen when you start from a topic) |
| `/entries/[id]/edit` | Edit form |

## The untaught feature: ranked full-text search

Type `jwt` or `useState` in the Knowledge Panel, and every entry's title, tags, prompt, notes and code is searched, with the best matches first.

**What I learned to build it:**

1. **MongoDB text indexes** (`api/models/Entry.js`). One text index covers five fields, with weights so a match in the title counts 10× more than a match in the code:
   ```js
   entrySchema.index(
     { title: 'text', tags: 'text', prompt: 'text', notes: 'text', code: 'text' },
     { weights: { title: 10, tags: 6, prompt: 3, notes: 2, code: 1 },
       language_override: 'searchLanguage' }
   );
   ```
2. **`$text` queries sorted by `textScore`** (`api/lib/entryQueries.js`). MongoDB scores each match, and results are sorted best-first.
3. **A partial-match fallback.** Text search only matches whole words, so `useSta` finds nothing. When that happens, the API falls back to a case-insensitive "contains" search on the title, tags and code.
4. **Debouncing** (`web/src/lib/hooks.ts`). The search box waits until you stop typing for 300 ms, so typing "useState" sends one request instead of eight. Older requests are cancelled with `AbortController`, so a slow response can never overwrite a newer one.

**Gotcha I hit:** MongoDB text indexes treat a field named `language` as the human language of the document, like "english" or "spanish". Entries store `language: "js"`, which would make every insert fail. The fix was `language_override: 'searchLanguage'`.

## Guest mode and the showcase vault

Guests browse a **showcase vault**, a separate account with predefined entries. It's never a real user's data:

- **It's not a real login.** The account has the role `showcase` and a random password that's never stored or shown, and `/api/auth/login` refuses that role.
- **Guest routes only serve the showcase.** They read the account named by `SHOWCASE_USER_ID`, and only if it has the `showcase` role. If the setting ever pointed at a real person, guests would get nothing.
- **Guests can't change anything.** The guest routes are GET only. Every route that changes data needs a login token, so the server refuses guests even if someone gets around the hidden buttons.

The showcase entries live in `api/scripts/showcaseData.js`. `npm run seed:showcase` creates the showcase account, or resets it to that file.

## Run it locally

You need Node.js 20+ and a MongoDB connection string (MongoDB Atlas works).

**1. API**

```bash
cd api
npm install
```

Create `api/.env`:

```
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/
JWT_SECRET=<a long random string>
DB_NAME=code-vault
PORT=4000
CLIENT_URL=http://localhost:3000
SHOWCASE_USER_ID=
```

Then:

```bash
npm run seed:showcase   # creates the guest showcase and fills in SHOWCASE_USER_ID
npm run dev             # http://localhost:4000
npm test                # 15 tests, using a separate code-vault-test database
```

**2. Web**

```bash
cd web
npm install
```

Create `web/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Then run:

```bash
npm run dev             # http://localhost:3000
```

## Project structure

```
W6-CAP/
├── api/                       Express + MongoDB API
│   ├── models/                User, Topic, Entry (with the search text index)
│   ├── routes/                auth, topics, entries, public (guest)
│   ├── lib/entryQueries.js    shared reads, including ranked search
│   ├── middleware/            requireAuth (JWT), error handler
│   ├── scripts/               showcase seed script and its entries
│   └── tests/                 Jest + Supertest
└── web/                       Next.js app
    └── src/
        ├── app/               pages: /, login, signup, topics/[id], entries/...
        ├── components/        AppShell, KnowledgePanel, EntryForm, AuthForm, ui
        └── lib/               API client, session, vault context, hooks
```
