import { describe, expect, it } from "vitest";
import { fetchWalletSummary, WALLET_MESSAGES } from "./pinkwallet";

const BALANCES = {
  object: "list",
  has_more: false,
  data: [
    { asset: "USDC", available: "250.00", on_hold: "10.00", extra_field: "dropped" },
    { asset: "USDT", available: "0.00", on_hold: "0.00" },
  ],
};

const TRANSACTIONS = {
  object: "list",
  has_more: true,
  data: [
    {
      id: "txn_1",
      object: "transaction",
      type: "payment",
      asset: "USDC",
      amount: "42.18",
      status: "completed",
      reference: "INV-1042",
      created_at: "2026-12-01T18:30:00Z",
      internal_ledger_id: "dropped",
    },
  ],
};

type Handler = (url: string, init?: RequestInit) => Promise<Response>;

function fakeFetch(handler: Handler): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init)) as typeof fetch;
}

const okFetch = fakeFetch(async (url) =>
  Response.json(url.includes("/balances") ? BALANCES : TRANSACTIONS),
);

const call = (fetchImpl: typeof fetch, extra: { timeoutMs?: number } = {}) =>
  fetchWalletSummary({ apiKey: "pk_test_abc", baseUrl: "https://pink.test/v1", fetchImpl, ...extra });

describe("fetchWalletSummary", () => {
  it("returns only the fields the app needs", async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const r = await call(
      fakeFetch(async (url, init) => {
        seen.push({ url, auth: new Headers(init?.headers).get("authorization") });
        return okFetch(url, init);
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.balances).toEqual([
      { asset: "USDC", available: "250.00", onHold: "10.00" },
      { asset: "USDT", available: "0.00", onHold: "0.00" },
    ]);
    expect(r.data.recentTransactions).toEqual([
      {
        id: "txn_1",
        type: "payment",
        asset: "USDC",
        amount: "42.18",
        status: "completed",
        reference: "INV-1042",
        createdAt: "2026-12-01T18:30:00Z",
      },
    ]);
    expect(seen.map((s) => s.url).sort()).toEqual([
      "https://pink.test/v1/balances",
      "https://pink.test/v1/transactions?limit=5",
    ]);
    expect(seen.every((s) => s.auth === "Bearer pk_test_abc")).toBe(true);
  });

  it("not configured: no API key", async () => {
    const r = await fetchWalletSummary({ apiKey: undefined, fetchImpl: okFetch });
    expect(r).toMatchObject({ ok: false, error: { kind: "not_configured" } });
  });

  describe("failure 1: the API is down", () => {
    it("network error (DNS, refused connection, bad TLS certificate)", async () => {
      const r = await call(
        fakeFetch(async () => {
          throw new TypeError("fetch failed", { cause: new Error("SELF_SIGNED_CERT_IN_CHAIN") });
        }),
      );
      expect(r).toEqual({
        ok: false,
        error: { kind: "down", message: WALLET_MESSAGES.down, detail: expect.stringContaining("SELF_SIGNED_CERT_IN_CHAIN") },
      });
    });

    it("server error (HTTP 503)", async () => {
      const r = await call(fakeFetch(async () => new Response("Service Unavailable", { status: 503 })));
      expect(r).toMatchObject({ ok: false, error: { kind: "down", detail: expect.stringContaining("503") } });
    });
  });

  describe("failure 2: the API is slow", () => {
    it("gives up after the timeout", async () => {
      const hang = fakeFetch(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          }),
      );
      const started = Date.now();
      const r = await call(hang, { timeoutMs: 50 });
      expect(r).toMatchObject({ ok: false, error: { kind: "timeout", message: WALLET_MESSAGES.timeout } });
      expect(Date.now() - started).toBeLessThan(1000);
    });

    it("uses a 5 second limit by default", () => {
      expect(WALLET_MESSAGES.timeout).toContain("5 seconds");
    });
  });

  describe("failure 3: the API returns something unexpected", () => {
    it("body isn't JSON", async () => {
      const r = await call(fakeFetch(async () => new Response("<html>Maintenance</html>", { status: 200 })));
      expect(r).toMatchObject({ ok: false, error: { kind: "bad_response", detail: expect.stringContaining("not JSON") } });
    });

    it("JSON with the wrong shape", async () => {
      const r = await call(fakeFetch(async () => Response.json({ balances: "lots" })));
      expect(r).toMatchObject({ ok: false, error: { kind: "bad_response" } });
    });

    it("amount isn't a decimal string", async () => {
      const r = await call(
        fakeFetch(async (url) =>
          Response.json(url.includes("/balances") ? { data: [{ asset: "USDC", available: 250 }] } : TRANSACTIONS),
        ),
      );
      expect(r).toMatchObject({
        ok: false,
        error: { kind: "bad_response", detail: "balances[0].available: expected a decimal string" },
      });
    });

    it("unknown transaction type", async () => {
      const weird = { data: [{ ...TRANSACTIONS.data[0], type: "refund" }] };
      const r = await call(fakeFetch(async (url) => Response.json(url.includes("/balances") ? BALANCES : weird)));
      expect(r).toMatchObject({ ok: false, error: { kind: "bad_response" } });
    });
  });

  it("rejected key (HTTP 401) is reported separately", async () => {
    const r = await call(fakeFetch(async () => Response.json({ error: { code: "invalid_key" } }, { status: 401 })));
    expect(r).toMatchObject({ ok: false, error: { kind: "unauthorized" } });
  });
});
