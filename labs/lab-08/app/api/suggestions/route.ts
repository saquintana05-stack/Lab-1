// Server-only route: the Gemini API key never reaches the browser.
import { GoogleGenAI } from "@google/genai";

import {
  DEFAULT_GEMINI_MODEL,
  classifyGeminiError,
  readJsonResponse,
  toGeminiSchema,
  type GeminiFailure,
} from "@/app/lib/gemini";
import {
  ModelOutputSchema,
  SuggestionRequestSchema,
  type ErrorCode,
  type ErrorResponse,
  type Suggestion,
  type SuggestionResponse,
} from "@/app/lib/schema";
import { categoryKey, largestInCategory, summarizeByCategory } from "@/app/lib/summarize";
import {
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  TOP_CATEGORY_COUNT,
  buildUserPrompt,
} from "@/app/prompts/expense-suggestions";

const OUTPUT_JSON_SCHEMA = toGeminiSchema(ModelOutputSchema);

function fail(status: number, code: ErrorCode, message: string) {
  return Response.json({ error: { code, message } } satisfies ErrorResponse, { status });
}

/** Turns a Gemini failure into the message the user sees. Details are logged, never returned. */
function failFromGemini(f: GeminiFailure, model: string) {
  console.error(`[suggestions] ${f.kind}:`, f.detail);
  switch (f.kind) {
    case "auth_failed":
      return fail(502, "auth_failed", "The Gemini API key was rejected. Check that GEMINI_API_KEY in .env.local is correct.");
    case "bad_model":
      return fail(502, "bad_model", `The model "${model}" wasn't found. Check GEMINI_MODEL in .env.local.`);
    case "rate_limited":
      if (/PerDay/i.test(f.detail)) {
        return fail(503, "rate_limited", "Today's free Gemini quota for this model is used up. Try again tomorrow, or set GEMINI_MODEL to another model.");
      }
      return fail(503, "rate_limited", "Too many requests right now. Wait a moment and try again.");
    case "api_error":
      return fail(502, "api_error", "Couldn't get suggestions from the AI service. Try again in a moment.");
    case "refused":
      return fail(502, "refused", "The AI couldn't answer this request. Try again, or adjust the expense descriptions.");
    case "bad_output":
      return fail(502, "bad_output", "The AI returned an unexpected response. Try again.");
  }
}

export async function POST(request: Request) {
  // 1. Configuration
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return fail(
      500,
      "missing_key",
      "The AI feature isn't set up yet. Add GEMINI_API_KEY to .env.local in the project root, then restart the dev server.",
    );
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  // 2. Validate the request body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "invalid_request", "The request wasn't valid JSON.");
  }
  const parsedBody = SuggestionRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return fail(400, "invalid_request", "Some expense data is invalid. Check amounts and categories, then try again.");
  }
  const { expenses, corrections } = parsedBody.data;

  // 3. Summarize in code; the model only writes advice
  const totals = summarizeByCategory(expenses);
  const focus = totals.slice(0, TOP_CATEGORY_COUNT).map((t) => ({
    category: t.category,
    total: t.total,
    largest: largestInCategory(expenses, t.category),
  }));

  // 4. Call Gemini with structured (JSON schema) output
  const ai = new GoogleGenAI({ apiKey });
  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: buildUserPrompt({ totals, focus, corrections }),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseJsonSchema: OUTPUT_JSON_SCHEMA,
        maxOutputTokens: 8192,
      },
    });
  } catch (err) {
    return failFromGemini(classifyGeminiError(err), model);
  }

  // 5. Check for safety blocks / truncation, then parse the JSON
  const read = readJsonResponse(response);
  if (!read.ok) return failFromGemini(read.failure, model);

  // 6. Validate the output with Zod before using it
  const checked = ModelOutputSchema.safeParse(read.value);
  if (!checked.success) {
    return failFromGemini({ kind: "bad_output", detail: JSON.stringify(checked.error.issues) }, model);
  }

  // 7. Every suggestion must be for one of the focus categories (catches "advice for the wrong category")
  const focusByKey = new Map(focus.map((f) => [categoryKey(f.category), f]));
  const seen = new Set<string>();
  const suggestions: Suggestion[] = [];
  for (const s of checked.data.suggestions) {
    const key = categoryKey(s.category);
    const match = focusByKey.get(key);
    if (!match) {
      console.error("[suggestions] unknown category in output:", s.category);
      return fail(502, "bad_output", "The AI gave advice for a category that isn't in your expenses. Try again.");
    }
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({ ...s, category: match.category, totalSpent: match.total });
  }
  if (suggestions.length === 0) {
    return fail(502, "bad_output", "The AI didn't return any suggestions. Try again.");
  }

  return Response.json({
    summary: checked.data.summary,
    suggestions,
    promptVersion: PROMPT_VERSION,
    model: response.modelVersion ?? model,
  } satisfies SuggestionResponse);
}
