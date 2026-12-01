# Trace: posting a message on the Message Wall

Here is the path my latest post took from the browser to the database and back. I've posted four
messages so far, and this uses #4 (name "hello world", message "message 4", type Tip). The other
three went through the same steps.

File paths are relative to `labs/lab-05/message-wall/`.

## 1. Front end: the form is submitted
**`public/index.html:21-43`**: clicking **Post to wall** (`<button type="submit">` on line 43) fires
a `submit` event on `<form id="message-form">`. The values come from `#author` (line 25), `#tag`
(line 29) and `#body` (line 38).

**`public/app.js:84`**: this handler catches the event (it's an unnamed function, not a named one):
- **Line 85:** `event.preventDefault()` stops the browser's normal form submit, which would reload
  the page.
- **Line 86:** the button is disabled so I can't post twice.
- **Lines 88-92:** `fetch` sends the request.

## 2. The request
```http
POST /api/messages HTTP/1.1
Host: localhost:3000
Content-Type: application/json

{"author":"hello world","body":"message 4","tag":"Tip"}
```
Line 91 builds this JSON body with `JSON.stringify` from the three inputs.

## 3. Server: Express handles the request
Express runs its steps in the order they're registered in `server.js`:
- **Line 18:** `express.json()` sees `Content-Type: application/json` and turns the body text into
  the object `req.body`.
- **Line 19:** `express.static` looks for a file in `public/` called `api/messages`. There isn't one,
  so it passes the request along.
- **Line 37:** the `GET /api/messages` route is skipped because the method is POST.
- **Line 42:** the `app.post("/api/messages", ...)` route matches, and this handler runs.

**Line 43** calls `validateMessage(req.body)`, defined on **lines 22-34**:
- Lines 23-25 trim the name and message.
- Lines 27-31 run five checks: name present, name ≤ 40 characters, message present, message ≤ 280
  characters, and tag is one of `["Tip","Question","Win"]` (that list comes from `db.js:14`). All
  five passed.
- Line 33 returns `{ value: { author: "hello world", body: "message 4", tag: "Tip" } }`.

**Line 44:** there was no `error`, so it skipped the 400 response.
**Line 45:** it called `addMessage(value)`, the function imported from `db.js` on line 12.

## 4. Data layer: the SQL that ran
**`db.js:49-51`**: `addMessage` runs `insertStmt.get("hello world", "message 4", "Tip")`.

That statement was prepared once, when the server started, on **lines 37-40**:
```sql
INSERT INTO messages (author, body, tag) VALUES (?, ?, ?)
RETURNING id, author, body, tag, created_at AS createdAt
```
- **Placeholders:** SQLite filled the three `?` placeholders with my values. They're sent separately
  from the SQL text, which is what blocks SQL injection.
- **Database checks:** the `CHECK` rules from the table definition (**lines 22-24**) ran again inside
  SQLite, and they passed.
- **Automatic fields:** SQLite assigned `id = 4` itself (`AUTOINCREMENT`, line 21). It filled
  `created_at` from the default on **line 25**, `strftime('%Y-%m-%dT%H:%M:%fZ','now')`, which gave
  `2026-12-01T20:34:18.944Z`.
- **The saved row comes back:** `RETURNING` hands the new row back, and `.get()` turns it into a plain
  JavaScript object.

The row was written to `messages.db`.

## 5. The response
Back in **`server.js:45`**, `res.status(201).json(...)` sent:
```http
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"id":4,"author":"hello world","body":"message 4","tag":"Tip","createdAt":"2026-12-01T20:34:18.944Z"}
```

## 6. Front end: the wall is redrawn
Back in **`public/app.js`**:
- **Line 93:** `res.json()` turns the response into an object.
- **Line 94:** `res.ok` is true because 201 is a success code, so it skipped the error message.
- **Lines 99-101:** it clears the message box, resets the counter to `0 / 280` and shows "Posted to
  the wall."
- **Line 102:** it calls `loadMessages()`, which starts a second round trip:
  - **`app.js:69`**: sends `GET /api/messages`.
  - **`server.js:37-38`**: calls `listMessages()`.
  - **`db.js:44-45` → lines 31-36**: runs
    `SELECT id, author, body, tag, created_at AS createdAt FROM messages ORDER BY id DESC LIMIT ?`
    with `100`.
  - **Response:** `200` with all 4 messages, newest first.
  - **`app.js:61-62`**: `renderWall` replaces the list contents. `renderMessage` (lines 25-58) builds
    each card, putting the text in with `textContent` (lines 34, 37, 55).
- **Line 106:** the `finally` block turns the button back on.

So one post makes two round trips: the `POST`, which runs the `INSERT`, and then a `GET`, which runs
the `SELECT` and redraws the wall.
