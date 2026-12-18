import { NextResponse } from "next/server";
import { requireUserSession } from "@/lib/auth";
import { ensureSchema, getDeckCounts, getSql, mapCardRow } from "@/lib/db";
import type { CardStatus, SwipeAction } from "@/lib/types";

const ACTION_TO_STATUS: Record<SwipeAction, CardStatus> = {
  save: "saved",
  queue: "queued",
  kill: "killed",
  film: "filmed",
  undo: "inbox",
};

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = decodeURIComponent(rawId);

  let body: { action?: SwipeAction; reason?: string };
  try {
    body = (await req.json()) as { action?: SwipeAction; reason?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action = body.action;
  if (!action || !(action in ACTION_TO_STATUS)) {
    return NextResponse.json({ error: "Invalid swipe action" }, { status: 400 });
  }

  const nextStatus = ACTION_TO_STATUS[action];
  const reason = typeof body.reason === "string" ? body.reason.trim() : null;

  await ensureSchema();
  const sql = getSql();

  const updated =
    action === "undo"
      ? await sql`
          UPDATE cards
          SET status = 'inbox', kill_reason = NULL, decided_at = NULL, updated_at = NOW()
          WHERE id = ${id} AND workspace_id = ${sess.id}
          RETURNING *
        `
      : await sql`
          UPDATE cards
          SET
            status = ${nextStatus},
            kill_reason = ${action === "kill" ? reason : null},
            decided_at = NOW(),
            updated_at = NOW()
          WHERE id = ${id} AND workspace_id = ${sess.id}
          RETURNING *
        `;

  if (!updated.length) {
    return NextResponse.json({ error: "Card not found" }, { status: 404 });
  }

  await sql`
    INSERT INTO swipe_events (workspace_id, card_id, action, reason)
    VALUES (${sess.id}, ${id}, ${action}, ${reason})
  `;

  const counts = await getDeckCounts(sess.id);
  return NextResponse.json({
    card: mapCardRow(updated[0] as Record<string, unknown>),
    counts,
  });
}
