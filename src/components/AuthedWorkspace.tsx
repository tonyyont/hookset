"use client";

import { useEffect, useState } from "react";
import type { DeckCounts, HookCardData, TasteProfile, WorkspaceInfo } from "@/lib/types";
import { AppShell } from "./AppShell";
import { SwipeDeck } from "./SwipeDeck";
import { VaultView } from "./VaultView";
import { TasteView } from "./TasteView";

interface AuthedWorkspaceProps {
  workspace: WorkspaceInfo;
  mode: "deck" | "vault" | "taste";
  initialCounts?: DeckCounts;
  initialCards?: HookCardData[];
  initialProfile?: TasteProfile;
  initialStatusFilter?: "all" | "saved" | "queued" | "filmed" | "killed";
}

const EMPTY_COUNTS: DeckCounts = {
  inbox_builder: 0,
  inbox_broad: 0,
  vault_total: 0,
  queued_total: 0,
  filmed_total: 0,
  killed_total: 0,
};

export function AuthedWorkspace({
  workspace,
  mode,
  initialCounts = EMPTY_COUNTS,
  initialCards = [],
  initialProfile,
  initialStatusFilter = "all",
}: AuthedWorkspaceProps) {
  const [counts, setCounts] = useState<DeckCounts>(initialCounts);

  useEffect(() => {
    setCounts(initialCounts);
  }, [initialCounts]);

  return (
    <AppShell workspace={workspace} counts={counts}>
      {mode === "deck" ? (
        <SwipeDeck
          workspace={workspace}
          initialCards={initialCards}
          initialCounts={counts}
          onCountsChange={setCounts}
        />
      ) : mode === "vault" ? (
        <VaultView
          initialCards={initialCards}
          initialStatusFilter={initialStatusFilter}
          onCountsChange={setCounts}
        />
      ) : initialProfile ? (
        <TasteView workspace={workspace} initialProfile={initialProfile} />
      ) : null}
    </AppShell>
  );
}
