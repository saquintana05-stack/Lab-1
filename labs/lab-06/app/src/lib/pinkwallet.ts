// PinkWallet API client, used only by the server route (src/app/api/wallet/route.ts).
// Spec: https://api.pinkwallet.com/openapi.json (version 2026-07-11)
//   GET /balances      -> { object: "list", data: Balance[] }
//   GET /transactions  -> { object: "list", data: Transaction[] }
// The API key is passed in by the caller; this file never reads env vars, so
// importing it by mistake in browser code can't leak the key.

export const PINKWALLET_SANDBOX_BASE = "https://api.pinkwallet.com/sandbox/v1";
export const DEFAULT_TIMEOUT_MS = 5000;
const RECENT_TRANSACTIONS = 5;

/** Only the fields the app shows. */
export interface WalletBalance {
  asset: string;
  available: string; // decimal string, e.g. "250.00"
  onHold: string;
}

export interface WalletTransaction {
  id: string;
  type: "deposit" | "payout" | "conversion" | "payment";
  asset: string;
  amount: string;
  status: string;
  reference: string | null;
  createdAt: string; // ISO-8601 UTC
}

export interface WalletSummary {
  balances: WalletBalance[];
  recentTransactions: WalletTransaction[];
  fetchedAt: string;
}

export type WalletErrorKind = "not_configured" | "unauthorized" | "down" | "timeout" | "bad_response";

export interface WalletError {
  kind: WalletErrorKind;
  /** Shown to the user. */
  message: string;
  /** For server logs only; never sent to the browser. */
  detail: string;
}

export type WalletResult = { ok: true; data: WalletSummary } | { ok: false; error: WalletError };

export const WALLET_MESSAGES: Record<WalletErrorKind, string> = {
  not_configured:
    "The PinkWallet connection isn't set up yet. Add PINKWALLET_API_KEY to app/.env.local and restart the server.",
  unauthorized: "PinkWallet rejected this app's API key. Check PINKWALLET_API_KEY in app/.env.local.",
  down: "PinkWallet isn't responding right now, so your wallet can't be shown. Your expenses and budget still work. Try again in a few minutes.",
  timeout: "PinkWallet took longer than 5 seconds to answer, so we stopped waiting. Try again in a moment.",
  bad_response:
    "PinkWallet sent back data we didn't recognize. Rather than show numbers that might be wrong, we're not showing any. Try again later.",
};

function fail(kind: WalletErrorKind, detail: string): WalletResult {
  return { ok: false, error: { kind, message: WALLET_MESSAGES[kind], detail } };
}

class BadResponse extends Error {}

const DECIMAL = /^-?\d+(\.\d+)?$/;
const TX_TYPES = new Set(["deposit", "payout", "conversion", "payment"]);

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function listData(body: unknown, what: string): unknown[] {
  if (!isObject(body) || !Array.isArray(body.data)) throw new BadResponse(`${what}: expected { data: [...] }`);
  return body.data;
}

function decimal(v: unknown, field: string): string {
  if (typeof v !== "string" || !DECIMAL.test(v)) throw new BadResponse(`${field}: expected a decimal string`);
  return v;
}

function str(v: unknown, field: string): string {
  if (typeof v !== "string" || v === "") throw new BadResponse(`${field}: expected a string`);
  return v;
}

export function parseBalances(body: unknown): WalletBalance[] {
  return listData(body, "balances").map((b, i) => {
    if (!isObject(b)) throw new BadResponse(`balances[${i}]: expected an object`);
    return {
      asset: str(b.asset, `balances[${i}].asset`),
      available: decimal(b.available, `balances[${i}].available`),
      onHold: decimal(b.on_hold ?? "0", `balances[${i}].on_hold`),
    };
  });
}

export function parseTransactions(body: unknown): WalletTransaction[] {
  return listData(body, "transactions").map((t, i) => {
    if (!isObject(t)) throw new BadResponse(`transactions[${i}]: expected an object`);
    const type = str(t.type, `transactions[${i}].type`);
    if (!TX_TYPES.has(type)) throw new BadResponse(`transactions[${i}].type: unknown "${type}"`);
    const createdAt = str(t.created_at, `transactions[${i}].created_at`);
    if (Number.isNaN(Date.parse(createdAt))) throw new BadResponse(`transactions[${i}].created_at: not a date`);
    return {
      id: str(t.id, `transactions[${i}].id`),
      type: type as WalletTransaction["type"],
      asset: str(t.asset, `transactions[${i}].asset`),
      amount: decimal(t.amount, `transactions[${i}].amount`),
      status: str(t.status, `transactions[${i}].status`),
      reference: typeof t.reference === "string" && t.reference !== "" ? t.reference : null,
      createdAt,
    };
  });
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface FetchWalletOptions {
  apiKey: string | undefined;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/** Calls PinkWallet and returns only the fields the app needs, or a classified error. */
export async function fetchWalletSummary({
  apiKey,
  baseUrl = PINKWALLET_SANDBOX_BASE,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = fetch,
}: FetchWalletOptions): Promise<WalletResult> {
  if (!apiKey) return fail("not_configured", "PINKWALLET_API_KEY is not set");

  // One deadline covers both requests and reading their bodies.
  const signal = AbortSignal.timeout(timeoutMs);
  const base = baseUrl.replace(/\/+$/, "");

  const getJson = async (path: string): Promise<unknown> => {
    const res = await fetchImpl(`${base}${path}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    if (!res.ok) throw new HttpError(res.status, `GET ${path} -> HTTP ${res.status}`);
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new BadResponse(`GET ${path}: body is not JSON (${text.slice(0, 80)})`);
    }
  };

  try {
    const [balancesBody, txBody] = await Promise.all([
      getJson("/balances"),
      getJson(`/transactions?limit=${RECENT_TRANSACTIONS}`),
    ]);
    return {
      ok: true,
      data: {
        balances: parseBalances(balancesBody),
        recentTransactions: parseTransactions(txBody).slice(0, RECENT_TRANSACTIONS),
        fetchedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    if (signal.aborted) return fail("timeout", `no full answer within ${timeoutMs} ms`);
    if (err instanceof BadResponse) return fail("bad_response", err.message);
    if (err instanceof HttpError) {
      if (err.status === 401 || err.status === 403) return fail("unauthorized", err.message);
      if (err.status >= 500 || err.status === 429) return fail("down", err.message);
      return fail("bad_response", err.message);
    }
    // fetch() itself failed: DNS, refused connection, TLS/certificate error, offline.
    const cause = err instanceof Error ? `${err.message}${err.cause ? ` (${String(err.cause)})` : ""}` : String(err);
    return fail("down", cause);
  }
}
