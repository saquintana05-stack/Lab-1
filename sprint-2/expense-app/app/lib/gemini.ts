// Shared Gemini helpers for server code. Keep this file free of "@/" imports
// so scripts/eval.mts can load it directly with Node.
import { ApiError, FinishReason, type GenerateContentResponse } from "@google/genai";
import { z } from "zod";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

/** Converts a Zod schema to the JSON Schema subset Gemini accepts for structured output. */
export function toGeminiSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema; // not in Gemini's supported keyword list
  return json;
}

export type GeminiFailure =
  | { kind: "auth_failed" | "bad_model" | "rate_limited" | "api_error"; detail: string }
  | { kind: "refused"; detail: string }
  | { kind: "bad_output"; detail: string };

/** Classifies an error thrown by ai.models.generateContent(). */
export function classifyGeminiError(err: unknown): GeminiFailure {
  if (err instanceof ApiError) {
    const msg = err.message ?? "";
    if (err.status === 401 || err.status === 403 || /API[_ ]?key/i.test(msg)) {
      return { kind: "auth_failed", detail: `${err.status}: ${msg}` };
    }
    if (err.status === 404) return { kind: "bad_model", detail: msg };
    if (err.status === 429) return { kind: "rate_limited", detail: msg };
    return { kind: "api_error", detail: `${err.status}: ${msg}` };
  }
  // Network failures (fetch failed, DNS, timeouts) land here
  return { kind: "api_error", detail: err instanceof Error ? err.message : String(err) };
}

const BLOCKED_FINISH_REASONS = new Set<string>([
  FinishReason.SAFETY,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.RECITATION,
]);

/**
 * Pulls the JSON text out of a structured-output response, or explains why it can't.
 * The caller still validates the parsed value with Zod.
 */
export function readJsonResponse(
  response: GenerateContentResponse,
): { ok: true; value: unknown } | { ok: false; failure: GeminiFailure } {
  const blockReason = response.promptFeedback?.blockReason;
  if (blockReason) return { ok: false, failure: { kind: "refused", detail: `prompt blocked: ${blockReason}` } };

  const finish = response.candidates?.[0]?.finishReason;
  if (finish && BLOCKED_FINISH_REASONS.has(finish)) {
    return { ok: false, failure: { kind: "refused", detail: `finishReason ${finish}` } };
  }
  if (finish === FinishReason.MAX_TOKENS) {
    return { ok: false, failure: { kind: "bad_output", detail: "output cut off at max tokens" } };
  }

  const text = response.text;
  if (!text) return { ok: false, failure: { kind: "bad_output", detail: "empty response" } };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, failure: { kind: "bad_output", detail: "response was not valid JSON" } };
  }
}
