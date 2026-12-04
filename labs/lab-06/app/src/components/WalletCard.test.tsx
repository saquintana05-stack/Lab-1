import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WALLET_MESSAGES } from "@/lib/pinkwallet";
import { WalletCard } from "./WalletCard";

const token = async () => "access-token";

function mockFetch(...responses: Response[]) {
  const fn = vi.fn();
  for (const r of responses) fn.mockResolvedValueOnce(r);
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WalletCard", () => {
  it("shows balances and recent activity, sending the sign-in token", async () => {
    const fetchMock = mockFetch(
      Response.json({
        balances: [{ asset: "USDC", available: "250.00", onHold: "10.00" }],
        recentTransactions: [
          {
            id: "t1",
            type: "payment",
            asset: "USDC",
            amount: "42.18",
            status: "completed",
            reference: "INV-1042",
            createdAt: "2026-12-01T18:30:00Z",
          },
        ],
        fetchedAt: "2026-12-04T05:00:00Z",
      }),
    );
    render(<WalletCard getAccessToken={token} />);

    expect(await screen.findByText("250.00 USDC")).toBeInTheDocument();
    expect(screen.getByText(/10.00 on hold/)).toBeInTheDocument();
    expect(screen.getByText("INV-1042")).toBeInTheDocument();
    expect(screen.getByText("42.18 USDC")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/wallet");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer access-token");
  });

  it.each([
    ["down", 502],
    ["timeout", 504],
    ["bad_response", 502],
  ] as const)("shows the server's message when PinkWallet is %s, and can retry", async (kind, status) => {
    mockFetch(
      Response.json({ error: { kind, message: WALLET_MESSAGES[kind] } }, { status }),
      Response.json({ balances: [], recentTransactions: [], fetchedAt: "2026-12-04T05:00:00Z" }),
    );
    render(<WalletCard getAccessToken={token} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(WALLET_MESSAGES[kind]);

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No balances yet.")).toBeInTheDocument();
  });

  it("shows a generic message if the app's own server sends something odd", async () => {
    mockFetch(new Response("oops", { status: 200 }));
    render(<WalletCard getAccessToken={token} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load your PinkWallet right now.");
  });

  it("tells the user when the app's server can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    render(<WalletCard getAccessToken={token} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't reach the app's server.");
  });
});
