"use client";

import { useState } from "react";
import { LogOut, UserPlus, Volume2, VolumeX, X } from "lucide-react";
import type { Cohort, TasteProfile, WorkspaceInfo } from "@/lib/types";

interface TasteViewProps {
  workspace: WorkspaceInfo;
  initialProfile: TasteProfile;
}

export function TasteView({ workspace, initialProfile }: TasteViewProps) {
  const [profile, setProfile] = useState<TasteProfile>(initialProfile);
  const [cohort, setCohort] = useState<"all" | "builder" | "broad">("all");
  const [trackInput, setTrackInput] = useState("");
  const [trackCohort, setTrackCohort] = useState<Cohort>("builder");
  const [trackPlatform, setTrackPlatform] = useState<"tiktok" | "instagram">("tiktok");
  const [trackError, setTrackError] = useState("");
  const [muteInput, setMuteInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function refreshCohort(nextCohort: "all" | "builder" | "broad") {
    setCohort(nextCohort);
    setLoading(true);
    try {
      const res = await fetch(`/api/taste-profile?cohort=${nextCohort}`);
      if (res.ok) {
        const data = (await res.json()) as TasteProfile;
        setProfile(data);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleMuteSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = muteInput.replace(/^@/, "").trim().toLowerCase();
    if (!clean) return;
    const res = await fetch("/api/muted-creators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: clean, cohort, reason: "Muted in Taste settings" }),
    });
    if (res.ok) {
      setMuteInput("");
      await refreshCohort(cohort);
    }
  }

  async function handleUnmute(handle: string) {
    const res = await fetch(`/api/muted-creators/${encodeURIComponent(handle)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshCohort(cohort);
    }
  }

  async function handleTrackSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = trackInput.trim();
    if (!raw) return;
    setTrackError("");
    const res = await fetch("/api/tracked-creators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: raw, cohort: trackCohort, platform: trackPlatform }),
    });
    if (!res.ok) {
      setTrackError("Enter a valid @handle, TikTok URL, or Instagram URL.");
      return;
    }
    setTrackInput("");
    await refreshCohort(cohort);
  }

  async function handleUntrack(handle: string, c: Cohort) {
    const res = await fetch(`/api/tracked-creators/${encodeURIComponent(handle)}?cohort=${c}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshCohort(cohort);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/login");
    }
  }

  const s = profile.summary;
  const keptTotal = s.saved + s.queued + s.filmed;

  return (
    <main className="max-w-[720px] mx-auto px-4 pt-6 pb-12 md:pb-16 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-display text-[var(--text-primary)] m-0">Taste Profile</h1>
          <p className="t-body text-[var(--text-secondary)] m-0 mt-1">
            Live calibration signals read by builder-viral-studio before each morning run.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[var(--bg-well)] p-1 rounded-[var(--radius-control)] max-w-full">
          {(
            [
              { id: "all", label: "All" },
              { id: "builder", label: "Build in Public" },
              { id: "broad", label: "Broad" },
            ] as const
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => void refreshCohort(c.id)}
              className={`px-3 py-2 rounded-[8px] t-caption-bold cursor-pointer whitespace-nowrap ${
                cohort === c.id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-3 sm:p-4 min-w-0">
          <div className="t-caption-bold text-[var(--text-tertiary)] truncate">Triaged</div>
          <div className="t-display text-[var(--text-primary)] mt-1">{s.decided_total}</div>
          <div className="t-caption text-[var(--text-secondary)] mt-1 truncate">{s.inbox} waiting</div>
        </div>

        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-3 sm:p-4 min-w-0">
          <div className="t-caption-bold text-[var(--text-tertiary)] truncate">Keep Rate</div>
          <div className="t-display text-[var(--keep)] mt-1">{s.keep_rate}%</div>
          <div className="t-caption text-[var(--text-secondary)] mt-1 truncate">{s.killed} buried</div>
        </div>

        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-3 sm:p-4 min-w-0">
          <div className="t-caption-bold text-[var(--text-tertiary)] truncate">Vault</div>
          <div className="t-display text-[var(--accent)] mt-1">{keptTotal}</div>
          <div className="t-caption text-[var(--text-secondary)] mt-1 truncate">{s.queued} queued</div>
        </div>
      </div>

      {/* Category Affinity */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-4 sm:p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="t-title text-[var(--text-primary)] m-0">Hook Mechanics</h2>
          {loading ? <span className="t-caption text-[var(--text-tertiary)]">Updating…</span> : null}
        </div>

        {profile.categories.length === 0 ? (
          <p className="t-body text-[var(--text-secondary)] m-0">
            Swipe through a few cards in the Deck to build category affinity bars.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {profile.categories.map((cat) => (
              <div key={cat.category} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="t-caption-bold text-[var(--text-primary)] min-w-0 truncate">
                    {cat.category}
                  </span>
                  <span className="t-caption text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                    {cat.kept}/{cat.total} kept ({cat.keep_rate}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-[4px] bg-[var(--bg-well)] overflow-hidden">
                  <div
                    className="h-full rounded-[4px] bg-[var(--keep)]"
                    style={{ width: `${Math.max(3, cat.keep_rate)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Style & Cadence */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-4 sm:p-6 flex flex-col gap-4">
        <h2 className="t-title text-[var(--text-primary)] m-0">Style & Pacing</h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {profile.styles.length === 0 ? (
            <p className="t-body text-[var(--text-secondary)] m-0 col-span-full">
              No style signal yet.
            </p>
          ) : (
            profile.styles.map((st) => (
              <div key={st.style} className="bg-[var(--bg-well)] rounded-[var(--radius-control)] p-3">
                <div className="t-caption-bold text-[var(--text-primary)]">Style {st.style}</div>
                <div className="t-title text-[var(--text-primary)] mt-1">{st.keep_rate}%</div>
                <div className="t-caption text-[var(--text-secondary)]">
                  {st.kept}/{st.total} kept
                </div>
              </div>
            ))
          )}
        </div>

        <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap gap-4 sm:gap-6 t-caption text-[var(--text-secondary)]">
          <span>
            Kept median cadence:{" "}
            <strong className="text-[var(--text-primary)]">
              {s.kept_median_wpm !== null ? `${s.kept_median_wpm} WPM` : "—"}
            </strong>
          </span>
          <span>
            Killed median cadence:{" "}
            <strong className="text-[var(--text-primary)]">
              {s.killed_median_wpm !== null ? `${s.killed_median_wpm} WPM` : "—"}
            </strong>
          </span>
          <span>
            Last deck synced:{" "}
            <strong className="text-[var(--text-primary)]">{s.last_synced_date || "Never"}</strong>
          </span>
        </div>
      </section>

      {/* Track a Creator */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-4 sm:p-6 flex flex-col gap-4">
        <div>
          <h2 className="t-title text-[var(--text-primary)] m-0">Track a Creator</h2>
          <p className="t-body text-[var(--text-secondary)] m-0 mt-1">
            Paste any TikTok or Instagram @handle or profile URL. Your Mac backfills them before the next morning run.
          </p>
        </div>

        <form onSubmit={handleTrackSubmit} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={trackInput}
            onChange={(e) => {
              const v = e.target.value;
              setTrackInput(v);
              if (/instagram\.com/i.test(v)) setTrackPlatform("instagram");
              else if (/tiktok\.com/i.test(v)) setTrackPlatform("tiktok");
            }}
            placeholder="@handle, tiktok.com/@..., or instagram.com/..."
            className="flex-1 min-w-[180px] h-10 px-3 rounded-[var(--radius-control)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-body text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          />
          <select
            aria-label="Creator platform"
            value={trackPlatform}
            onChange={(e) => setTrackPlatform(e.target.value === "instagram" ? "instagram" : "tiktok")}
            className="h-10 px-3 rounded-[var(--radius-control)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-caption-bold text-[var(--text-primary)]"
          >
            <option value="tiktok">TikTok</option>
            <option value="instagram">Instagram</option>
          </select>
          <select
            aria-label="Target cohort"
            value={trackCohort}
            onChange={(e) => setTrackCohort(e.target.value === "broad" ? "broad" : "builder")}
            className="h-10 px-3 rounded-[var(--radius-control)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-caption-bold text-[var(--text-primary)]"
          >
            <option value="builder">Build in Public</option>
            <option value="broad">Broad</option>
          </select>
          <button
            type="submit"
            disabled={!trackInput.trim()}
            className="h-10 px-4 rounded-[var(--radius-control)] bg-[var(--text-primary)] text-[var(--bg-surface)] t-caption-bold inline-flex items-center gap-2 disabled:bg-[var(--bg-well)] disabled:text-[var(--text-tertiary)] disabled:border disabled:border-[var(--border-hairline)] cursor-pointer disabled:cursor-not-allowed"
          >
            <UserPlus className="w-4 h-4" />
            <span>Track</span>
          </button>
        </form>

        {trackError ? (
          <div
            role="alert"
            className="t-caption-bold text-[var(--kill)] bg-[var(--kill-soft)] px-3 py-2 rounded-[var(--radius-control)]"
          >
            {trackError}
          </div>
        ) : null}

        {profile.tracked_creators.length === 0 ? (
          <p className="t-caption text-[var(--text-tertiary)] m-0">No manually tracked creators yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.tracked_creators.map((t) => (
              <div
                key={`${t.cohort}:${t.handle}`}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-[var(--radius-control)] bg-[var(--bg-well)] text-[var(--text-primary)] t-caption-bold max-w-full"
              >
                <span className="truncate">@{t.handle}</span>
                <span className="t-caption text-[var(--text-secondary)] shrink-0">
                  {t.platform === "instagram" ? "IG" : "TT"} · {t.cohort === "builder" ? "BIP" : "Broad"}
                </span>
                <span
                  className={`t-caption-bold shrink-0 ${
                    t.status === "synced"
                      ? "text-[var(--keep)]"
                      : t.status === "failed"
                        ? "text-[var(--kill)]"
                        : "text-[var(--accent)]"
                  }`}
                >
                  {t.status === "synced" ? "Synced" : t.status === "failed" ? "Failed" : "Pending"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleUntrack(t.handle, t.cohort)}
                  aria-label={`Remove @${t.handle}`}
                  className="text-[var(--text-secondary)] hover:text-[var(--kill)] inline-flex items-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Muted Creators */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-4 sm:p-6 flex flex-col gap-4">
        <div>
          <h2 className="t-title text-[var(--text-primary)] m-0">Muted Creators</h2>
          <p className="t-body text-[var(--text-secondary)] m-0 mt-1">
            Muted handles are auto-buried on ingest and excluded from tomorrow&apos;s breakout scan.
          </p>
        </div>

        <form onSubmit={handleMuteSubmit} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={muteInput}
            onChange={(e) => setMuteInput(e.target.value)}
            placeholder="@handle to mute"
            className="flex-1 min-w-[160px] h-10 px-3 rounded-[var(--radius-control)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-body text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={!muteInput.trim()}
            className="h-10 px-4 rounded-[var(--radius-control)] bg-[var(--text-primary)] text-[var(--bg-surface)] t-caption-bold inline-flex items-center gap-2 disabled:bg-[var(--bg-well)] disabled:text-[var(--text-tertiary)] disabled:border disabled:border-[var(--border-hairline)] cursor-pointer disabled:cursor-not-allowed"
          >
            <VolumeX className="w-4 h-4" />
            <span>Mute</span>
          </button>
        </form>

        {profile.muted_creators.length === 0 ? (
          <p className="t-caption text-[var(--text-tertiary)] m-0">No muted creators yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.muted_creators.map((m) => (
              <div
                key={m.handle}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-[var(--radius-control)] bg-[var(--bg-well)] text-[var(--text-primary)] t-caption-bold"
              >
                <span>@{m.handle}</span>
                <button
                  type="button"
                  onClick={() => void handleUnmute(m.handle)}
                  aria-label={`Unmute @${m.handle}`}
                  className="text-[var(--text-secondary)] hover:text-[var(--keep)] inline-flex items-center cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Workspace & Sign Out */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <h2 className="t-title text-[var(--text-primary)] m-0">Workspace &amp; Sign Out</h2>
          <p className="t-body text-[var(--text-secondary)] m-0">
            Signed in as{" "}
            <strong className="text-[var(--text-primary)]">{workspace.display_name}</strong>{" "}
            <span className="t-caption text-[var(--text-tertiary)]">(@{workspace.slug})</span>
          </p>
        </div>

        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          className="h-10 px-4 rounded-[var(--radius-control)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] t-caption-bold inline-flex items-center gap-2 hover:bg-[var(--kill-soft)] hover:text-[var(--kill)] hover:border-[var(--kill)] disabled:bg-[var(--bg-well)] disabled:text-[var(--text-tertiary)] disabled:border disabled:border-[var(--border-hairline)] cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>{signingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </section>
    </main>
  );
}
