"use client";

import { useId, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase";
import { FieldError, buttonClass, inputClass } from "./ui";

type Phase = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; email: string } | { kind: "error"; text: string };

/** Email sign-in: Supabase emails a one-time link that signs the student in. */
export function SignIn() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [fieldError, setFieldError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setFieldError("Enter a valid email address.");
      return;
    }
    setFieldError(undefined);
    setPhase({ kind: "sending" });

    const { error } = await getSupabase().auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: window.location.origin },
    });
    setPhase(error ? { kind: "error", text: error.message } : { kind: "sent", email: address });
  }

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-line bg-surface p-6">
      <h2 className="mb-1 text-lg font-semibold">Sign in</h2>
      <p className="mb-4 text-sm text-muted">We&apos;ll email you a link. No password needed.</p>

      {phase.kind === "sent" ? (
        <div role="status" className="rounded-lg bg-ok-bg px-3 py-2 text-sm text-ok">
          Check <strong>{phase.email}</strong> for your sign-in link. Open it in this browser.
          <button
            type="button"
            onClick={() => setPhase({ kind: "idle" })}
            className="mt-2 block text-accent underline-offset-2 hover:underline"
          >
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-3">
          <div>
            <label htmlFor={`${id}-email`} className="mb-1 block text-sm text-muted">
              Email
            </label>
            <input
              id={`${id}-email`}
              type="email"
              autoComplete="email"
              placeholder="you@school.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? `${id}-email-error` : undefined}
              className={inputClass}
            />
            <FieldError id={`${id}-email-error`} message={fieldError} />
          </div>
          <button type="submit" disabled={phase.kind === "sending"} className={`${buttonClass} w-full disabled:opacity-60`}>
            {phase.kind === "sending" ? "Sending…" : "Email me a sign-in link"}
          </button>
          {phase.kind === "error" && (
            <p role="alert" className="rounded-lg bg-err-bg px-3 py-2 text-sm text-err">
              {phase.text}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
