import { createHash, randomBytes } from "node:crypto";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type {
  CardMetrics,
  CardStatus,
  Cohort,
  DeckCounts,
  DeckType,
  FrameItem,
  HookCardData,
  WorkspaceInfo,
  WorkspaceSummary,
} from "./types";

let _sql: NeonQueryFunction<false, false> | null = null;
let _schemaPromise: Promise<void> | null = null;

export function getSql(): NeonQueryFunction<false, false> {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not configured");
    }
    _sql = neon(url);
  }
  return _sql;
}

export async function ensureSchema(): Promise<void> {
  if (_schemaPromise) return _schemaPromise;
  _schemaPromise = (async () => {
    const sql = getSql();
    await sql`
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        display_name TEXT NOT NULL,
        passcode TEXT NOT NULL,
        magic_token TEXT UNIQUE NOT NULL,
        ingest_token TEXT UNIQUE NOT NULL,
        accent_color TEXT NOT NULL DEFAULT '#C4006A',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    const tonyPasscode = process.env.HOOKSET_PASSCODE || randomBytes(12).toString("base64url");
    const tonyIngestToken = process.env.HOOKSET_INGEST_TOKEN || randomBytes(24).toString("hex");
    const tonyMagicToken =
      process.env.HOOKSET_MAGIC_TOKEN ||
      createHash("sha256")
        .update(`hookset-magic-tony:${process.env.DATABASE_URL || "local"}`)
        .digest("hex")
        .slice(0, 32);
    await sql`
      INSERT INTO workspaces (id, slug, display_name, passcode, magic_token, ingest_token, accent_color)
      VALUES ('tony', 'tony', 'Tony', ${tonyPasscode}, ${tonyMagicToken}, ${tonyIngestToken}, '#C4006A')
      ON CONFLICT (id) DO NOTHING
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL DEFAULT 'tony',
        cohort TEXT NOT NULL,
        deck_type TEXT NOT NULL,
        deck_date TEXT NOT NULL,
        rank INTEGER NOT NULL,
        post_id TEXT,
        handle TEXT,
        hook_category TEXT,
        style TEXT,
        headline TEXT NOT NULL,
        subhead TEXT,
        artifact_ref TEXT,
        next_beat TEXT,
        tony_remix TEXT,
        beats_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        proof_to_grab TEXT,
        shooting_note TEXT,
        source_url TEXT,
        metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        frames_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        status TEXT NOT NULL DEFAULT 'inbox',
        kill_reason TEXT,
        user_note TEXT NOT NULL DEFAULT '',
        tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        decided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_cards_inbox
      ON cards (workspace_id, status, cohort, deck_type, deck_date DESC, rank ASC)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_cards_handle
      ON cards (workspace_id, handle)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_cards_post
      ON cards (workspace_id, post_id)
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS muted_creators (
        workspace_id TEXT NOT NULL DEFAULT 'tony',
        handle TEXT NOT NULL,
        cohort TEXT NOT NULL DEFAULT 'all',
        reason TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (workspace_id, handle)
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS card_media (
        media_key TEXT PRIMARY KEY,
        content_type TEXT NOT NULL DEFAULT 'image/jpeg',
        data BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS swipe_events (
        id BIGSERIAL PRIMARY KEY,
        workspace_id TEXT NOT NULL DEFAULT 'tony',
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
        action TEXT NOT NULL,
        reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS tracked_creators (
        workspace_id TEXT NOT NULL DEFAULT 'tony',
        handle TEXT NOT NULL,
        cohort TEXT NOT NULL DEFAULT 'builder',
        platform TEXT NOT NULL DEFAULT 'tiktok',
        category_tag TEXT NOT NULL DEFAULT 'indie_builder',
        note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        synced_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (workspace_id, cohort, handle)
      )
    `;
    await sql`
      ALTER TABLE tracked_creators
      ADD COLUMN IF NOT EXISTS platform TEXT NOT NULL DEFAULT 'tiktok'
    `;
  })().catch((err) => {
    _schemaPromise = null;
    throw err;
  });
  return _schemaPromise;
}

export function mapWorkspaceRow(row: Record<string, unknown>): WorkspaceInfo {
  return {
    id: String(row.id),
    slug: String(row.slug),
    display_name: String(row.display_name),
    accent_color: String(row.accent_color || "#C4006A"),
  };
}

export async function getWorkspaceById(id: string): Promise<WorkspaceInfo | null> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, slug, display_name, accent_color
    FROM workspaces
    WHERE id = ${id}
    LIMIT 1
  `;
  if (!rows.length) return null;
  return mapWorkspaceRow(rows[0] as Record<string, unknown>);
}

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT
      w.id,
      w.slug,
      w.display_name,
      w.accent_color,
      COUNT(c.id) FILTER (WHERE c.status = 'inbox')::int AS inbox_count,
      COUNT(c.id) FILTER (WHERE c.status IN ('saved', 'queued', 'filmed'))::int AS vault_count
    FROM workspaces w
    LEFT JOIN cards c ON c.workspace_id = w.id
    GROUP BY w.id, w.slug, w.display_name, w.accent_color, w.created_at
    ORDER BY w.created_at ASC
  `;
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      ...mapWorkspaceRow(r),
      inbox_count: Number(r.inbox_count || 0),
      vault_count: Number(r.vault_count || 0),
    };
  });
}

export function mapCardRow(row: Record<string, unknown>): HookCardData {
  return {
    id: String(row.id),
    workspace_id: String(row.workspace_id || "tony"),
    cohort: (row.cohort === "broad" ? "broad" : "builder") as Cohort,
    deck_type: (row.deck_type === "daily" ? "daily" : "breakout") as DeckType,
    deck_date: String(row.deck_date || ""),
    rank: Number(row.rank || 0),
    post_id: row.post_id ? String(row.post_id) : null,
    handle: row.handle ? String(row.handle) : null,
    hook_category: row.hook_category ? String(row.hook_category) : null,
    style: row.style ? String(row.style) : null,
    headline: String(row.headline || ""),
    subhead: row.subhead ? String(row.subhead) : null,
    artifact_ref: row.artifact_ref ? String(row.artifact_ref) : null,
    next_beat: row.next_beat ? String(row.next_beat) : null,
    tony_remix: row.tony_remix ? String(row.tony_remix) : null,
    beats: Array.isArray(row.beats_json) ? (row.beats_json as string[]) : [],
    proof_to_grab: row.proof_to_grab ? String(row.proof_to_grab) : null,
    shooting_note: row.shooting_note ? String(row.shooting_note) : null,
    source_url: row.source_url ? String(row.source_url) : null,
    metrics: (row.metrics_json && typeof row.metrics_json === "object"
      ? row.metrics_json
      : {}) as CardMetrics,
    frames: Array.isArray(row.frames_json) ? (row.frames_json as FrameItem[]) : [],
    status: String(row.status || "inbox") as CardStatus,
    kill_reason: row.kill_reason ? String(row.kill_reason) : null,
    user_note: String(row.user_note || ""),
    tags: Array.isArray(row.tags_json) ? (row.tags_json as string[]) : [],
    decided_at: row.decided_at ? String(row.decided_at) : null,
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || ""),
  };
}

export async function getDeckCounts(workspaceId: string): Promise<DeckCounts> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'inbox' AND cohort = 'builder')::int AS inbox_builder,
      COUNT(*) FILTER (WHERE status = 'inbox' AND cohort = 'broad')::int AS inbox_broad,
      COUNT(*) FILTER (WHERE status IN ('saved', 'queued', 'filmed'))::int AS vault_total,
      COUNT(*) FILTER (WHERE status = 'queued')::int AS queued_total,
      COUNT(*) FILTER (WHERE status = 'filmed')::int AS filmed_total,
      COUNT(*) FILTER (WHERE status = 'killed')::int AS killed_total
    FROM cards
    WHERE workspace_id = ${workspaceId}
  `;
  const r = rows[0] || {};
  return {
    inbox_builder: Number(r.inbox_builder || 0),
    inbox_broad: Number(r.inbox_broad || 0),
    vault_total: Number(r.vault_total || 0),
    queued_total: Number(r.queued_total || 0),
    filmed_total: Number(r.filmed_total || 0),
    killed_total: Number(r.killed_total || 0),
  };
}
