# Code Vault

**A personal library for code you got from AI, saved together with the prompt that produced it.**

When you build with an AI assistant, the code is only half of what's worth keeping. The other half is the prompt that got you there. Code Vault saves both side by side, sorted into topics, so a month later you can find the snippet *and* remember how to ask for it again.

**[Try it live →](https://w6-cap.vercel.app)** No account needed: click **Continue as guest** to browse a sample vault, including an 18-step guide (under **NEXT.JS**) to building an app like this one.

---

## What you can do with it

**Save a snippet with its story.** Each entry holds:
- the **code**
- the **prompt** you used to get it
- **notes** on what it does and when to use it
- the language, tags, and a week number if you're tracking a course or sprint

**Organize by topic.** Group entries into topics like *Expo*, *Astro*, *Next.js* or *Express & MongoDB*. New accounts start with three topics, and you can add, rename or delete them whenever you like.

**Find anything in seconds.** One search box looks through every entry's title, tags, prompt, notes and code at once, and puts the best match at the top. A word in a title counts for more than the same word buried in someone's code. Partial words work too, so `useSta` still finds `useState`.

**Keep your place.** Search and the topic list live in a sidebar that never reloads. Open a result, read it, jump to another page, and your search and results are still waiting.

**Copy in one click.** The code and the prompt each have a **Copy** button, so you can reuse a prompt as easily as the code.

**Share safely with guest mode.** Visitors can explore a read-only showcase vault without signing up. They can browse, search and copy, but they can't change anything, and they never see real users' entries.

**Use it anywhere.** On a phone the sidebar tucks away behind a **☰ Topics & search** button.

## How it works

```
 Browser                      API                          Database
┌──────────────────┐  JSON   ┌────────────────────────┐   ┌──────────────┐
│ Next.js website  │ ──────▶ │ Express server         │ ─▶│ MongoDB      │
│ (Vercel)         │ ◀────── │ (Render)               │ ◀─│ Atlas        │
│                  │  + JWT  │ login · CRUD · search  │   │              │
└──────────────────┘         └────────────────────────┘   └──────────────┘
```

- **Accounts:** passwords are stored as bcrypt hashes, and logins return a JWT that expires after a day. Login and signup are rate-limited to slow down password guessing.
- **Privacy:** every query is filtered by the logged-in user, so nobody can read, edit or delete anyone else's entries. Another user's entry looks exactly like one that doesn't exist.
- **Search:** a weighted MongoDB text index covers five fields, and results are sorted by relevance score. If no whole word matches, a "contains" search takes over. The search box waits until you pause typing (300 ms) and cancels requests that are out of date, so an old search can never overwrite a newer one.
- **Guest mode:** guests read from a dedicated showcase account through separate read-only routes. Nobody can log in as the showcase account, and the guest routes refuse to serve any account that isn't one.

**Built with:** Next.js 16 · React 19 · TypeScript · Express 5 · MongoDB / Mongoose 9 · JWT + bcrypt · Jest + Supertest

---

## Run it yourself

You need **Node.js 22+** and a **MongoDB connection string** (a free MongoDB Atlas cluster works).

### 1. Start the API

```bash
cd api
npm install
```

Create `api/.env`:

```
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/
JWT_SECRET=<any long random string>
DB_NAME=code-vault
PORT=4000
CLIENT_URL=http://localhost:3000
SHOWCASE_USER_ID=
```

Then:

```bash
npm run seed:showcase   # creates the guest showcase vault and fills in SHOWCASE_USER_ID
npm run add:guide -- you@example.com   # optional: copy the 18-step build guide into your account
npm run dev             # API on http://localhost:4000
```

### 2. Start the website

```bash
cd web
npm install
echo NEXT_PUBLIC_API_URL=http://localhost:4000 > .env.local
npm run dev             # site on http://localhost:3000
```

### 3. Run the tests

```bash
cd api
npm test                # 15 tests; they use a separate code-vault-test database
```

The tests cover signup and login, topic and entry CRUD, users being unable to reach each other's data, search ranking, and guests being read-only.

### Deploying

- **API:** `render.yaml` sets up the API on Render. Choose **New → Blueprint**, then fill in `MONGODB_URI`, `SHOWCASE_USER_ID` and `CLIENT_URL`.
- **Website:** deploy `web/` on Vercel, with `NEXT_PUBLIC_API_URL` set to the API's address.

---

## Reference

<details>
<summary><b>Data model</b></summary>

```
User 1 ──── * Topic 1 ──── * Entry
  └──────────────────────────┘ (each entry also references its owner)
```

| Model | Fields |
|---|---|
| **User** | `name`, `email` (unique), `password` (bcrypt hash), `role` (`user` / `admin` / `showcase`) |
| **Topic** | `name` (unique per user), `description`, `order`, `userId` → User |
| **Entry** | `title`, `code`, `language`, `prompt`, `notes`, `tags[]`, `week`, `topicId` → Topic, `userId` → User |

Topics and entries also record `createdAt` and `updatedAt`. Deleting a topic deletes its entries.

</details>

<details>
<summary><b>API routes</b></summary>

| Method | Route | Auth | What it does |
|---|---|---|---|
| POST | `/api/auth/signup` | none | Create an account with 3 starter topics; returns a token |
| POST | `/api/auth/login` | none | Log in; returns a token |
| GET | `/api/topics` | user | My topics, with entry counts |
| POST | `/api/topics` | user | Add a topic |
| PUT | `/api/topics/:id` | user | Rename or change the description |
| DELETE | `/api/topics/:id` | user | Delete a topic and its entries |
| GET | `/api/entries?topic=<id>` | user | Entries in a topic (or the 12 most recent) |
| GET | `/api/entries/search?q=<text>` | user | Ranked search across my entries |
| GET | `/api/entries/:id` | user | One entry |
| POST | `/api/entries` | user | Create an entry |
| PUT | `/api/entries/:id` | user | Update an entry |
| DELETE | `/api/entries/:id` | user | Delete an entry |
| GET | `/api/public/topics` | none | Showcase topics (read-only) |
| GET | `/api/public/entries?topic=<id>` | none | Showcase entries in a topic |
| GET | `/api/public/entries/search?q=<text>` | none | Search the showcase |
| GET | `/api/public/entries/:id` | none | One showcase entry |

"user" means the request needs an `Authorization: Bearer <token>` header.

</details>

<details>
<summary><b>Project structure</b></summary>

```
W6-CAP/
├── render.yaml                Render setup for the API
├── api/                       Express + MongoDB API
│   ├── models/                User, Topic, Entry (with the search index)
│   ├── routes/                auth, topics, entries, public (guest)
│   ├── lib/entryQueries.js    shared reads, including ranked search
│   ├── middleware/            JWT check, error handler
│   ├── scripts/               showcase seed script and its sample entries
│   └── tests/                 Jest + Supertest
└── web/                       Next.js website
    └── src/
        ├── app/               pages: /, login, signup, topics/[id], entries/...
        ├── components/        AppShell, KnowledgePanel, EntryForm, AuthForm, ui
        └── lib/               API client, session, data context, hooks
```

</details>

> **Note:** the API runs on Render's free plan, which sleeps after 15 minutes without visitors. If the site seems slow at first, give it 30–50 seconds to wake up.
