import { NextResponse } from "next/server";
import { requireUserSession } from "@/lib/auth";
import { ensureSchema, getDeckCounts, getSql, mapCardRow } from "@/lib/db";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: rawId } = await context.params;
  const id = decodeURIComponent(rawId);

  let body: {
    user_note?: string;
    tags?: string[];
    status?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  await ensureSchema();
  const sql = getSql();

  const existing = await sql`
    SELECT * FROM cards WHERE id = ${id} AND workspace_id = ${sess.id} LIMIT 1
  `;
  if (!existing.length) {
    return NextResponse.json({ error: "Card not found" }, { status: 404 });
  }

  const nextNote = typeof body.user_note === "string" ? body.user_note : String(existing[0].user_note || "");
  const nextTags = Array.isArray(body.tags)
    ? JSON.stringify(body.tags.map((t) => String(t).trim()).filter(Boolean))
    : JSON.stringify(existing[0].tags_json || []);

  const allowedStatuses = new Set(["inbox", "saved", "queued", "filmed", "killed"]);
  const nextStatus =
    typeof body.status === "string" && allowedStatuses.has(body.status)
      ? body.status
      : String(existing[0].status);

  const updated = await sql`
    UPDATE cards
    SET
      user_note = ${nextNote},
      tags_json = ${nextTags}::jsonb,
      status = ${nextStatus},
      decided_at = CASE WHEN ${nextStatus} = 'inbox' THEN NULL ELSE COALESCE(decided_at, NOW()) END,
      updated_at = NOW()
    WHERE id = ${id} AND workspace_id = ${sess.id}
    RETURNING *
  `;

  const counts = await getDeckCounts(sess.id);
  return NextResponse.json({
    card: mapCardRow(updated[0] as Record<string, unknown>),
    counts,
  });
}
