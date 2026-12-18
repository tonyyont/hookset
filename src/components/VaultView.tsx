"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flame,
  PenLine,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import type { CardStatus, DeckCounts, HookCardData } from "@/lib/types";
import { TemplateHeadline } from "./TemplateHeadline";

interface VaultViewProps {
  initialCards: HookCardData[];
  initialStatusFilter?: "all" | "saved" | "queued" | "filmed" | "killed";
  onCountsChange: (c: DeckCounts) => void;
}

function extractSlots(headline: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const re = /\{([^}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(headline)) !== null) {
    const key = match[1].trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

function fillHeadline(headline: string, values: Record<string, string>): string {
  return headline.replace(/\{([^}]+)\}/g, (full, rawKey: string) => {
    const key = rawKey.trim();
    const val = (values[key] || "").trim();
    return val.length > 0 ? val : full;
  });
}

export function VaultView({
  initialCards,
  initialStatusFilter = "all",
  onCountsChange,
}: VaultViewProps) {
  const [cards, setCards] = useState<HookCardData[]>(initialCards);
  const [query, setQuery] = useState("");
  const [cohort, setCohort] = useState<"all" | "builder" | "broad">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "saved" | "queued" | "filmed" | "killed">(
    initialStatusFilter,
  );
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [styleFilter, setStyleFilter] = useState("all");

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedFilledId, setCopiedFilledId] = useState<string | null>(null);
  const [openFillId, setOpenFillId] = useState<string | null>(null);
  const [slotValues, setSlotValues] = useState<Record<string, Record<string, string>>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards) {
      if (c.hook_category) set.add(c.hook_category);
    }
    return Array.from(set).sort();
  }, [cards]);

  const keptCount = useMemo(() => cards.filter((c) => c.status !== "killed").length, [cards]);
  const trashCount = useMemo(() => cards.filter((c) => c.status === "killed").length, [cards]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      if (cohort !== "all" && c.cohort !== cohort) return false;
      if (statusFilter === "all") {
        if (c.status === "killed") return false;
      } else if (c.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== "all" && c.hook_category !== categoryFilter) return false;
      if (styleFilter !== "all" && c.style !== styleFilter) return false;
      if (q) {
        const hay = `${c.headline} ${c.subhead || ""} ${c.handle || ""} ${c.artifact_ref || ""} ${c.user_note || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cards, query, cohort, statusFilter, categoryFilter, styleFilter]);

  async function restoreToDeck(card: HookCardData) {
    setCards((prev) => prev.filter((c) => c.id !== card.id));
    const res = await fetch(`/api/cards/${encodeURIComponent(card.id)}/swipe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "undo" }),
    });
    if (res.ok) {
      const data = (await res.json()) as { counts?: DeckCounts };
      if (data.counts) onCountsChange(data.counts);
    }
  }

  async function updateCardStatus(card: HookCardData, nextStatus: CardStatus) {
    setCards((prev) =>
      prev.map((c) =>
        c.id === card.id
          ? { ...c, status: nextStatus, kill_reason: nextStatus === "killed" ? c.kill_reason : null }
          : c,
      ),
    );
    const res = await fetch(`/api/cards/${encodeURIComponent(card.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      const data = (await res.json()) as { counts?: DeckCounts };
      if (data.counts) onCountsChange(data.counts);
    }
  }

  async function saveNote(card: HookCardData) {
    const draft = noteDrafts[card.id];
    if (draft === undefined || draft === card.user_note) return;
    setSavingNoteId(card.id);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(card.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_note: draft }),
      });
      if (res.ok) {
        setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, user_note: draft } : c)));
      }
    } finally {
      setSavingNoteId(null);
    }
  }

  async function copyHook(card: HookCardData) {
    const text =
      card.deck_type === "daily"
        ? `${card.headline}\n${card.subhead ? `Pill: ${card.subhead}\n` : ""}${card.beats.map((b, i) => `${i + 1}. ${b}`).join("\n")}`
        : `${card.headline}\nOriginal (@${card.handle || "creator"}): "${card.subhead || ""}"`;
    await navigator.clipboard.writeText(text);
    setCopiedId(card.id);
    setTimeout(() => setCopiedId((prev) => (prev === card.id ? null : prev)), 1800);
  }

  async function copyFilledHook(card: HookCardData, filled: string) {
    await navigator.clipboard.writeText(filled);
    setCopiedFilledId(card.id);
    setTimeout(() => setCopiedFilledId((prev) => (prev === card.id ? null : prev)), 1800);
  }

  function exportMarkdown() {
    const lines: string[] = [`# Hookset Vault (${filtered.length} hooks)`, ""];
    for (const c of filtered) {
      const tag = c.status === "queued" ? "[SHOOT TODAY]" : c.status === "filmed" ? "[FILMED]" : "[SAVED]";
      lines.push(`## ${tag} ${c.headline}`);
      if (c.handle) lines.push(`- Creator: @${c.handle} · ${c.hook_category || ""} · Style ${c.style || "-"}`);
      if (c.subhead) lines.push(`- Original / Pill: ${c.subhead}`);
      if (c.beats.length) lines.push(`- Beats: ${c.beats.join(" | ")}`);
      if (c.user_note) lines.push(`- Note: ${c.user_note}`);
      if (c.source_url) lines.push(`- Clip: ${c.source_url}`);
      lines.push("");
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hookset-vault-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="max-w-[960px] mx-auto px-4 pt-6 pb-12 md:pb-16 flex flex-col gap-6">
      {/* Header + Export */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-display text-[var(--text-primary)] m-0">
            {statusFilter === "killed" ? "Trash" : "Hook Vault"}
          </h1>
          <p className="t-body text-[var(--text-secondary)] m-0 mt-1">
            {statusFilter === "killed"
              ? `${trashCount} buried ${trashCount === 1 ? "hook" : "hooks"} — restore any back to Deck or Vault.`
              : `${keptCount} kept ${keptCount === 1 ? "hook" : "hooks"} ready to remix or film.`}
          </p>
        </div>

        <button
          type="button"
          onClick={exportMarkdown}
          disabled={filtered.length === 0}
          className="h-10 px-4 rounded-[var(--radius-control)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] t-caption-bold inline-flex items-center gap-2 hover:bg-[var(--bg-well)] disabled:bg-[var(--bg-well)] disabled:text-[var(--text-tertiary)] disabled:border disabled:border-[var(--border-hairline)] cursor-pointer disabled:cursor-not-allowed"
        >
          <Download className="w-4 h-4" />
          <span>Export MD ({filtered.length})</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hooks, @handles, notes…"
              className="w-full h-10 pl-10 pr-3 rounded-[var(--radius-control)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-body text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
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
                onClick={() => setCohort(c.id)}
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-[var(--bg-well)] p-1 rounded-[var(--radius-control)] max-w-full">
            {(
              [
                { id: "all", label: "All Saved" },
                { id: "queued", label: "Shoot Queue" },
                { id: "saved", label: "Library" },
                { id: "filmed", label: "Filmed" },
                { id: "killed", label: `Trash (${trashCount})` },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`px-3 py-1 rounded-[8px] t-caption-bold whitespace-nowrap cursor-pointer ${
                  statusFilter === s.id
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 px-3 rounded-[var(--radius-control)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-caption-bold text-[var(--text-primary)]"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by style"
            value={styleFilter}
            onChange={(e) => setStyleFilter(e.target.value)}
            className="h-10 px-3 rounded-[var(--radius-control)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-caption-bold text-[var(--text-primary)]"
          >
            <option value="all">All styles</option>
            {["A", "B", "C", "D"].map((st) => (
              <option key={st} value={st}>
                Style {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-8 flex flex-col items-start gap-3">
          <h2 className="t-title text-[var(--text-primary)] m-0">
            {statusFilter === "killed" && trashCount === 0
              ? "Trash is empty"
              : keptCount === 0 && statusFilter !== "killed"
                ? "Your Vault is empty"
                : "No hooks match those filters"}
          </h2>
          <p className="t-body text-[var(--text-secondary)] m-0">
            {statusFilter === "killed" && trashCount === 0
              ? "Hooks you swipe left on appear here so you can undo anytime."
              : keptCount === 0 && statusFilter !== "killed"
                ? "Swipe right on hooks worth filming — they land here permanently."
                : "Clear a search term or switch status filters to see your hooks."}
          </p>
          {(statusFilter === "killed" && trashCount === 0) || (keptCount === 0 && statusFilter !== "killed") ? (
            <Link
              href="/"
              className="h-12 px-4 rounded-[var(--radius-control)] bg-[var(--text-primary)] text-[var(--bg-surface)] t-body-bold inline-flex items-center no-underline mt-1"
            >
              Go to Deck
            </Link>
          ) : null}
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((card) => {
            const isDaily = card.deck_type === "daily";
            const draftVal = noteDrafts[card.id] !== undefined ? noteDrafts[card.id] : card.user_note;
            const mult =
              typeof card.metrics?.x_median === "number"
                ? `${Math.round(card.metrics.x_median).toLocaleString()}×`
                : null;

            const slots =
              card.status !== "killed" && !isDaily ? extractSlots(card.headline) : [];
            const canFillSlots = slots.length > 0;
            const isFillOpen = openFillId === card.id;
            const cardSlots = slotValues[card.id] || {};
            const filledPreview = canFillSlots ? fillHeadline(card.headline, cardSlots) : card.headline;

            return (
              <article
                key={card.id}
                className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] overflow-hidden flex flex-col justify-between"
              >
                <div
                  className="h-[3px] w-full"
                  style={{
                    backgroundColor: card.cohort === "builder" ? "var(--accent)" : "var(--text-primary)",
                  }}
                />

                <div className="p-4 flex flex-col gap-3 flex-1 min-w-0">
                  {/* Meta */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="t-caption-bold text-[var(--text-secondary)] truncate min-w-0">
                      {isDaily
                        ? card.artifact_ref || "Daily Prompt"
                        : `@${card.handle || "creator"}${mult ? ` · ${mult}` : ""}`}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {card.status === "killed" ? (
                        <span className="t-caption-bold px-2 py-1 rounded-[8px] bg-[var(--kill-soft)] text-[var(--kill)]">
                          {card.kill_reason === "muted_creator" ? "Muted" : "Buried"}
                        </span>
                      ) : card.status === "queued" ? (
                        <span className="t-caption-bold px-2 py-1 rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)]">
                          Shoot
                        </span>
                      ) : card.status === "filmed" ? (
                        <span className="t-caption-bold px-2 py-1 rounded-[8px] bg-[var(--keep-soft)] text-[var(--keep)]">
                          Filmed
                        </span>
                      ) : null}
                      {card.style ? (
                        <span className="t-caption-bold px-2 py-1 rounded-[8px] bg-[var(--bg-well)] text-[var(--text-primary)]">
                          {card.style}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Compact 3-frame filmstrip */}
                  {card.frames && card.frames.length > 0 ? (
                    <div className="grid grid-cols-3 gap-2">
                      {card.frames.slice(0, 3).map((f, idx) => (
                        <img
                          key={idx}
                          src={f.url}
                          alt={`Frame ${f.label}`}
                          className="w-full aspect-[13/14] object-cover rounded-[8px] bg-[var(--bg-well)] block"
                        />
                      ))}
                    </div>
                  ) : null}

                  {/* Headline */}
                  <TemplateHeadline text={card.headline} isDaily={isDaily} compact />

                  {/* Interactive Inline {slot} Quick-Fill Composer */}
                  {canFillSlots && isFillOpen ? (
                    <div className="bg-[var(--bg-well)] rounded-[var(--radius-control)] p-3 flex flex-col gap-3 border border-[var(--border-hairline)]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="t-caption-bold text-[var(--accent)] uppercase tracking-wide">
                          Quick-fill slots
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenFillId(null)}
                          className="t-caption-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Hide
                        </button>
                      </div>

                      <div className="flex flex-col gap-2">
                        {slots.map((slotKey) => (
                          <label key={slotKey} className="flex flex-col gap-1">
                            <span className="t-caption-bold text-[var(--text-secondary)]">
                              {`{${slotKey}}`}
                            </span>
                            <input
                              type="text"
                              value={cardSlots[slotKey] || ""}
                              onChange={(e) =>
                                setSlotValues((prev) => ({
                                  ...prev,
                                  [card.id]: {
                                    ...(prev[card.id] || {}),
                                    [slotKey]: e.target.value,
                                  },
                                }))
                              }
                              placeholder={`Enter ${slotKey}…`}
                              className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] t-caption text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                          </label>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col gap-2">
                        <span className="t-caption-bold text-[var(--text-tertiary)] uppercase tracking-wide">
                          Live preview
                        </span>
                        <p className="m-0 t-body-bold text-[var(--text-primary)] break-words">
                          “{filledPreview}”
                        </p>
                        <div>
                          <button
                            type="button"
                            onClick={() => void copyFilledHook(card, filledPreview)}
                            className="h-10 px-3 rounded-[8px] bg-[var(--text-primary)] text-[var(--bg-surface)] t-caption-bold inline-flex items-center gap-2 cursor-pointer"
                          >
                            {copiedFilledId === card.id ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span>{copiedFilledId === card.id ? "Copied" : "Copy filled"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Original Hook / Beats */}
                  {card.subhead ? (
                    <p className="m-0 t-body text-[var(--text-secondary)] bg-[var(--bg-well)] p-3 rounded-[var(--radius-control)] break-words">
                      {isDaily ? `Pill: “${card.subhead}”` : `“${card.subhead}”`}
                    </p>
                  ) : null}

                  {/* Note input (kept cards only) */}
                  {card.status !== "killed" ? (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={draftVal}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [card.id]: e.target.value }))
                        }
                        onBlur={() => void saveNote(card)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="Add filming angle or note…"
                        className="flex-1 min-w-0 h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] t-caption text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      {savingNoteId === card.id ? (
                        <span className="t-caption text-[var(--text-tertiary)] shrink-0">Saving…</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Footer Actions */}
                <div className="px-4 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex flex-wrap items-center justify-between gap-2">
                  {card.status === "killed" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void restoreToDeck(card)}
                        className="h-10 px-3 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] t-caption-bold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer hover:bg-[var(--bg-well)]"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Restore to Deck</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void updateCardStatus(card, "saved")}
                        className="h-10 px-3 rounded-[8px] bg-[var(--keep)] text-[var(--bg-surface)] t-caption-bold inline-flex items-center gap-2 cursor-pointer hover:brightness-95"
                      >
                        <Bookmark className="w-4 h-4" />
                        <span>Save to Vault</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyHook(card)}
                        className="h-10 px-3 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] t-caption-bold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer hover:bg-[var(--bg-well)]"
                      >
                        {copiedId === card.id ? (
                          <Check className="w-4 h-4 text-[var(--keep)]" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>{copiedId === card.id ? "Copied" : "Copy"}</span>
                      </button>

                      {canFillSlots ? (
                        <button
                          type="button"
                          onClick={() => setOpenFillId((prev) => (prev === card.id ? null : card.id))}
                          className={`h-10 px-3 rounded-[8px] border t-caption-bold inline-flex items-center gap-2 cursor-pointer ${
                            isFillOpen
                              ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                              : "bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-well)]"
                          }`}
                        >
                          <PenLine className="w-4 h-4" />
                          <span>Fill slots</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() =>
                          void updateCardStatus(
                            card,
                            card.status === "queued" ? "filmed" : card.status === "filmed" ? "saved" : "queued",
                          )
                        }
                        className="h-10 px-3 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] t-caption-bold text-[var(--accent)] inline-flex items-center gap-2 cursor-pointer hover:bg-[var(--accent-soft)]"
                      >
                        <Flame className="w-4 h-4" />
                        <span>
                          {card.status === "queued"
                            ? "Mark Filmed"
                            : card.status === "filmed"
                              ? "Move to Library"
                              : "Shoot Today"}
                        </span>
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {card.source_url ? (
                      <a
                        href={card.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 px-2 rounded-[8px] t-caption-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 no-underline whitespace-nowrap"
                      >
                        <span>
                          {card.metrics?.platform === "instagram" || /instagram\.com/i.test(card.source_url)
                            ? "IG"
                            : "TT"}{" "}
                          Clip
                        </span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : null}

                    {card.status !== "killed" ? (
                      <button
                        type="button"
                        aria-label="Move to trash"
                        onClick={() => void updateCardStatus(card, "killed")}
                        className="h-10 px-2 rounded-[8px] t-caption-bold text-[var(--text-tertiary)] hover:text-[var(--kill)] hover:bg-[var(--kill-soft)] inline-flex items-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
