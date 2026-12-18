import { NextResponse } from "next/server";
import { requireUserSession, resolveIngestWorkspace } from "@/lib/auth";
import { ensureSchema, getSql } from "@/lib/db";

function parseCreatorInput(
  raw: string,
  explicitPlatform?: string,
): { handle: string; platform: "tiktok" | "instagram" } {
  const s = (raw || "").trim();
  const igMatch = s.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
  const ttMatch = s.match(/tiktok\.com\/@([a-zA-Z0-9._-]+)/i);

  let platform: "tiktok" | "instagram" =
    explicitPlatform === "instagram" ? "instagram" : "tiktok";
  let candidate = s;

  if (igMatch) {
    platform = "instagram";
    candidate = igMatch[1];
  } else if (ttMatch) {
    platform = "tiktok";
    candidate = ttMatch[1];
  }

  const handle = candidate.replace(/^@/, "").split(/[/?#]/)[0].trim().toLowerCase();
  return { handle, platform };
}

export async function GET(req: Request) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const cohort = url.searchParams.get("cohort") || "all";
  const status = url.searchParams.get("status") || "all";
  const platform = url.searchParams.get("platform") || "all";

  await ensureSchema();
  const sql = getSql();

  const clauses: string[] = ["workspace_id = $1"];
  const params: unknown[] = [sess.id];
  if (cohort === "builder" || cohort === "broad") {
    params.push(cohort);
    clauses.push(`cohort = $${params.length}`);
  }
  if (status === "pending" || status === "synced" || status === "failed") {
    params.push(status);
    clauses.push(`status = $${params.length}`);
  }
  if (platform === "tiktok" || platform === "instagram") {
    params.push(platform);
    clauses.push(`platform = $${params.length}`);
  }

  const rows = await sql.query(
    `SELECT workspace_id, handle, cohort, platform, category_tag, note, status, synced_at, created_at
     FROM tracked_creators
     WHERE ${clauses.join(" AND ")}
     ORDER BY created_at DESC`,
    params,
  );

  return NextResponse.json({ tracked_creators: rows });
}

export async function POST(req: Request) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { handle?: string; cohort?: string; platform?: string; category_tag?: string; note?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { handle, platform } = parseCreatorInput(String(body.handle || ""), body.platform);
  if (!handle || !/^[a-z0-9._-]+$/.test(handle) || ["reel", "p", "reels", "explore"].includes(handle)) {
    return NextResponse.json({ error: "Valid @handle, TikTok URL, or Instagram URL required" }, { status: 400 });
  }

  const cohort = body.cohort === "broad" ? "broad" : "builder";
  const categoryTag =
    String(body.category_tag || "").trim() ||
    (cohort === "broad" ? "storytime_commentary" : "indie_builder");
  const note = String(body.note || "").trim();

  await ensureSchema();
  const sql = getSql();

  await sql`
    DELETE FROM muted_creators
    WHERE workspace_id = ${sess.id} AND handle = ${handle}
  `;

  const rows = await sql`
    INSERT INTO tracked_creators (workspace_id, handle, cohort, platform, category_tag, note, status, synced_at)
    VALUES (${sess.id}, ${handle}, ${cohort}, ${platform}, ${categoryTag}, ${note}, 'pending', NULL)
    ON CONFLICT (workspace_id, cohort, handle)
    DO UPDATE SET
      platform = EXCLUDED.platform,
      category_tag = EXCLUDED.category_tag,
      note = CASE WHEN EXCLUDED.note <> '' THEN EXCLUDED.note ELSE tracked_creators.note END,
      status = 'pending',
      synced_at = NULL
    RETURNING *
  `;

  return NextResponse.json({ ok: true, creator: rows[0] });
}

export async function PATCH(req: Request) {
  const ws = await resolveIngestWorkspace(req);
  if (!ws) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    workspace_id?: string;
    cohort?: string;
    results?: Array<{ handle: string; status: "synced" | "failed"; note?: string }>;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Always scope to the authenticated workspace; ignore any client-supplied workspace_id.
  const workspaceId = ws.id;
  const cohort = body.cohort === "broad" ? "broad" : "builder";
  const results = Array.isArray(body.results) ? body.results : [];

  await ensureSchema();
  const sql = getSql();

  let updated = 0;
  for (const r of results) {
    const { handle } = parseCreatorInput(String(r.handle || ""));
    if (!handle) continue;
    const st = r.status === "failed" ? "failed" : "synced";
    const note = r.note ? String(r.note).slice(0, 160) : null;
    await sql`
      UPDATE tracked_creators
      SET
        status = ${st},
        synced_at = NOW(),
        note = COALESCE(${note}, note)
      WHERE workspace_id = ${workspaceId} AND cohort = ${cohort} AND handle = ${handle}
    `;
    updated += 1;
  }

  return NextResponse.json({ ok: true, updated });
}
