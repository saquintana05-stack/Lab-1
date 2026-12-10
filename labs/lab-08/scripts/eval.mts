// Runs specs/ai-eval.csv: asks the model to label each input as "bug" or
// "not a bug", then compares the label with the expected column.
// Usage: npm run eval            (reads .env.local)
//        npm run eval -- --file specs/other.csv

import { readFileSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

import { DEFAULT_GEMINI_MODEL, classifyGeminiError, readJsonResponse, toGeminiSchema } from "../app/lib/gemini.ts";
import { LABELS, PROMPT_VERSION, SYSTEM_PROMPT, buildUserPrompt } from "../app/prompts/bug-triage.ts";

// One request at a time: the Gemini free tier allows only a few requests per minute.
const MAX_ATTEMPTS = 5;

type Row = { line: number; input: string; expected: string; check: string };

// ---- CSV parsing (handles quoted fields and "" escapes) ----
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

function loadRows(path: string): Row[] {
  const [header, ...data] = parseCsv(readFileSync(path, "utf8").replace(/^﻿/, ""));
  const cols = header.map((h) => h.trim().toLowerCase());
  const idx = (name: string) => {
    const i = cols.indexOf(name);
    if (i === -1) throw new Error(`${path} is missing the "${name}" column`);
    return i;
  };
  const [iInput, iExpected, iCheck] = [idx("input"), idx("expected"), idx("check")];
  return data.map((r, n) => ({
    line: n + 2,
    input: (r[iInput] ?? "").trim(),
    expected: (r[iExpected] ?? "").trim(),
    check: (r[iCheck] ?? "").trim().toLowerCase(),
  }));
}

// ---- Checks ----
const checks: Record<string, (actual: string, expected: string) => boolean> = {
  "exact match": (a, e) => a.trim().toLowerCase() === e.trim().toLowerCase(),
};

// ---- Model call ----
const OutputSchema = z.object({
  label: z.enum(LABELS),
  reason: z.string(),
});

const OUTPUT_JSON_SCHEMA = toGeminiSchema(OutputSchema);

class FatalError extends Error {}

// Token totals across all successful calls (thinking tokens are billed as output)
const usage = { calls: 0, input: 0, output: 0, thinking: 0 };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const short = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** Seconds Gemini asks us to wait ("Please retry in 41.8s"), if it says. */
function retryDelaySeconds(detail: string): number | null {
  const m = detail.match(/retry in ([\d.]+)s/i);
  return m ? Math.ceil(Number(m[1])) : null;
}

async function classify(ai: GoogleGenAI, model: string, input: string) {
  let response;
  for (let attempt = 1; ; attempt++) {
    try {
      response = await ai.models.generateContent({
        model,
        contents: buildUserPrompt(input),
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseJsonSchema: OUTPUT_JSON_SCHEMA,
          maxOutputTokens: 2000,
        },
      });
      break;
    } catch (err) {
      const f = classifyGeminiError(err);
      if (f.kind === "auth_failed") throw new FatalError("The API key was rejected. Check GEMINI_API_KEY in .env.local.");
      if (f.kind === "bad_model") throw new FatalError(`Model "${model}" wasn't found. Check GEMINI_MODEL in .env.local.`);
      // A daily quota won't clear by waiting a minute, so stop instead of retrying
      if (f.kind === "rate_limited" && /PerDay/i.test(f.detail)) {
        const secs = f.detail.match(/"retryDelay":"(\d+)s"/)?.[1];
        const hours = secs ? ` Try again in about ${(Number(secs) / 3600).toFixed(1)} hours,` : "";
        throw new FatalError(
          `The daily Gemini quota for "${model}" is used up.${hours} or set GEMINI_MODEL in .env.local to another model (each model has its own quota).`,
        );
      }
      // Free-tier rate limits (429) and "high demand" (503) are temporary: wait and retry
      const temporary = f.kind === "rate_limited" || (f.kind === "api_error" && /^50[034]/.test(f.detail));
      if (temporary && attempt < MAX_ATTEMPTS) {
        const wait = retryDelaySeconds(f.detail) ?? 10 * attempt;
        console.log(`      ${f.kind === "rate_limited" ? "rate limited" : "service busy"}, waiting ${wait}s and retrying (attempt ${attempt + 1}/${MAX_ATTEMPTS})…`);
        await sleep((wait + 1) * 1000);
        continue;
      }
      return { error: `${f.kind}: ${short(f.detail)}` };
    }
  }
  const u = response.usageMetadata;
  usage.calls++;
  usage.input += u?.promptTokenCount ?? 0;
  usage.output += u?.candidatesTokenCount ?? 0;
  usage.thinking += u?.thoughtsTokenCount ?? 0;

  const read = readJsonResponse(response);
  if (!read.ok) return { error: `${read.failure.kind}: ${read.failure.detail}` };
  const parsed = OutputSchema.safeParse(read.value);
  if (!parsed.success) return { error: "output did not match schema" };
  return { label: parsed.data.label, reason: parsed.data.reason };
}

// ---- Main ----
async function main() {
  const fileArg = process.argv.indexOf("--file");
  const path = fileArg !== -1 ? process.argv[fileArg + 1] : "specs/ai-eval.csv";

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not set. Add it to .env.local in the project root.");
    process.exit(1);
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  const rows = loadRows(path);
  for (const r of rows) {
    if (!checks[r.check]) {
      console.error(`Line ${r.line}: unknown check "${r.check}". Supported: ${Object.keys(checks).join(", ")}`);
      process.exit(1);
    }
  }

  console.log(`Running ${rows.length} cases from ${path}`);
  console.log(`Model: ${model} · Prompt: ${PROMPT_VERSION}\n`);

  const ai = new GoogleGenAI({ apiKey });
  let passed = 0;
  let errors = 0;
  for (const [i, row] of rows.entries()) {
    let out;
    try {
      out = await classify(ai, model, row.input);
    } catch (err) {
      if (err instanceof FatalError) {
        console.error(err.message);
        process.exit(1);
      }
      throw err;
    }
    const n = `[${i + 1}/${rows.length}]`;
    if ("error" in out) {
      errors++;
      console.log(`ERROR ${n} ${row.input}\n      ${out.error}`);
    } else if (checks[row.check](out.label, row.expected)) {
      passed++;
      console.log(`PASS  ${n} ${row.input}`);
    } else {
      console.log(`FAIL  ${n} ${row.input}\n      expected "${row.expected}", got "${out.label}" — ${out.reason}`);
    }
  }

  const failed = rows.length - passed - errors;
  const pct = ((passed / rows.length) * 100).toFixed(0);
  console.log(`\n${passed}/${rows.length} passed (${pct}%) · ${failed} wrong · ${errors} errors`);
  if (usage.calls > 0) {
    const avg = (n: number) => Math.round(n / usage.calls);
    console.log(
      `Tokens (${usage.calls} calls): input ${usage.input} · output ${usage.output} · thinking ${usage.thinking}` +
        ` · per call avg: input ${avg(usage.input)}, output ${avg(usage.output)}, thinking ${avg(usage.thinking)}`,
    );
  }
  process.exit(passed === rows.length ? 0 : 1);
}

main();
