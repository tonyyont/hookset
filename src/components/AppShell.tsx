"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Bookmark, Layers, SlidersHorizontal } from "lucide-react";
import type { DeckCounts, WorkspaceInfo } from "@/lib/types";

interface AppShellProps {
  workspace: WorkspaceInfo;
  counts: DeckCounts;
  children: React.ReactNode;
}

export function AppShell({ workspace, counts, children }: AppShellProps) {
  const pathname = usePathname();
  const totalInbox = counts.inbox_builder + counts.inbox_broad;

  const navItems = [
    { href: "/", label: "Deck", count: totalInbox, active: pathname === "/", Icon: Layers },
    { href: "/vault", label: "Vault", count: counts.vault_total, active: pathname === "/vault", Icon: Bookmark },
    { href: "/taste", label: "Taste", count: null, active: pathname === "/taste", Icon: SlidersHorizontal },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile slim top header */}
      <header className="md:hidden sticky top-0 z-20 w-full border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] pt-safe">
        <div className="px-4 h-12 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 no-underline text-[var(--text-primary)] shrink-0">
            <span className="inline-block w-2 h-2 rounded-[2px] bg-[var(--accent)]" aria-hidden="true" />
            <span className="t-title">Hookset</span>
          </Link>
          <Link
            href="/login?switch=1"
            aria-label="Switch workspace"
            className="t-caption-bold px-2 py-1 rounded-[8px] bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] no-underline inline-flex items-center gap-1 max-w-[160px] transition-colors"
          >
            <span className="truncate">{workspace.display_name}</span>
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
          </Link>
        </div>
      </header>

      {/* Desktop top header */}
      <header className="hidden md:block w-full border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="max-w-[960px] mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 no-underline text-[var(--text-primary)] shrink-0">
            <span className="inline-block w-2 h-2 rounded-[2px] bg-[var(--accent)]" aria-hidden="true" />
            <span className="t-title">Hookset</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 bg-[var(--bg-well)] p-1 rounded-[var(--radius-control)]"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-2 rounded-[8px] t-caption-bold no-underline flex items-center gap-2 transition-colors whitespace-nowrap ${
                  item.active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{item.label}</span>
                {item.count !== null ? (
                  <span
                    className={`t-caption-bold px-2 py-1 rounded-[8px] ${
                      item.active
                        ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "bg-[var(--border-hairline)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {item.count}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>

          <Link
            href="/login?switch=1"
            aria-label="Switch workspace"
            className="t-caption-bold px-3 py-1 rounded-[var(--radius-control)] bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] no-underline inline-flex items-center gap-2 whitespace-nowrap max-w-[180px] transition-colors"
          >
            <span className="truncate">{workspace.display_name}</span>
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
          </Link>
        </div>
      </header>

      <div className="flex-1 w-full pb-20 md:pb-0">{children}</div>

      {/* Mobile fixed bottom tab bar */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] pb-safe"
      >
        <div className="grid grid-cols-3">
          {navItems.map((item) => {
            const Icon = item.Icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={`relative min-h-[56px] flex flex-col items-center justify-center gap-1 no-underline transition-colors ${
                  item.active ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
                }`}
              >
                {item.active ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-6 h-[2px] rounded-b-[2px] bg-[var(--accent)]"
                  />
                ) : null}
                <Icon className="w-5 h-5" />
                <span className="t-caption-bold flex items-center gap-1 whitespace-nowrap">
                  <span>{item.label}</span>
                  {item.count !== null ? (
                    <span className={item.active ? "text-[var(--accent)]" : "text-[var(--text-tertiary)]"}>
                      {item.count}
                    </span>
                  ) : null}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
