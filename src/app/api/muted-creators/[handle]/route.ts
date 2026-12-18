import { NextResponse } from "next/server";
import { requireUserSession } from "@/lib/auth";
import { ensureSchema, getSql } from "@/lib/db";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ handle: string }> },
) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { handle: rawHandle } = await context.params;
  const handle = decodeURIComponent(rawHandle).replace(/^@/, "").trim().toLowerCase();

  await ensureSchema();
  const sql = getSql();
  await sql`
    DELETE FROM muted_creators
    WHERE workspace_id = ${sess.id} AND handle = ${handle}
  `;

  return NextResponse.json({ ok: true, handle });
}
