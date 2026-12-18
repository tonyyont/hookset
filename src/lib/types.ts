export type Cohort = "builder" | "broad";
export type DeckType = "breakout" | "daily";
export type CardStatus = "inbox" | "saved" | "queued" | "killed" | "filmed";
export type SwipeAction = "save" | "kill" | "queue" | "undo" | "film";

export interface FrameItem {
  label: string;
  url: string;
}

export interface CardMetrics {
  platform?: "tiktok" | "instagram";
  followers?: number;
  views?: number;
  median_views?: number;
  x_median?: number;
  z_score?: number;
  intent_pct?: number;
  duration_s?: number;
  word_count?: number;
  wpm?: number;
  archetype?: string;
  format_slug?: string;
  exemplar_handle?: string;
}

export interface HookCardData {
  id: string;
  workspace_id: string;
  cohort: Cohort;
  deck_type: DeckType;
  deck_date: string;
  rank: number;
  post_id: string | null;
  handle: string | null;
  hook_category: string | null;
  style: string | null;
  headline: string;
  subhead: string | null;
  artifact_ref: string | null;
  next_beat: string | null;
  tony_remix: string | null;
  beats: string[];
  proof_to_grab: string | null;
  shooting_note: string | null;
  source_url: string | null;
  metrics: CardMetrics;
  frames: FrameItem[];
  status: CardStatus;
  kill_reason: string | null;
  user_note: string;
  tags: string[];
  decided_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeckCounts {
  inbox_builder: number;
  inbox_broad: number;
  vault_total: number;
  queued_total: number;
  filmed_total: number;
  killed_total: number;
}

export interface MutedCreator {
  workspace_id: string;
  handle: string;
  cohort: string;
  reason: string;
  created_at: string;
}

export interface TrackedCreator {
  workspace_id: string;
  handle: string;
  cohort: Cohort;
  platform: "tiktok" | "instagram";
  category_tag: string;
  note: string;
  status: "pending" | "synced" | "failed";
  synced_at: string | null;
  created_at: string;
}

export interface TasteCategoryStat {
  category: string;
  kept: number;
  killed: number;
  total: number;
  keep_rate: number;
}

export interface TasteStyleStat {
  style: string;
  kept: number;
  killed: number;
  total: number;
  keep_rate: number;
}

export interface WorkspaceInfo {
  id: string;
  slug: string;
  display_name: string;
  accent_color: string;
}

export interface WorkspaceSummary extends WorkspaceInfo {
  inbox_count: number;
  vault_count: number;
}

export interface TasteProfile {
  workspace_id: string;
  workspace: WorkspaceInfo;
  cohort: string;
  summary: {
    inbox: number;
    saved: number;
    queued: number;
    filmed: number;
    killed: number;
    decided_total: number;
    keep_rate: number;
    kept_median_wpm: number | null;
    killed_median_wpm: number | null;
    kept_median_x: number | null;
    last_synced_date: string | null;
  };
  categories: TasteCategoryStat[];
  styles: TasteStyleStat[];
  liked_templates: Array<{
    id: string;
    cohort: string;
    deck_type: string;
    handle: string | null;
    hook_category: string | null;
    style: string | null;
    headline: string;
    status: string;
  }>;
  killed_examples: Array<{
    id: string;
    cohort: string;
    deck_type: string;
    handle: string | null;
    hook_category: string | null;
    headline: string;
    kill_reason: string | null;
  }>;
  killed_post_ids: string[];
  muted_handles: string[];
  muted_creators: MutedCreator[];
  tracked_creators: TrackedCreator[];
}
