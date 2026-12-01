# Budget Message Wall (Lab 5)

A message wall for the Student Expense Tracker (Lab 4) where students post budgeting tips,
questions and wins. Three-tier: browser → Express → SQLite.

| Layer | Files | Job |
|---|---|---|
| Presentation | `public/index.html`, `public/app.js`, `public/styles.css` | Form + wall in the browser; talks to the server only via `fetch` |
| Application | `server.js` | Express: serves `public/`, JSON API, validates every message |
| Data | `db.js` → `messages.db` | SQLite table, prepared statements, no SQL anywhere else |

## Run (Windows PowerShell)

```powershell
cd "C:\Users\SQkat\OneDrive\Documents\New folder\Lab 5\labs\lab-05\message-wall"
npm install
npm start
```

Open http://localhost:3000. Stop with `Ctrl+C`. Use `npm run dev` to auto-restart on file changes.
Requires Node 22.13+ (uses the built-in `node:sqlite`). Delete `messages.db` to reset the wall.

## API

| Method | Path | Body | Responses |
|---|---|---|---|
| GET | `/api/messages` | — | 200 list, newest first |
| POST | `/api/messages` | `{ author, body, tag }` | 201 saved message, 400 `{ error }` |
| DELETE | `/api/messages/:id` | — | 204, 404 |

Rules: name 1–40 chars, message 1–280 chars, tag is `Tip`, `Question` or `Win`.
