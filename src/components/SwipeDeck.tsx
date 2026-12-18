"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Flame, RotateCcw, SlidersHorizontal, VolumeX, X } from "lucide-react";
import type { Cohort, DeckCounts, DeckType, HookCardData, SwipeAction, WorkspaceInfo } from "@/lib/types";
import { HookCard } from "./HookCard";

interface SwipeDeckProps {
  workspace: WorkspaceInfo;
  initialCards: HookCardData[];
  initialCounts: DeckCounts;
  onCountsChange: (c: DeckCounts) => void;
}

interface HistoryEntry {
  card: HookCardData;
  action: SwipeAction;
}

export function SwipeDeck({ workspace, initialCards, initialCounts, onCountsChange }: SwipeDeckProps) {
  const [cards, setCards] = useState<HookCardData[]>(initialCards);
  const [counts, setCounts] = useState<DeckCounts>(initialCounts);

  useEffect(() => {
    setCards(initialCards);
  }, [initialCards]);

  useEffect(() => {
    setCounts(initialCounts);
  }, [initialCounts]);

  const initialCohort: Cohort =
    initialCounts.inbox_builder === 0 &&
    initialCounts.inbox_broad > 0 &&
    !initialCards.some((c) => c.cohort === "builder")
      ? "broad"
      : "builder";

  const [cohort, setCohort] = useState<Cohort>(initialCohort);
  const [deckType, setDeckType] = useState<"all" | DeckType>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [sessionStats, setSessionStats] = useState({ kept: 0, queued: 0, killed: 0 });
  const [postKillBanner, setPostKillBanner] = useState<{ card: HookCardData } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");

  // Smart cohort visibility: only show toggle when BOTH cohorts have inbox or total cards
  const hasBuilder = counts.inbox_builder > 0 || cards.some((c) => c.cohort === "builder");
  const hasBroad = counts.inbox_broad > 0 || cards.some((c) => c.cohort === "broad");
  const showCohortToggle = hasBuilder && hasBroad;

  // Keep cohort aligned if workspace only has one active cohort
  useEffect(() => {
    if (!hasBuilder && hasBroad && cohort !== "broad") {
      setCohort("broad");
    } else if (hasBuilder && !hasBroad && cohort !== "builder") {
      setCohort("builder");
    }
  }, [hasBuilder, hasBroad, cohort]);

  const isBrandNewWorkspace =
    cards.length === 0 && counts.vault_total === 0 && counts.killed_total === 0;

  // Drag physics state
  const [drag, setDrag] = useState<{ dx: number; dy: number; dragging: boolean }>({
    dx: 0,
    dy: 0,
    dragging: false,
  });
  const [flyOut, setFlyOut] = useState<{ dx: number; dy: number } | null>(null);

  const dragStartRef = useRef<{
    x: number;
    y: number;
    t: number;
    pointerId: number;
    captured: boolean;
    axis: null | "x" | "y";
    fromTop: boolean;
  } | null>(null);
  const cardWrapperRef = useRef<HTMLDivElement | null>(null);
  const killTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncCounts = useCallback(
    (next: DeckCounts) => {
      setCounts(next);
      onCountsChange(next);
    },
    [onCountsChange],
  );

  // Filtered active queue
  const queue = useMemo(() => {
    return cards.filter((c) => {
      if (c.status !== "inbox") return false;
      if (showCohortToggle && c.cohort !== cohort) return false;
      if (!showCohortToggle && (hasBuilder || hasBroad) && c.cohort !== cohort) return false;
      if (deckType !== "all" && c.deck_type !== deckType) return false;
      return true;
    });
  }, [cards, cohort, deckType, showCohortToggle, hasBuilder, hasBroad]);

  const topCard = queue[0] || null;
  const nextCard = queue[1] || null;
  const thirdCard = queue[2] || null;

  const commitSwipe = useCallback(
    async (card: HookCardData, action: Exclude<SwipeAction, "undo">, reason?: string) => {
      setErrorMsg("");
      const flyVec =
        action === "kill"
          ? { dx: -520, dy: 40 }
          : action === "queue"
            ? { dx: 0, dy: -540 }
            : { dx: 520, dy: 40 };
      setFlyOut(flyVec);

      await new Promise((r) => setTimeout(r, 170));
      setFlyOut(null);
      setDrag({ dx: 0, dy: 0, dragging: false });
      setExpandedId(null);

      // Optimistic state update
      const targetStatus = action === "kill" ? "killed" : action === "queue" ? "queued" : "saved";
      setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, status: targetStatus } : c)));
      setHistory((prev) => [...prev.slice(-19), { card, action }]);
      setSessionStats((prev) => ({
        kept: prev.kept + (action === "save" ? 1 : 0),
        queued: prev.queued + (action === "queue" ? 1 : 0),
        killed: prev.killed + (action === "kill" ? 1 : 0),
      }));

      if (action === "kill") {
        if (killTimerRef.current) clearTimeout(killTimerRef.current);
        setPostKillBanner({ card });
        killTimerRef.current = setTimeout(() => setPostKillBanner(null), 5000);
      } else {
        setPostKillBanner(null);
      }

      try {
        const res = await fetch(`/api/cards/${encodeURIComponent(card.id)}/swipe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, reason }),
        });
        if (!res.ok) throw new Error("Failed to save swipe");
        const data = (await res.json()) as { counts?: DeckCounts };
        if (data.counts) syncCounts(data.counts);
      } catch {
        // Rollback cleanly
        setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, status: "inbox" } : c)));
        setErrorMsg("Could not sync swipe — restored card to deck.");
      }
    },
    [syncCounts],
  );

  const handleUndo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last) return;
    setErrorMsg("");
    setPostKillBanner(null);
    setHistory((prev) => prev.slice(0, -1));
    setCards((prev) => prev.map((c) => (c.id === last.card.id ? { ...c, status: "inbox" } : c)));

    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(last.card.id)}/swipe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "undo" }),
      });
      if (!res.ok) throw new Error("Undo failed");
      const data = (await res.json()) as { counts?: DeckCounts };
      if (data.counts) syncCounts(data.counts);
    } catch {
      setErrorMsg("Could not undo last swipe.");
    }
  }, [history, syncCounts]);

  const handleMuteCreator = useCallback(
    async (handle: string) => {
      const clean = handle.replace(/^@/, "").trim().toLowerCase();
      if (!clean) return;
      setPostKillBanner(null);
      setErrorMsg("");

      // Optimistically bury all inbox cards from this handle
      setCards((prev) =>
        prev.map((c) =>
          c.status === "inbox" && (c.handle || "").toLowerCase() === clean
            ? { ...c, status: "killed", kill_reason: "muted_creator" }
            : c,
        ),
      );

      try {
        const res = await fetch("/api/muted-creators", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ handle: clean, cohort, reason: "Muted from deck" }),
        });
        if (!res.ok) throw new Error("Mute failed");
        const data = (await res.json()) as { counts?: DeckCounts };
        if (data.counts) syncCounts(data.counts);
      } catch {
        setErrorMsg(`Could not mute @${clean}.`);
      }
    },
    [cohort, syncCounts],
  );

  const handleTagKillReason = useCallback(async (card: HookCardData, reason: string) => {
    setPostKillBanner(null);
    try {
      await fetch(`/api/cards/${encodeURIComponent(card.id)}/swipe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "kill", reason }),
      });
    } catch {
      // non-fatal refinement
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (!topCard && e.key.toLowerCase() !== "z") return;

      if (e.key === "ArrowLeft" && topCard) {
        e.preventDefault();
        void commitSwipe(topCard, "kill");
      } else if (e.key === "ArrowRight" && topCard) {
        e.preventDefault();
        void commitSwipe(topCard, "save");
      } else if (e.key === "ArrowUp" && topCard) {
        e.preventDefault();
        void commitSwipe(topCard, "queue");
      } else if (e.key === " " && topCard) {
        e.preventDefault();
        setExpandedId((prev) => (prev === topCard.id ? null : topCard.id));
      } else if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        void handleUndo();
      } else if (e.key.toLowerCase() === "m" && topCard?.handle) {
        e.preventDefault();
        void handleMuteCreator(topCard.handle);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [topCard, commitSwipe, handleUndo, handleMuteCreator]);

  // Direction-locked 60fps pointer handlers
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!topCard || flyOut) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest("button, a, input, textarea, select")) {
      return;
    }
    const rect = cardWrapperRef.current?.getBoundingClientRect();
    const fromTop = rect ? e.clientY - rect.top < rect.height * 0.42 : false;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      pointerId: e.pointerId,
      captured: false,
      axis: null,
      fromTop,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current;
    if (!start || !topCard) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (start.axis === null && Math.hypot(dx, dy) > 8) {
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        start.axis = "x";
        start.captured = true;
        cardWrapperRef.current?.setPointerCapture(start.pointerId);
      } else {
        start.axis = "y";
        // Allow deliberate upward swipe from card top area; otherwise let vertical page scroll breathe
        if (dy < 0 && start.fromTop) {
          start.captured = true;
          cardWrapperRef.current?.setPointerCapture(start.pointerId);
        } else {
          return;
        }
      }
    }

    if (!start.captured) return;

    if (start.axis === "x") {
      setDrag({ dx, dy: dy * 0.15, dragging: true });
    } else if (start.axis === "y") {
      setDrag({ dx: dx * 0.15, dy: Math.min(0, dy), dragging: true });
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || !topCard || !start.captured) {
      setDrag({ dx: 0, dy: 0, dragging: false });
      return;
    }

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dt = Math.max(16, performance.now() - start.t);
    const vx = dx / dt;
    const vy = dy / dt;

    if (start.axis === "x") {
      if (dx > 105 || (vx > 0.55 && dx > 40)) {
        void commitSwipe(topCard, "save");
      } else if (dx < -105 || (vx < -0.55 && dx < -40)) {
        void commitSwipe(topCard, "kill");
      } else {
        setDrag({ dx: 0, dy: 0, dragging: false });
      }
    } else if (start.axis === "y") {
      if (dy < -110 || (vy < -0.6 && dy < -50 && Math.abs(dx) < 85)) {
        void commitSwipe(topCard, "queue");
      } else {
        setDrag({ dx: 0, dy: 0, dragging: false });
      }
    } else {
      setDrag({ dx: 0, dy: 0, dragging: false });
    }
  }

  function onPointerCancel() {
    dragStartRef.current = null;
    setDrag({ dx: 0, dy: 0, dragging: false });
  }

  const activeOffset = flyOut || drag;
  const rotateDeg = Math.max(-12, Math.min(12, activeOffset.dx * 0.04));

  const otherCohort: Cohort = cohort === "builder" ? "broad" : "builder";
  const otherInboxCount = otherCohort === "builder" ? counts.inbox_builder : counts.inbox_broad;

  return (
    <main className="max-w-[520px] mx-auto px-4 pt-3 pb-20 md:pb-8 flex flex-col gap-3">
      {/* Smart Filter Strip */}
      {!isBrandNewWorkspace ? (
        <div
          className={`flex flex-wrap items-center gap-2 ${
            showCohortToggle ? "justify-between" : "justify-center"
          }`}
        >
          {showCohortToggle ? (
            <div className="flex items-center gap-1 bg-[var(--bg-well)] p-1 rounded-[var(--radius-control)] max-w-full">
              {(
                [
                  { id: "builder", label: "Build in Public", count: counts.inbox_builder },
                  { id: "broad", label: "Broad", count: counts.inbox_broad },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCohort(item.id);
                    setExpandedId(null);
                  }}
                  className={`px-3 py-2 rounded-[8px] t-caption-bold cursor-pointer transition-colors whitespace-nowrap ${
                    cohort === item.id
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {item.label} ({item.count})
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex items-center gap-1 bg-[var(--bg-well)] p-1 rounded-[var(--radius-control)] whitespace-nowrap">
            {(
              [
                { id: "all", label: "All" },
                { id: "breakout", label: "Breakouts" },
                { id: "daily", label: "Daily 5" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setDeckType(t.id);
                  setExpandedId(null);
                }}
                className={`px-3 py-2 rounded-[8px] t-caption-bold cursor-pointer transition-colors whitespace-nowrap ${
                  deckType === t.id
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="px-4 py-2 rounded-[var(--radius-control)] bg-[var(--kill-soft)] text-[var(--kill)] t-caption-bold"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Card Stack / Empty States */}
      {topCard ? (
        <div className="relative flex flex-col gap-3">
          <div className="relative flex flex-col">
            {/* Active draggable card */}
            <div
              ref={cardWrapperRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              style={{
                touchAction: "pan-y",
                transform: `translate3d(${activeOffset.dx}px, ${activeOffset.dy}px, 0) rotate(${rotateDeg}deg)`,
                transition: drag.dragging ? "none" : "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              className="relative z-10 cursor-grab active:cursor-grabbing"
            >
              <HookCard
                card={topCard}
                positionLabel={`01/${String(queue.length).padStart(2, "0")}`}
                expanded={expandedId === topCard.id}
                onToggleExpand={() =>
                  setExpandedId((prev) => (prev === topCard.id ? null : topCard.id))
                }
                onMuteCreator={handleMuteCreator}
                dragOffset={drag}
              />
            </div>

            {/* Crisp physical 2-sheet paper stack edge (no ghost text) */}
            {nextCard ? (
              <div
                aria-hidden="true"
                className="mx-3 h-2 rounded-b-[var(--radius-card)] bg-[var(--bg-surface)] border-x border-b border-[var(--border-hairline)]"
              />
            ) : null}
            {thirdCard ? (
              <div
                aria-hidden="true"
                className="mx-6 h-2 rounded-b-[var(--radius-card)] bg-[var(--bg-well)] border-x border-b border-[var(--border-hairline)]"
              />
            ) : null}
          </div>

          {/* Thumb-zone 4-button action dock — fixed above mobile tab bar */}
          <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 bg-[var(--bg-canvas)] border-t border-[var(--border-hairline)] px-4 py-2 md:static md:inset-auto md:z-auto md:bg-transparent md:border-t-0 md:p-0">
            <div className="max-w-[520px] mx-auto grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => void commitSwipe(topCard, "kill")}
                className="h-12 rounded-[var(--radius-control)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--kill)] t-caption-bold flex items-center justify-center gap-1 hover:bg-[var(--kill-soft)] active:scale-[0.98] transition cursor-pointer"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>Kill</span>
              </button>

              <button
                type="button"
                disabled={history.length === 0}
                onClick={() => void handleUndo()}
                className="h-12 rounded-[var(--radius-control)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] t-caption-bold flex items-center justify-center gap-1 hover:bg-[var(--bg-well)] disabled:bg-[var(--bg-well)] disabled:text-[var(--text-tertiary)] disabled:border disabled:border-[var(--border-hairline)] active:scale-[0.98] transition cursor-pointer disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Undo</span>
              </button>

              <button
                type="button"
                onClick={() => void commitSwipe(topCard, "queue")}
                className="h-12 rounded-[var(--radius-control)] bg-[var(--accent-soft)] border border-[var(--accent)] text-[var(--accent)] t-caption-bold flex items-center justify-center gap-1 hover:brightness-95 active:scale-[0.98] transition cursor-pointer"
              >
                <Flame className="w-4 h-4 shrink-0" />
                <span>Shoot</span>
              </button>

              <button
                type="button"
                onClick={() => void commitSwipe(topCard, "save")}
                className="h-12 rounded-[var(--radius-control)] bg-[var(--keep)] text-[var(--bg-surface)] t-caption-bold flex items-center justify-center gap-1 hover:brightness-95 active:scale-[0.98] transition cursor-pointer"
              >
                <Bookmark className="w-4 h-4 shrink-0" />
                <span>Keep</span>
              </button>
            </div>
          </div>

          <p className="m-0 text-center t-caption text-[var(--text-tertiary)] hidden sm:block">
            Swipe or use ← Kill · ↑ Shoot · → Keep · Space Teardown · Z Undo
          </p>
        </div>
      ) : isBrandNewWorkspace ? (
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-6 sm:p-8 proof-shadow flex flex-col gap-4">
          <div className="h-[3px] w-12 rounded-[2px] bg-[var(--accent)]" aria-hidden="true" />
          <h1 className="t-display text-[var(--text-primary)] m-0">
            Welcome, {workspace.display_name}
          </h1>
          <p className="t-body text-[var(--text-secondary)] m-0">
            Your private hook briefing is ready. Run{" "}
            <code className="px-2 py-1 rounded-[8px] bg-[var(--bg-well)] text-[var(--text-primary)] t-caption-bold">
              ./bin/ckit sync
            </code>{" "}
            on your Mac to load your first deck.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              href="/taste"
              className="h-12 px-4 rounded-[var(--radius-control)] bg-[var(--text-primary)] text-[var(--bg-surface)] t-body-bold inline-flex items-center justify-center gap-2 no-underline"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Paste starter creators</span>
            </Link>
          </div>
        </section>
      ) : (
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-6 sm:p-8 proof-shadow flex flex-col gap-4">
          <h1 className="t-display text-[var(--text-primary)] m-0">
            {showCohortToggle
              ? `${cohort === "builder" ? "Build in Public" : "Broad"} deck cleared`
              : "Deck cleared"}
          </h1>
          <p className="t-body text-[var(--text-secondary)] m-0">
            {sessionStats.kept + sessionStats.queued + sessionStats.killed > 0
              ? `This session: ${sessionStats.kept} kept, ${sessionStats.queued} queued to shoot, ${sessionStats.killed} buried forever.`
              : "Every card in this filter has been triaged. Tomorrow's morning batch will skip everything you buried."}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/vault"
              className="h-12 px-4 rounded-[var(--radius-control)] bg-[var(--text-primary)] text-[var(--bg-surface)] t-body-bold inline-flex items-center justify-center no-underline"
            >
              Open Vault ({counts.vault_total})
            </Link>

            {otherInboxCount > 0 ? (
              <button
                type="button"
                onClick={() => setCohort(otherCohort)}
                className="h-12 px-4 rounded-[var(--radius-control)] bg-[var(--bg-well)] text-[var(--text-primary)] t-body-bold inline-flex items-center justify-center cursor-pointer"
              >
                Switch to {otherCohort === "builder" ? "Build in Public" : "Broad"} ({otherInboxCount})
              </button>
            ) : null}

            {history.length > 0 ? (
              <button
                type="button"
                onClick={() => void handleUndo()}
                className="h-12 px-4 rounded-[var(--radius-control)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] t-body-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Undo last</span>
              </button>
            ) : null}
          </div>
        </section>
      )}

      {/* Non-blocking 5s Post-Kill refinement pill */}
      {postKillBanner ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 proof-shadow">
          <span className="t-caption-bold text-[var(--text-secondary)]">Moved to Trash</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleUndo()}
              className="px-3 py-1 rounded-[8px] bg-[var(--bg-well)] text-[var(--text-primary)] t-caption-bold cursor-pointer"
            >
              Undo
            </button>
            <Link
              href="/vault?status=killed"
              className="px-3 py-1 rounded-[8px] bg-[var(--bg-well)] text-[var(--text-secondary)] t-caption-bold no-underline"
            >
              View Trash
            </Link>
            {postKillBanner.card.handle ? (
              <button
                type="button"
                onClick={() => void handleMuteCreator(postKillBanner.card.handle!)}
                className="px-3 py-1 rounded-[8px] bg-[var(--kill-soft)] text-[var(--kill)] t-caption-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <VolumeX className="w-4 h-4" />
                <span>Mute @{postKillBanner.card.handle}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void handleTagKillReason(postKillBanner.card, "not_my_tone")}
              className="px-3 py-1 rounded-[8px] bg-[var(--bg-well)] text-[var(--text-secondary)] t-caption-bold cursor-pointer"
            >
              Not my tone
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
