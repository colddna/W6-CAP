# Code Vault

**A personal library for code you got from AI, saved together with the prompt that produced it.**

When you build with an AI assistant, the code is only half of what's worth keeping. The other half is the prompt that got you there. Code Vault saves both side by side, sorted into topics, so a month later you can find the snippet *and* remember how to ask for it again.

**[Try it live →](https://w6-cap.vercel.app)** No account needed: click **Continue as guest** to browse a sample vault, including a 24-step guide (under **NEXT.JS**) to building an app like this one.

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

**Put a face to it.** Upload a profile picture in **Settings**. It's cropped to a square and shrunk in your browser before it's sent, and it shows next to your name in the sidebar.

**Your weather, next to your name.** Pick your city in **Settings** and the current weather (°F and °C, feels-like, humidity, wind) appears there and as a one-line forecast at the bottom of the sidebar. A typo gets "City not found" instead of a wrong place.

**Light or dark, your choice.** Click your name at the bottom of the sidebar to open **Settings** and pick Light, Dark, or Match my system. The choice is remembered on that device (guests too), and the page never flashes the wrong colors while loading.

**Use it anywhere.** On a phone the sidebar tucks away behind a **☰ Topics & search** button.

## How it works

```
 Browser                      API                          Database
┌──────────────────┐  JSON   ┌────────────────────────┐   ┌──────────────┐
│ Next.js website  │ ──────▶ │ Express server         │ ─▶│ MongoDB      │
│ (Vercel)         │ ◀────── │ (Render)               │ ◀─│ Atlas        │
│                  │  + JWT  │ login · CRUD · search  │   │              │
└──────────────────┘         │ weather                │   └──────────────┘
                             └───────────┬────────────┘
                                         │ API key (server only)
                                         ▼
                             ┌────────────────────────┐
                             │ OpenWeatherMap         │
                             └────────────────────────┘
```

- **Accounts:** passwords are stored as bcrypt hashes, and logins return a JWT that expires after a day. Login and signup are rate-limited to slow down password guessing.
- **Privacy:** every query is filtered by the logged-in user, so nobody can read, edit or delete anyone else's entries. Another user's entry looks exactly like one that doesn't exist.
- **Search:** a weighted MongoDB text index covers five fields, and results are sorted by relevance score. If no whole word matches, a "contains" search takes over. The search box waits until you pause typing (300 ms) and cancels requests that are out of date, so an old search can never overwrite a newer one.
- **Uploads:** profile pictures are accepted as PNG, JPEG or WebP only, judged by the file's actual first bytes rather than its name or claimed type, so an SVG or a script renamed `.png` is refused. The server caps them at 512 KB, stores them in MongoDB, and serves them only to their owner with headers that stop a browser treating them as anything but an image.
- **Weather (third-party API):** only the server talks to OpenWeatherMap, and the API key lives only in the server's environment: it never reaches the browser, a response or a log. Cities are checked and matched on the server, weather is cached for 10 minutes, each account is rate-limited, and if the service is down the site says so without leaking details.
- **Guest mode:** guests read from a dedicated showcase account through separate read-only routes. Nobody can log in as the showcase account, and the guest routes refuse to serve any account that isn't one.

**Built with:** Next.js 16 · React 19 · TypeScript · Express 5 · MongoDB / Mongoose 9 · JWT + bcrypt · OpenWeatherMap API · Jest + Supertest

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
OPENWEATHER_API_KEY=<free key from openweathermap.org; optional, only the weather needs it>
```

Then:

```bash
npm run seed:showcase   # creates the guest showcase vault and fills in SHOWCASE_USER_ID
npm run add:guide -- you@example.com   # optional: copy the 24-step build guide into your account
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

- **API:** `render.yaml` sets up the API on Render. Choose **New → Blueprint**, then fill in `MONGODB_URI`, `SHOWCASE_USER_ID`, `CLIENT_URL` and `OPENWEATHER_API_KEY`.
- **Website:** deploy `web/` on Vercel, with `NEXT_PUBLIC_API_URL` set to the API's address.

---

## Data model

```mermaid
erDiagram
    USER ||--o{ TOPIC : "owns"
    USER ||--o{ ENTRY : "owns"
    TOPIC ||--o{ ENTRY : "groups"

    USER {
        ObjectId _id PK
        string name "max 60"
        string email UK "lowercase, max 254"
        string password "bcrypt hash, never sent"
        string role "user | admin | showcase"
        object location "weather city: name, region, country, lat, lon"
        object avatar "picture bytes + type, max 512 KB, never sent with other user data"
        date createdAt
        date updatedAt
    }
    TOPIC {
        ObjectId _id PK
        ObjectId userId FK "owner"
        string name "unique per user, any case"
        string description "max 300"
        number order "position in the sidebar"
        date createdAt
        date updatedAt
    }
    ENTRY {
        ObjectId _id PK
        ObjectId userId FK "owner, checked on every query"
        ObjectId topicId FK "must be the owner's topic"
        string title "required, max 120"
        string code "required, max 20000"
        string language "from a fixed list"
        string prompt "the prompt that produced the code"
        string notes "max 5000"
        string_array tags "up to 10, max 30 chars each"
        number week "optional, 1-52"
        date createdAt
        date updatedAt
    }
    REVOKED_TOKEN {
        string jti UK "id of a logged-out token"
        date expiresAt "TTL: auto-deleted at the token's expiry"
    }
```

**Why it's shaped this way**

- **Three collections, one owner.** A user owns topics, and a topic groups entries: the same "folder → note" shape as the sidebar. Entries are their own collection, not an array inside the topic, so one entry can be read, edited, searched and moved on its own, and a topic never grows past MongoDB's 16 MB document limit.
- **`userId` on entries too, not only on topics.** It is technically repeated (the topic already knows its owner), but it means every query can filter by owner directly: `{ _id, userId }`. One condition enforces "you only see your own data", with no lookup that could be forgotten. Moving an entry to another topic re-checks that the new topic is also yours.
- **References, not embedding.** `topicId` and `userId` are references (`ref`), so renaming a topic changes one document, and `populate()` fetches the topic name when needed.
- **Indexes match the screens.** `{ userId, topicId, updatedAt }` serves "this topic's entries, newest first". A weighted text index (title 10, tags 6, prompt 3, notes 2, code 1) ranks search results, so a match in a title beats one buried in code. Topic names are unique per user, ignoring case, so "Expo" and "EXPO" can't both exist.
- **Guest mode is data, not a copy.** The showcase is a normal user with `role: "showcase"` that can't log in. Guests read only its data, so guest and real accounts never share or mirror anything.
- **Limits live in the schema.** Required fields, max lengths, the language list and the tag caps are in the models, so bad data is refused even if a route forgets to check.
- **Logout is a small collection of its own.** A JWT stays valid until it expires, so a logged-out token's `jti` is stored in `REVOKED_TOKEN`. A TTL index deletes each record when the token would have expired anyway, so the list never grows.
- **Deleting a topic deletes its entries**, so nothing is left pointing at a topic that's gone.

---

## Reference

<details>
<summary><b>API routes</b></summary>

| Method | Route | Auth | What it does |
|---|---|---|---|
| POST | `/api/auth/signup` | none | Create an account with 3 starter topics; returns a token |
| POST | `/api/auth/login` | none | Log in; returns a token |
| POST | `/api/auth/logout` | user | End this session on the server, so a copied token stops working |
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
| GET | `/api/profile/avatar` | user | My profile picture (404 if none) |
| PUT | `/api/profile/avatar` | user | Upload a picture: raw PNG / JPEG / WebP bytes, max 512 KB |
| DELETE | `/api/profile/avatar` | user | Remove my picture |
| GET | `/api/weather` | user | Current weather for my saved city (from OpenWeatherMap, via the server) |
| GET | `/api/weather/location` | user | My saved city, or none |
| PUT | `/api/weather/location` | user | Look up a city and save the match |
| DELETE | `/api/weather/location` | user | Stop showing weather |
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
