"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, VolumeX, X } from "lucide-react";
import type { HookCardData } from "@/lib/types";
import { TemplateHeadline } from "./TemplateHeadline";

interface HookCardProps {
  card: HookCardData;
  positionLabel: string;
  expanded: boolean;
  onToggleExpand: () => void;
  onMuteCreator?: (handle: string) => void;
  dragOffset?: { dx: number; dy: number; dragging: boolean };
}

function formatCompactViews(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M views`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}K views`;
  return `${v} views`;
}

export function HookCard({
  card,
  positionLabel,
  expanded,
  onToggleExpand,
  onMuteCreator,
  dragOffset = { dx: 0, dy: 0, dragging: false },
}: HookCardProps) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const isDaily = card.deck_type === "daily";
  const isBuilder = card.cohort === "builder";
  const metrics = card.metrics || {};

  const mult = typeof metrics.x_median === "number" ? `${Math.round(metrics.x_median).toLocaleString()}×` : null;
  const sigma = typeof metrics.z_score === "number" ? `${metrics.z_score.toFixed(1)}σ` : null;
  const wpm = typeof metrics.wpm === "number" && metrics.wpm > 0 ? `${metrics.wpm} WPM` : null;
  const views = typeof metrics.views === "number" && metrics.views > 0 ? formatCompactViews(metrics.views) : null;

  const metaParts = [positionLabel];
  if (isDaily) {
    if (card.artifact_ref) metaParts.push(card.artifact_ref);
  } else {
    if (card.handle) metaParts.push(`@${card.handle}`);
    if (mult) metaParts.push(mult);
    if (sigma) metaParts.push(sigma);
  }

  // Compute swipe stamp opacity & kind
  const { dx, dy } = dragOffset;
  let stamp: { label: string; color: string; bg: string; opacity: number; rotate: string } | null = null;
  if (dx > 32 && Math.abs(dx) >= Math.abs(dy)) {
    stamp = {
      label: "KEEP",
      color: "var(--keep)",
      bg: "var(--keep-soft)",
      opacity: Math.min(1, (dx - 32) / 80),
      rotate: "-10deg",
    };
  } else if (dx < -32 && Math.abs(dx) >= Math.abs(dy)) {
    stamp = {
      label: "KILL",
      color: "var(--kill)",
      bg: "var(--kill-soft)",
      opacity: Math.min(1, (-dx - 32) / 80),
      rotate: "10deg",
    };
  } else if (dy < -42 && Math.abs(dx) < 80) {
    stamp = {
      label: "SHOOT TODAY",
      color: "var(--accent)",
      bg: "var(--accent-soft)",
      opacity: Math.min(1, (-dy - 42) / 75),
      rotate: "-4deg",
    };
  }

  const frames = card.frames && card.frames.length > 0 ? card.frames.slice(0, 3) : [];
  const defaultLabels = ["0.0s", "2.5s", "5.0s"];
  const zoomableFrames = [0, 1, 2]
    .map((idx) => ({ idx, url: frames[idx]?.url || "", label: frames[idx]?.label || defaultLabels[idx] }))
    .filter((f) => Boolean(f.url));

  const activeLightboxPos =
    lightboxIdx !== null ? zoomableFrames.findIndex((f) => f.idx === lightboxIdx) : -1;
  const activeLightboxFrame = activeLightboxPos >= 0 ? zoomableFrames[activeLightboxPos] : null;

  const closeLightbox = useCallback(() => setLightboxIdx(null), []);

  const stepLightbox = useCallback(
    (delta: number) => {
      if (zoomableFrames.length === 0 || activeLightboxPos < 0) return;
      const nextPos = (activeLightboxPos + delta + zoomableFrames.length) % zoomableFrames.length;
      setLightboxIdx(zoomableFrames[nextPos].idx);
    },
    [activeLightboxPos, zoomableFrames],
  );

  // Close lightbox when switching cards
  useEffect(() => {
    setLightboxIdx(null);
  }, [card.id]);

  // Keyboard handling for lightbox (capture phase so deck shortcuts stay quiet)
  useEffect(() => {
    if (!activeLightboxFrame) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeLightbox();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        stepLightbox(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        stepLightbox(1);
      } else if (e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [activeLightboxFrame, closeLightbox, stepLightbox]);

  return (
    <>
      <article className="relative w-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] overflow-hidden proof-shadow select-none">
        {/* 3px cohort accent bar */}
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: isBuilder ? "var(--accent)" : "var(--text-primary)" }}
        />

        {/* Velocity-reactive ink stamp */}
        {stamp && stamp.opacity > 0.05 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-14 left-1/2 z-20 px-4 py-2 rounded-[var(--radius-control)] border-2 t-title tracking-wider uppercase whitespace-nowrap"
            style={{
              color: stamp.color,
              borderColor: stamp.color,
              backgroundColor: stamp.bg,
              opacity: stamp.opacity,
              transform: `translateX(-50%) rotate(${stamp.rotate})`,
            }}
          >
            {stamp.label}
          </div>
        ) : null}

        <div className="p-4 flex flex-col gap-3">
          {/* Top metadata bar */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
            <div className="t-caption-bold text-[var(--text-primary)] truncate min-w-0">
              <span className="text-[var(--accent)]">{metaParts[0]}</span>
              {metaParts.slice(1).map((p, i) => (
                <span key={i} className="text-[var(--text-secondary)]">
                  {" · "}
                  {p}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {card.style ? (
                <span className="t-caption-bold px-2 py-1 rounded-[8px] bg-[var(--bg-well)] text-[var(--text-primary)] border border-[var(--border-hairline)] whitespace-nowrap">
                  STYLE {card.style}
                </span>
              ) : null}
            </div>
          </div>

          {/* 3-Frame Opener Filmstrip */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="t-caption-bold text-[var(--text-tertiary)] tracking-wide uppercase">
                First 5s
              </span>
              <span className="t-caption-bold text-[var(--text-secondary)] truncate">
                {isDaily
                  ? metrics.exemplar_handle
                    ? `Model ${metrics.exemplar_handle}`
                    : card.hook_category || "Daily Prompt"
                  : card.hook_category || "Breakout"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((idx) => {
                const f = frames[idx];
                const lbl = f?.label || defaultLabels[idx];
                return (
                  <div key={idx} className="flex flex-col gap-1">
                    {f?.url ? (
                      <button
                        type="button"
                        aria-label={`Zoom frame at ${lbl}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIdx(idx);
                        }}
                        className="p-0 border-0 bg-transparent rounded-[var(--radius-control)] overflow-hidden block w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        <img
                          src={f.url}
                          alt={`Opener frame at ${lbl}`}
                          draggable={false}
                          className="w-full h-24 sm:h-28 object-cover object-top rounded-[var(--radius-control)] bg-[var(--bg-well)] block"
                        />
                      </button>
                    ) : (
                      <div className="w-full h-24 sm:h-28 rounded-[var(--radius-control)] bg-[var(--bg-well)] flex items-center justify-center">
                        <span className="t-caption text-[var(--text-tertiary)]">{lbl}</span>
                      </div>
                    )}
                    <span className="t-caption text-[var(--text-tertiary)]">{lbl}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Focal Headline */}
          <div>
            <TemplateHeadline text={card.headline} isDaily={isDaily} />
          </div>

          {/* Secondary Well */}
          <div className="bg-[var(--bg-well)] rounded-[var(--radius-control)] p-3 flex flex-col gap-2">
            {isDaily ? (
              <>
                <div className="t-caption-bold text-[var(--accent)]">
                  {card.subhead ? `PILL: “${card.subhead}”` : "FRAME 0: Raw selfie open, no top pill"}
                </div>
                {card.beats && card.beats.length > 0 ? (
                  <ol className="m-0 list-decimal pl-5 flex flex-col gap-2">
                    {card.beats.slice(0, 4).map((b, idx) => (
                      <li key={idx} className="t-body text-[var(--text-primary)]">
                        {b}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                  <span className="t-caption-bold text-[var(--accent)] tracking-wide uppercase">
                    Original {wpm ? `· ${wpm}` : ""}
                  </span>
                  {views ? <span className="t-caption text-[var(--text-secondary)]">{views}</span> : null}
                </div>
                <p className="m-0 t-body text-[var(--text-primary)] break-words">
                  “{card.subhead || card.headline}”
                </p>
              </>
            )}
          </div>

          {/* Expandable Teardown / Shoot Notes */}
          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleExpand}
                className="inline-flex items-center gap-2 py-2 px-2 -ml-2 rounded-[8px] t-caption-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-well)] cursor-pointer whitespace-nowrap shrink-0"
              >
                {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>{expanded ? "Hide" : "Teardown"}</span>
              </button>

              <div className="flex items-center gap-2 min-w-0">
                {!isDaily && card.handle && onMuteCreator ? (
                  <button
                    type="button"
                    onClick={() => onMuteCreator(card.handle!)}
                    className="inline-flex items-center gap-1 py-2 px-2 rounded-[8px] t-caption-bold text-[var(--text-secondary)] hover:text-[var(--kill)] hover:bg-[var(--kill-soft)] cursor-pointer min-w-0"
                  >
                    <VolumeX className="w-4 h-4 shrink-0" />
                    <span className="truncate">Mute @{card.handle}</span>
                  </button>
                ) : null}
                {card.source_url ? (
                  <a
                    href={card.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 py-2 px-2 rounded-[8px] t-caption-bold text-[var(--text-primary)] hover:bg-[var(--bg-well)] no-underline whitespace-nowrap shrink-0"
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
              </div>
            </div>

            {expanded ? (
              <div className="flex flex-col gap-3 pt-1 text-[var(--text-secondary)]">
                {card.next_beat ? (
                  <p className="m-0 t-body">
                    <strong className="text-[var(--text-primary)]">Next beat: </strong>“{card.next_beat}”
                  </p>
                ) : null}
                {card.tony_remix ? (
                  <p className="m-0 t-body">
                    <strong className="text-[var(--text-primary)]">Remix angle: </strong>
                    {card.tony_remix}
                  </p>
                ) : null}
                {card.proof_to_grab ? (
                  <p className="m-0 t-body">
                    <strong className="text-[var(--text-primary)]">Grab: </strong>
                    {card.proof_to_grab}
                  </p>
                ) : null}
                {card.shooting_note ? (
                  <p className="m-0 t-body">
                    <strong className="text-[var(--text-primary)]">Shoot: </strong>
                    {card.shooting_note}
                  </p>
                ) : null}
                <div className="t-caption text-[var(--text-tertiary)]">
                  Deck {card.deck_date} · {card.cohort === "builder" ? "Build in Public" : "Broad"}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </article>

      {/* Tap-to-Zoom 3-Frame Storyboard Lightbox Modal */}
      {activeLightboxFrame && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Opener frame at ${activeLightboxFrame.label}`}
              onClick={closeLightbox}
              className="fixed inset-0 z-50 bg-[#111111]/70 flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[440px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-card)] p-4 flex flex-col gap-3 proof-shadow"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="t-caption-bold px-2 py-1 rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)]">
                      {activeLightboxFrame.label}
                    </span>
                    <span className="t-caption text-[var(--text-secondary)]">
                      Frame {activeLightboxPos + 1} of {zoomableFrames.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={closeLightbox}
                    className="h-10 px-3 rounded-[var(--radius-control)] bg-[var(--bg-well)] text-[var(--text-primary)] t-caption-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--border-hairline)]"
                  >
                    <X className="w-4 h-4" />
                    <span>Close</span>
                  </button>
                </div>

                <div className="w-full bg-[var(--bg-canvas)] rounded-[var(--radius-control)] overflow-hidden flex items-center justify-center">
                  <img
                    src={activeLightboxFrame.url}
                    alt={`Opener frame at ${activeLightboxFrame.label}`}
                    className="w-full max-h-[64dvh] object-contain block"
                  />
                </div>

                {zoomableFrames.length > 1 ? (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => stepLightbox(-1)}
                      className="h-10 px-4 rounded-[var(--radius-control)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] t-caption-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-well)]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Prev</span>
                    </button>
                    <div className="flex items-center gap-2">
                      {zoomableFrames.map((f, i) => (
                        <button
                          key={f.idx}
                          type="button"
                          onClick={() => setLightboxIdx(f.idx)}
                          className={`px-2 py-1 rounded-[8px] t-caption-bold cursor-pointer ${
                            i === activeLightboxPos
                              ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                              : "bg-[var(--bg-well)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => stepLightbox(1)}
                      className="h-10 px-4 rounded-[var(--radius-control)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] t-caption-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-well)]"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
