import { ensureSchema, getSql, mapWorkspaceRow } from "./db";
import type {
  Cohort,
  MutedCreator,
  TasteCategoryStat,
  TasteProfile,
  TasteStyleStat,
  TrackedCreator,
  WorkspaceInfo,
} from "./types";

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
  }
  return Math.round(sorted[mid] * 10) / 10;
}

export async function computeTasteProfile(
  workspaceId: string,
  cohort: string = "all",
  workspace?: WorkspaceInfo,
): Promise<TasteProfile> {
  await ensureSchema();
  const sql = getSql();

  let resolvedWorkspace: WorkspaceInfo | null = workspace ?? null;
  if (!resolvedWorkspace) {
    const wsRows = await sql`
      SELECT id, slug, display_name, accent_color
      FROM workspaces
      WHERE id = ${workspaceId}
      LIMIT 1
    `;
    if (wsRows.length > 0) {
      resolvedWorkspace = mapWorkspaceRow(wsRows[0] as Record<string, unknown>);
    } else {
      resolvedWorkspace = {
        id: workspaceId,
        slug: workspaceId,
        display_name: workspaceId.charAt(0).toUpperCase() + workspaceId.slice(1),
        accent_color: "#C4006A",
      };
    }
  }

  const filterByCohort = cohort === "builder" || cohort === "broad";
  const rows = filterByCohort
    ? await sql`
        SELECT id, cohort, deck_type, deck_date, post_id, handle, hook_category, style,
               headline, status, kill_reason, metrics_json, decided_at
        FROM cards
        WHERE workspace_id = ${workspaceId} AND cohort = ${cohort}
        ORDER BY decided_at DESC NULLS LAST, deck_date DESC, rank ASC
      `
    : await sql`
        SELECT id, cohort, deck_type, deck_date, post_id, handle, hook_category, style,
               headline, status, kill_reason, metrics_json, decided_at
        FROM cards
        WHERE workspace_id = ${workspaceId}
        ORDER BY decided_at DESC NULLS LAST, deck_date DESC, rank ASC
      `;

  const mutedRows = await sql`
    SELECT workspace_id, handle, cohort, reason, created_at
    FROM muted_creators
    WHERE workspace_id = ${workspaceId}
    ORDER BY created_at DESC
  `;

  const trackedRows = filterByCohort
    ? await sql`
        SELECT workspace_id, handle, cohort, platform, category_tag, note, status, synced_at, created_at
        FROM tracked_creators
        WHERE workspace_id = ${workspaceId} AND cohort = ${cohort}
        ORDER BY created_at DESC
      `
    : await sql`
        SELECT workspace_id, handle, cohort, platform, category_tag, note, status, synced_at, created_at
        FROM tracked_creators
        WHERE workspace_id = ${workspaceId}
        ORDER BY created_at DESC
      `;

  let inbox = 0;
  let saved = 0;
  let queued = 0;
  let filmed = 0;
  let killed = 0;
  let lastSyncedDate: string | null = null;

  const keptWpm: number[] = [];
  const killedWpm: number[] = [];
  const keptX: number[] = [];

  const catMap = new Map<string, { kept: number; killed: number }>();
  const styleMap = new Map<string, { kept: number; killed: number }>();

  const likedTemplates: TasteProfile["liked_templates"] = [];
  const killedExamples: TasteProfile["killed_examples"] = [];
  const killedPostIds: string[] = [];

  for (const r of rows) {
    const status = String(r.status || "inbox");
    const deckDate = String(r.deck_date || "");
    if (deckDate && (!lastSyncedDate || deckDate > lastSyncedDate)) {
      lastSyncedDate = deckDate;
    }

    if (status === "inbox") {
      inbox += 1;
      continue;
    }

    const isKept = status === "saved" || status === "queued" || status === "filmed";
    if (status === "saved") saved += 1;
    else if (status === "queued") queued += 1;
    else if (status === "filmed") filmed += 1;
    else if (status === "killed") killed += 1;

    const metrics = (r.metrics_json && typeof r.metrics_json === "object"
      ? r.metrics_json
      : {}) as Record<string, unknown>;
    const wpm = typeof metrics.wpm === "number" && metrics.wpm > 0 ? metrics.wpm : null;
    const xMed = typeof metrics.x_median === "number" && metrics.x_median > 0 ? metrics.x_median : null;

    if (isKept) {
      if (wpm !== null) keptWpm.push(wpm);
      if (xMed !== null) keptX.push(xMed);
      if (likedTemplates.length < 15) {
        likedTemplates.push({
          id: String(r.id),
          cohort: String(r.cohort),
          deck_type: String(r.deck_type),
          handle: r.handle ? String(r.handle) : null,
          hook_category: r.hook_category ? String(r.hook_category) : null,
          style: r.style ? String(r.style) : null,
          headline: String(r.headline || ""),
          status,
        });
      }
    } else if (status === "killed") {
      if (wpm !== null) killedWpm.push(wpm);
      if (r.post_id) killedPostIds.push(String(r.post_id));
      if (killedExamples.length < 15) {
        killedExamples.push({
          id: String(r.id),
          cohort: String(r.cohort),
          deck_type: String(r.deck_type),
          handle: r.handle ? String(r.handle) : null,
          hook_category: r.hook_category ? String(r.hook_category) : null,
          headline: String(r.headline || ""),
          kill_reason: r.kill_reason ? String(r.kill_reason) : null,
        });
      }
    }

    const cat = r.hook_category ? String(r.hook_category) : null;
    if (cat) {
      const curr = catMap.get(cat) || { kept: 0, killed: 0 };
      if (isKept) curr.kept += 1;
      else curr.killed += 1;
      catMap.set(cat, curr);
    }

    const st = r.style ? String(r.style) : null;
    if (st) {
      const curr = styleMap.get(st) || { kept: 0, killed: 0 };
      if (isKept) curr.kept += 1;
      else curr.killed += 1;
      styleMap.set(st, curr);
    }
  }

  const decidedTotal = saved + queued + filmed + killed;
  const keptTotal = saved + queued + filmed;
  const keepRate = decidedTotal > 0 ? Math.round((keptTotal / decidedTotal) * 1000) / 10 : 0;

  const categories: TasteCategoryStat[] = Array.from(catMap.entries())
    .map(([category, counts]) => {
      const total = counts.kept + counts.killed;
      return {
        category,
        kept: counts.kept,
        killed: counts.killed,
        total,
        keep_rate: total > 0 ? Math.round((counts.kept / total) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.keep_rate - a.keep_rate || b.total - a.total);

  const styles: TasteStyleStat[] = Array.from(styleMap.entries())
    .map(([style, counts]) => {
      const total = counts.kept + counts.killed;
      return {
        style,
        kept: counts.kept,
        killed: counts.killed,
        total,
        keep_rate: total > 0 ? Math.round((counts.kept / total) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => a.style.localeCompare(b.style));

  const mutedCreators: MutedCreator[] = mutedRows.map((m) => ({
    workspace_id: String(m.workspace_id),
    handle: String(m.handle),
    cohort: String(m.cohort || "all"),
    reason: String(m.reason || ""),
    created_at: String(m.created_at || ""),
  }));

  const trackedCreators: TrackedCreator[] = trackedRows.map((t) => ({
    workspace_id: String(t.workspace_id),
    handle: String(t.handle),
    cohort: (t.cohort === "broad" ? "broad" : "builder") as Cohort,
    platform: t.platform === "instagram" ? "instagram" : "tiktok",
    category_tag: String(t.category_tag || "indie_builder"),
    note: String(t.note || ""),
    status: (t.status === "synced" ? "synced" : t.status === "failed" ? "failed" : "pending") as TrackedCreator["status"],
    synced_at: t.synced_at ? String(t.synced_at) : null,
    created_at: String(t.created_at || ""),
  }));

  return {
    workspace_id: workspaceId,
    workspace: resolvedWorkspace,
    cohort,
    summary: {
      inbox,
      saved,
      queued,
      filmed,
      killed,
      decided_total: decidedTotal,
      keep_rate: keepRate,
      kept_median_wpm: median(keptWpm),
      killed_median_wpm: median(killedWpm),
      kept_median_x: median(keptX),
      last_synced_date: lastSyncedDate,
    },
    categories,
    styles,
    liked_templates: likedTemplates,
    killed_examples: killedExamples,
    killed_post_ids: killedPostIds,
    muted_handles: mutedCreators.map((m) => m.handle.toLowerCase()),
    muted_creators: mutedCreators,
    tracked_creators: trackedCreators,
  };
}
