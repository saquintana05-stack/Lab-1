// ─── PRESENTATION LAYER (browser script) ─────────────────────────────────────
// Talks to the application layer only through HTTP (fetch). It never sees the
// database. Messages are inserted with textContent, never innerHTML, so a post
// containing <script> shows up as text instead of running.

const form = document.getElementById("message-form");
const authorInput = document.getElementById("author");
const bodyInput = document.getElementById("body");
const tagInput = document.getElementById("tag");
const submitBtn = document.getElementById("submit");
const statusEl = document.getElementById("status");
const countEl = document.getElementById("count");
const wallEl = document.getElementById("wall");
const emptyEl = document.getElementById("empty");
const totalEl = document.getElementById("total");

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function showStatus(text, kind) {
  statusEl.textContent = text;
  statusEl.className = `status ${kind}`;
  statusEl.hidden = false;
}

function renderMessage(msg) {
  const li = document.createElement("li");
  li.className = "message card";

  const top = document.createElement("div");
  top.className = "message-top";

  const tag = document.createElement("span");
  tag.className = `tag tag-${msg.tag.toLowerCase()}`;
  tag.textContent = msg.tag;

  const author = document.createElement("strong");
  author.textContent = msg.author;

  const time = document.createElement("time");
  time.className = "muted small";
  time.dateTime = msg.createdAt;
  time.textContent = timeFormat.format(new Date(msg.createdAt));

  const del = document.createElement("button");
  del.type = "button";
  del.className = "delete";
  del.textContent = "Delete";
  del.setAttribute("aria-label", `Delete message from ${msg.author}`);
  del.addEventListener("click", () => removeMessage(msg.id));

  top.append(tag, author, time, del);

  const body = document.createElement("p");
  body.className = "message-body";
  body.textContent = msg.body;

  li.append(top, body);
  return li;
}

function renderWall(messages) {
  wallEl.replaceChildren(...messages.map(renderMessage));
  emptyEl.hidden = messages.length > 0;
  totalEl.textContent = messages.length === 1 ? "1 message" : `${messages.length} messages`;
}

async function loadMessages() {
  try {
    const res = await fetch("/api/messages");
    if (!res.ok) throw new Error();
    renderWall(await res.json());
  } catch {
    showStatus("Couldn't load messages. Is the server running?", "err");
  }
}

async function removeMessage(id) {
  if (!confirm("Delete this message?")) return;
  const res = await fetch(`/api/messages/${id}`, { method: "DELETE" });
  if (res.ok || res.status === 404) loadMessages();
  else showStatus("Couldn't delete that message.", "err");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submitBtn.disabled = true;
  try {
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ author: authorInput.value, body: bodyInput.value, tag: tagInput.value }),
    });
    const data = await res.json();
    if (!res.ok) {
      // The server's validation message, e.g. "Write a message."
      showStatus(data.error, "err");
      return;
    }
    bodyInput.value = "";
    countEl.textContent = "0 / 280";
    showStatus("Posted to the wall.", "ok");
    loadMessages();
  } catch {
    showStatus("Couldn't reach the server.", "err");
  } finally {
    submitBtn.disabled = false;
  }
});

bodyInput.addEventListener("input", () => {
  countEl.textContent = `${bodyInput.value.length} / 280`;
});

loadMessages();
