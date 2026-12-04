// GET /api/wallet: the signed-in student's PinkWallet balances and recent
// transactions, trimmed to the fields the app shows.
//
// Runs only on the server. PINKWALLET_API_KEY has no NEXT_PUBLIC_ prefix, so
// Next.js never sends it to the browser.
import { createClient } from "@supabase/supabase-js";
import { fetchWalletSummary, PINKWALLET_SANDBOX_BASE, type WalletErrorKind } from "@/lib/pinkwallet";

const STATUS: Record<WalletErrorKind, number> = {
  not_configured: 500,
  unauthorized: 502, // PinkWallet rejected *our* key; not the user's fault
  down: 502,
  timeout: 504,
  bad_response: 502,
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Only signed-in users may use the app's PinkWallet key. */
async function signedInUserId(request: Request): Promise<string | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!token || !url || !key) return null;

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

export async function GET(request: Request) {
  let userId: string | null;
  try {
    userId = await signedInUserId(request);
  } catch {
    userId = null;
  }
  if (!userId) {
    return json({ error: { kind: "signed_out", message: "Sign in to see your wallet." } }, 401);
  }

  const result = await fetchWalletSummary({
    apiKey: process.env.PINKWALLET_API_KEY,
    baseUrl: process.env.PINKWALLET_API_BASE || PINKWALLET_SANDBOX_BASE,
  });

  if (!result.ok) {
    // Details go to the server log only (never the API key).
    console.error(`[api/wallet] ${result.error.kind}: ${result.error.detail}`);
    return json({ error: { kind: result.error.kind, message: result.error.message } }, STATUS[result.error.kind]);
  }
  return json(result.data);
}
