"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, KeyRound } from "lucide-react";

interface LoginViewProps {
  initialError?: string | null;
}

export function LoginView({ initialError = null }: LoginViewProps) {
  const [workspace, setWorkspace] = useState("");
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = workspace.trim().length > 0 && passcode.trim().length > 0 && !submitting;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace: workspace.trim(),
          passcode: passcode.trim(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Invalid workspace or passcode.");
        setSubmitting(false);
        return;
      }

      window.location.assign("/");
    } catch {
      setError("Could not reach the server. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-[400px]">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[16px] overflow-hidden proof-shadow">
          <div className="h-[3px] w-full bg-[var(--accent)]" aria-hidden="true" />

          <div className="p-6 md:p-8">
            <div className="flex items-center gap-2 mb-6">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]"
                aria-hidden="true"
              >
                <KeyRound className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <span className="t-caption-bold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Hookset
              </span>
            </div>

            <h1 className="t-display text-[var(--text-primary)] mb-2">
              Open your desk
            </h1>
            <p className="t-body text-[var(--text-secondary)] mb-6">
              Sign in with your workspace name and passcode, or use your private link.
            </p>

            {error ? (
              <div
                role="alert"
                className="mb-4 rounded-[10px] border border-[var(--kill)] bg-[var(--kill-soft)] px-4 py-3 t-caption-bold text-[var(--kill)]"
              >
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="hookset-workspace"
                  className="t-caption-bold text-[var(--text-primary)]"
                >
                  Workspace
                </label>
                <input
                  id="hookset-workspace"
                  name="workspace"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="tony or jack"
                  value={workspace}
                  onChange={(e) => setWorkspace(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 t-body text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="hookset-passcode"
                  className="t-caption-bold text-[var(--text-primary)]"
                >
                  Passcode
                </label>
                <input
                  id="hookset-passcode"
                  name="passcode"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter passcode"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 t-body text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className={
                  canSubmit
                    ? "mt-2 w-full inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 py-3 t-body-bold text-white cursor-pointer"
                    : "mt-2 w-full inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--bg-well)] px-4 py-3 t-body-bold text-[var(--text-tertiary)] cursor-not-allowed"
                }
              >
                <span>{submitting ? "Signing in..." : "Sign in"}</span>
                {!submitting ? <ArrowRight className="h-4 w-4" strokeWidth={2.2} /> : null}
              </button>
            </form>
          </div>
        </div>

        <p className="mt-4 text-center t-caption text-[var(--text-tertiary)]">
          Session stays signed in for 90 days on this browser.
        </p>
      </div>
    </main>
  );
}
