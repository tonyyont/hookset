"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import type { WorkspaceSummary } from "@/lib/types";

interface LoginViewProps {
  workspaces: WorkspaceSummary[];
  currentWorkspaceId?: string | null;
  initialError?: string | null;
}

export function LoginView({
  workspaces,
  currentWorkspaceId = null,
  initialError = null,
}: LoginViewProps) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);

  async function selectWorkspace(slug: string) {
    if (selectedSlug) return;
    setSelectedSlug(slug);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace: slug }),
      });

      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not open that workspace.");
        setSelectedSlug(null);
        return;
      }

      window.location.assign("/");
    } catch {
      setError("Could not reach the server. Please try again.");
      setSelectedSlug(null);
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
                <Layers className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <span className="t-caption-bold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Hookset
              </span>
            </div>

            <h1 className="t-display text-[var(--text-primary)] mb-2">
              Choose your desk
            </h1>
            <p className="t-body text-[var(--text-secondary)] mb-6">
              Select your workspace to open your daily hooks and vault.
            </p>

            {error ? (
              <div
                role="alert"
                className="mb-4 rounded-[10px] border border-[var(--kill)] bg-[var(--kill-soft)] px-4 py-3 t-caption-bold text-[var(--kill)]"
              >
                {error}
              </div>
            ) : null}

            <div className="flex flex-col gap-3">
              {workspaces.map((ws) => {
                const isCurrent = ws.id === currentWorkspaceId;
                const isOpening = selectedSlug === ws.slug;
                const isOtherSubmitting = selectedSlug !== null && !isOpening;
                const subtitle =
                  ws.inbox_count > 0 || ws.vault_count > 0
                    ? `${ws.inbox_count} in deck · ${ws.vault_count} saved`
                    : "Ready to sync";

                return (
                  <button
                    key={ws.id}
                    type="button"
                    disabled={selectedSlug !== null}
                    onClick={() => void selectWorkspace(ws.slug)}
                    className={`w-full flex items-center gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors ${
                      isCurrent || isOpening
                        ? "border-[var(--accent)] bg-[var(--bg-surface)]"
                        : isOtherSubmitting
                          ? "border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--text-secondary)] cursor-not-allowed"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] t-body-bold ${
                        isOtherSubmitting
                          ? "bg-[var(--border-hairline)] text-[var(--text-secondary)]"
                          : "bg-[var(--accent-soft)] text-[var(--accent)]"
                      }`}
                    >
                      {ws.display_name.slice(0, 1).toUpperCase()}
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="t-body-bold text-[var(--text-primary)] truncate">
                          {ws.display_name}
                        </span>
                        {isCurrent ? (
                          <span className="t-caption-bold px-2 py-0 rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)] whitespace-nowrap">
                            Current
                          </span>
                        ) : null}
                      </div>
                      <p className="m-0 t-caption text-[var(--text-secondary)] truncate">
                        {subtitle}
                      </p>
                    </div>

                    {isOpening ? (
                      <span className="t-caption-bold text-[var(--accent)] whitespace-nowrap shrink-0">
                        Opening…
                      </span>
                    ) : (
                      <ArrowRight
                        className="w-4 h-4 shrink-0 text-[var(--text-secondary)]"
                        strokeWidth={2.2}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {currentWorkspaceId ? (
          <div className="mt-4 text-center">
            <Link
              href="/"
              className="t-caption-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] no-underline"
            >
              Back to desk
            </Link>
          </div>
        ) : null}

        <p className="mt-4 text-center t-caption text-[var(--text-secondary)]">
          Remembers your choice for 90 days on this browser.
        </p>
      </div>
    </main>
  );
}
