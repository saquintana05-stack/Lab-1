// ─── DATA LAYER ──────────────────────────────────────────────────────────────
// The only file that knows about SQL or where the data lives. It opens the
// SQLite database file, creates the table on first run, and exposes plain
// JavaScript functions. The application layer (server.js) calls these and
// never writes SQL itself, so swapping SQLite for another database later only
// means rewriting this file.

import { DatabaseSync } from "node:sqlite"; // SQLite ships inside Node 22.13+
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = process.env.DB_FILE ?? path.join(here, "messages.db");

export const TAGS = ["Tip", "Question", "Win"];

const db = new DatabaseSync(DB_FILE);

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    author     TEXT    NOT NULL CHECK (length(author) BETWEEN 1 AND 40),
    body       TEXT    NOT NULL CHECK (length(body)   BETWEEN 1 AND 280),
    tag        TEXT    NOT NULL CHECK (tag IN ('Tip', 'Question', 'Win')),
    created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )
`);

// Prepared statements: values are passed separately from the SQL text, so a
// message like "'); DROP TABLE messages; --" is stored as text, never run.
const listStmt = db.prepare(`
  SELECT id, author, body, tag, created_at AS createdAt
  FROM messages
  ORDER BY id DESC
  LIMIT ?
`);
const insertStmt = db.prepare(`
  INSERT INTO messages (author, body, tag) VALUES (?, ?, ?)
  RETURNING id, author, body, tag, created_at AS createdAt
`);
const deleteStmt = db.prepare(`DELETE FROM messages WHERE id = ?`);

/** Newest messages first. */
export function listMessages(limit = 100) {
  return listStmt.all(limit);
}

/** Saves a message and returns the stored row, including its id and timestamp. */
export function addMessage({ author, body, tag }) {
  return insertStmt.get(author, body, tag);
}

/** Returns true if a row was deleted. */
export function deleteMessage(id) {
  return deleteStmt.run(id).changes > 0;
}
