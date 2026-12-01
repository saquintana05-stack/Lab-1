// ─── APPLICATION LAYER ───────────────────────────────────────────────────────
// Express sits between the browser and the database. It:
//   1. serves the presentation layer (the files in public/),
//   2. exposes a small JSON API at /api/messages,
//   3. enforces the rules: it trims and validates every message before it
//      reaches the data layer, since anything the browser sends can be faked.
// It never touches SQL; it only calls the functions exported by db.js.

import express from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { listMessages, addMessage, deleteMessage, TAGS } from "./db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);

const app = express();
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(here, "public")));

/** Returns { value } or { error } — the same rules the database CHECKs enforce. */
function validateMessage(input) {
  const author = typeof input?.author === "string" ? input.author.trim() : "";
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  const tag = input?.tag;

  if (!author) return { error: "Enter your name." };
  if (author.length > 40) return { error: "Name must be 40 characters or fewer." };
  if (!body) return { error: "Write a message." };
  if (body.length > 280) return { error: "Message must be 280 characters or fewer." };
  if (!TAGS.includes(tag)) return { error: `Tag must be one of: ${TAGS.join(", ")}.` };

  return { value: { author, body, tag } };
}

// GET /api/messages → 200 [ { id, author, body, tag, createdAt }, ... ]
app.get("/api/messages", (req, res) => {
  res.json(listMessages());
});

// POST /api/messages  { author, body, tag } → 201 { ...savedMessage } | 400 { error }
app.post("/api/messages", (req, res) => {
  const { value, error } = validateMessage(req.body);
  if (error) return res.status(400).json({ error });
  res.status(201).json(addMessage(value));
});

// DELETE /api/messages/:id → 204 | 404 { error }
app.delete("/api/messages/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Bad id." });
  if (!deleteMessage(id)) return res.status(404).json({ error: "Message not found." });
  res.status(204).end();
});

// Anything unexpected (bad JSON, database error) becomes a clean JSON error.
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON." });
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(PORT, () => {
  console.log(`Message wall running at http://localhost:${PORT}`);
});
