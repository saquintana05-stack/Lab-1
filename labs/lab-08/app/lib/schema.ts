import { z } from "zod";

// ---- Data the app stores and sends to the server ----

export const ExpenseSchema = z.object({
  id: z.string().min(1).max(100),
  amount: z.number().positive().max(1_000_000),
  category: z.string().trim().min(1).max(50),
  description: z.string().trim().max(200),
  date: z.string().max(30),
});
export type Expense = z.infer<typeof ExpenseSchema>;

export const CorrectionSchema = z.object({
  id: z.string().min(1).max(100),
  category: z.string().trim().min(1).max(50),
  // The suggestion the user is correcting (kept short so the prompt stays small)
  suggestion: z.string().max(2000),
  correction: z.string().trim().min(1).max(1000),
  createdAt: z.string().max(40),
});
export type Correction = z.infer<typeof CorrectionSchema>;

// Body of POST /api/suggestions
export const SuggestionRequestSchema = z.object({
  expenses: z.array(ExpenseSchema).min(1).max(2000),
  corrections: z.array(CorrectionSchema).max(100).default([]),
});
export type SuggestionRequest = z.infer<typeof SuggestionRequestSchema>;

// ---- What the model must return (sent to the API as a JSON schema) ----

export const ModelSuggestionSchema = z.object({
  category: z
    .string()
    .describe("Exactly one of the category names given in the input"),
  reason: z
    .string()
    .describe("One or two sentences on why this category is worth cutting"),
  tips: z
    .array(z.string())
    .describe("2 to 4 specific, practical ways to spend less in this category"),
  estimatedMonthlySavings: z
    .number()
    .nullable()
    .describe("Rough dollars saved per month if the tips are followed, or null if unknown"),
});

export const ModelOutputSchema = z.object({
  summary: z.string().describe("One or two sentences summarizing the spending pattern"),
  suggestions: z.array(ModelSuggestionSchema),
});
export type ModelOutput = z.infer<typeof ModelOutputSchema>;

// ---- What the route returns to the browser ----

export type Suggestion = z.infer<typeof ModelSuggestionSchema> & {
  totalSpent: number;
};

export type SuggestionResponse = {
  summary: string;
  suggestions: Suggestion[];
  promptVersion: string;
  model: string;
};

export type ErrorCode =
  | "missing_key"
  | "invalid_request"
  | "auth_failed"
  | "bad_model"
  | "rate_limited"
  | "api_error"
  | "refused"
  | "bad_output";

export type ErrorResponse = { error: { code: ErrorCode; message: string } };
