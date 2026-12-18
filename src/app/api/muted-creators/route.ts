import { NextResponse } from "next/server";
import { requireUserSession } from "@/lib/auth";
import { ensureSchema, getDeckCounts, getSql } from "@/lib/db";

export async function GET(req: Request) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT workspace_id, handle, cohort, reason, created_at
    FROM muted_creators
    WHERE workspace_id = ${sess.id}
    ORDER BY created_at DESC
  `;
  return NextResponse.json({ muted_creators: rows });
}

export async function POST(req: Request) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { handle?: string; cohort?: string; reason?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const handle = String(body.handle || "").replace(/^@/, "").trim().toLowerCase();
  if (!handle) {
    return NextResponse.json({ error: "handle is required" }, { status: 400 });
  }

  const cohort = String(body.cohort || "all");
  const reason = String(body.reason || "Muted from deck");

  await ensureSchema();
  const sql = getSql();

  await sql`
    INSERT INTO muted_creators (workspace_id, handle, cohort, reason)
    VALUES (${sess.id}, ${handle}, ${cohort}, ${reason})
    ON CONFLICT (workspace_id, handle)
    DO UPDATE SET reason = EXCLUDED.reason
  `;

  const killedRows = await sql`
    UPDATE cards
    SET status = 'killed', kill_reason = 'muted_creator', decided_at = NOW(), updated_at = NOW()
    WHERE workspace_id = ${sess.id}
      AND LOWER(COALESCE(handle, '')) = ${handle}
      AND status = 'inbox'
    RETURNING id
  `;

  for (const r of killedRows) {
    await sql`
      INSERT INTO swipe_events (workspace_id, card_id, action, reason)
      VALUES (${sess.id}, ${String(r.id)}, 'kill', 'muted_creator')
    `;
  }

  const counts = await getDeckCounts(sess.id);
  return NextResponse.json({
    ok: true,
    handle,
    auto_killed_count: killedRows.length,
    counts,
  });
}
