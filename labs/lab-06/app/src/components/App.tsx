"use client";

import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { getSupabase } from "@/lib/supabase";
import { createSupabaseStore } from "@/lib/supabaseStore";
import { createTracker } from "@/lib/tracker";
import { ExpenseDashboard } from "./ExpenseDashboard";
import { SignIn } from "./SignIn";
import { WalletCard } from "./WalletCard";

/** Shows sign-in until there's a session, then the dashboard for that user. */
export function App() {
  const auth = useAuth();

  if (auth.status === "signed-in") {
    return <SignedInApp userId={auth.session.user.id} email={auth.session.user.email ?? ""} />;
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pt-6 pb-12">
      <h1 className="mb-5 text-2xl font-bold">Student Expense Tracker</h1>
      {auth.status === "loading" && (
        <p className="text-muted" aria-busy="true">
          Checking sign-in…
        </p>
      )}
      {auth.status === "signed-out" && <SignIn />}
      {auth.status === "config-error" && (
        <p role="alert" className="rounded-lg bg-err-bg px-3 py-2 text-sm text-err">
          {auth.message}
        </p>
      )}
    </main>
  );
}

function SignedInApp({ userId, email }: { userId: string; email: string }) {
  // A fresh tracker per user, so signing in as someone else never shows old data.
  const tracker = useMemo(() => createTracker(createSupabaseStore(getSupabase(), userId)), [userId]);

  const account = (
    <div className="flex items-center gap-3 text-sm text-muted">
      <span className="hidden sm:inline">{email}</span>
      <button
        type="button"
        onClick={() => void getSupabase().auth.signOut()}
        className="text-accent underline-offset-2 hover:underline"
      >
        Sign out
      </button>
    </div>
  );

  return <ExpenseDashboard tracker={tracker} account={account} wallet={<WalletCard getAccessToken={getAccessToken} />} />;
}

/** The current Supabase access token, refreshed if needed. Sent to /api/wallet. */
async function getAccessToken(): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession();
  return data.session?.access_token ?? null;
}
