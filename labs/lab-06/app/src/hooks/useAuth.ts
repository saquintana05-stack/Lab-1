"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

export type AuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; session: Session }
  | { status: "config-error"; message: string };

/**
 * Current Supabase session. Also finishes a magic-link sign-in: the client
 * reads the tokens from the URL when the user lands back on the app.
 */
export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    let supabase;
    try {
      supabase = getSupabase();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Deferred so the state update isn't synchronous inside the effect.
      queueMicrotask(() => setState({ status: "config-error", message }));
      return;
    }

    // Fires INITIAL_SESSION right away, then on every sign-in / sign-out.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(session ? { status: "signed-in", session } : { status: "signed-out" });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return state;
}
