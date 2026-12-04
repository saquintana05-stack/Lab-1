"use client";

import { useCallback, useEffect, useState } from "react";
import type { WalletSummary } from "@/lib/pinkwallet";
import { Card, CategoryChip } from "./ui";

type Phase =
  | { kind: "loading" }
  | { kind: "ready"; data: WalletSummary }
  | { kind: "error"; message: string };

/** Longer than the server's 5 s limit, in case the server itself is stuck. */
const CLIENT_TIMEOUT_MS = 10_000;

const GENERIC_ERROR = "We couldn't load your PinkWallet right now. Try again in a moment.";

function isSummary(v: unknown): v is WalletSummary {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return Array.isArray(s.balances) && Array.isArray(s.recentTransactions) && typeof s.fetchedAt === "string";
}

async function loadWallet(getAccessToken: () => Promise<string | null>): Promise<Phase> {
  const token = await getAccessToken();
  if (!token) return { kind: "error", message: "Sign in to see your wallet." };

  let res: Response;
  try {
    res = await fetch("/api/wallet", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      return { kind: "error", message: "The wallet took too long to load. Try again in a moment." };
    }
    return { kind: "error", message: "Couldn't reach the app's server. Check your internet connection." };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // handled below
  }

  if (!res.ok) {
    const message = (body as { error?: { message?: unknown } } | null)?.error?.message;
    return { kind: "error", message: typeof message === "string" ? message : GENERIC_ERROR };
  }
  return isSummary(body) ? { kind: "ready", data: body } : { kind: "error", message: GENERIC_ERROR };
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** PinkWallet balances and latest transactions, from GET /api/wallet. */
export function WalletCard({ getAccessToken }: { getAccessToken: () => Promise<string | null> }) {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });

  const refresh = useCallback(async () => {
    setPhase({ kind: "loading" });
    setPhase(await loadWallet(getAccessToken));
  }, [getAccessToken]);

  useEffect(() => {
    let cancelled = false;
    void loadWallet(getAccessToken).then((next) => {
      if (!cancelled) setPhase(next);
    });
    return () => {
      cancelled = true;
    };
  }, [getAccessToken]);

  return (
    <Card title="PinkWallet">
      {phase.kind === "loading" && (
        <p className="text-sm text-muted" aria-busy="true">
          Loading your wallet…
        </p>
      )}

      {phase.kind === "error" && (
        <div role="alert" className="space-y-2">
          <p className="rounded-lg bg-err-bg px-3 py-2 text-sm text-err">{phase.message}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="text-sm text-accent underline-offset-2 hover:underline"
          >
            Try again
          </button>
        </div>
      )}

      {phase.kind === "ready" && (
        <div className="space-y-4 text-sm">
          {phase.data.balances.length === 0 ? (
            <p className="text-muted">No balances yet.</p>
          ) : (
            <ul className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Balances">
              {phase.data.balances.map((b) => (
                <li key={b.asset}>
                  <span className="block text-xl font-semibold tabular-nums">
                    {b.available} {b.asset}
                  </span>
                  <span className="text-muted">available{b.onHold !== "0" && Number(b.onHold) !== 0 ? ` · ${b.onHold} on hold` : ""}</span>
                </li>
              ))}
            </ul>
          )}

          <div>
            <h3 className="mb-1 font-medium">Recent activity</h3>
            {phase.data.recentTransactions.length === 0 ? (
              <p className="text-muted">No transactions yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {phase.data.recentTransactions.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-1.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-muted">{formatWhen(t.createdAt)}</span>
                      {t.reference && <span>{t.reference}</span>}
                      <CategoryChip>{t.type}</CategoryChip>
                      {t.status !== "completed" && <span className="text-xs text-muted">{t.status}</span>}
                    </span>
                    <span className="whitespace-nowrap tabular-nums">
                      {t.amount} {t.asset}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-xs text-muted">
            Updated {new Date(phase.data.fetchedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} ·{" "}
            <button type="button" onClick={() => void refresh()} className="text-accent underline-offset-2 hover:underline">
              Refresh
            </button>
          </p>
        </div>
      )}
    </Card>
  );
}
