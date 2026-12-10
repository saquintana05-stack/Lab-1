// Measures token usage of the real "Get suggestions" call, using the sample
// expenses and the same prompt and settings as app/api/suggestions/route.ts.
// Usage: node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/measure-suggestions.mts [calls]

import { ApiError, GoogleGenAI } from "@google/genai";

import { DEFAULT_GEMINI_MODEL, readJsonResponse, toGeminiSchema } from "../app/lib/gemini.ts";
import { makeSampleExpenses } from "../app/lib/sample-data.ts";
import { ModelOutputSchema } from "../app/lib/schema.ts";
import { largestInCategory, summarizeByCategory } from "../app/lib/summarize.ts";
import { PROMPT_VERSION, SYSTEM_PROMPT, TOP_CATEGORY_COUNT, buildUserPrompt } from "../app/prompts/expense-suggestions.ts";

const apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey) {
  console.error("GEMINI_API_KEY is not set. Add it to .env.local in the project root.");
  process.exit(1);
}
const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
const calls = Number(process.argv[2] ?? 3);

const expenses = makeSampleExpenses();
const totals = summarizeByCategory(expenses);
const focus = totals.slice(0, TOP_CATEGORY_COUNT).map((t) => ({
  category: t.category,
  total: t.total,
  largest: largestInCategory(expenses, t.category),
}));

console.log(`Model: ${model} · Prompt: ${PROMPT_VERSION} · ${expenses.length} sample expenses, 0 corrections\n`);

const ai = new GoogleGenAI({ apiKey });
const sum = { input: 0, output: 0, thinking: 0, n: 0 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callOnce() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await ai.models.generateContent({
        model,
        contents: buildUserPrompt({ totals, focus, corrections: [] }),
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseJsonSchema: toGeminiSchema(ModelOutputSchema),
          maxOutputTokens: 8192,
        },
      });
    } catch (err) {
      // Retry temporary errors: rate limits (429) and "high demand" (503)
      const status = err instanceof ApiError ? err.status : 0;
      if ((status === 429 || status === 503) && attempt < 5) {
        console.log(`      ${status === 429 ? "rate limited" : "service busy"}, waiting ${15 * attempt}s and retrying…`);
        await sleep(15_000 * attempt);
        continue;
      }
      throw err;
    }
  }
}

for (let i = 1; i <= calls; i++) {
  const response = await callOnce();
  const u = response.usageMetadata;
  const [inp, out, think] = [u?.promptTokenCount ?? 0, u?.candidatesTokenCount ?? 0, u?.thoughtsTokenCount ?? 0];
  const read = readJsonResponse(response);
  const valid = read.ok && ModelOutputSchema.safeParse(read.value).success;
  console.log(`Call ${i}: input ${inp} · output ${out} · thinking ${think} · ${valid ? "valid output" : "INVALID output"}`);
  sum.input += inp;
  sum.output += out;
  sum.thinking += think;
  sum.n++;
}

const avg = (x: number) => Math.round(x / sum.n);
console.log(`\nAverage per call: input ${avg(sum.input)} · output ${avg(sum.output)} · thinking ${avg(sum.thinking)}`);
