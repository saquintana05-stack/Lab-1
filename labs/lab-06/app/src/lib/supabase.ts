"use client";

// The one Supabase client for the browser. It only ever uses the PUBLISHABLE
// key: that key is safe to ship to browsers because Row Level Security limits
// every request to the signed-in user's own rows. The secret key bypasses RLS
// and must never appear in this app.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Throws with a clear message if the env vars are missing or a secret key was used. */
export function getSupabase(): SupabaseClient {
  if (client) return client;

  // Written out in full: Next.js only inlines `process.env.NEXT_PUBLIC_*`
  // into browser code when the name appears literally.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing Supabase settings. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in app/.env.local, then restart `npm run dev`.",
    );
  }
  if (isSecretKey(key)) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key (sb_publishable_…) instead, and rotate the secret key in the Supabase dashboard since it may have been exposed.",
    );
  }

  client = createClient(url, key);
  return client;
}

/** True for new-style secret keys and legacy service_role JWTs. */
export function isSecretKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return json?.role === "service_role";
  } catch {
    return false;
  }
}
