import { NextResponse } from "next/server";
import { createSessionToken, sessionCookieOptions } from "@/lib/auth";
import { ensureSchema, getSql, mapWorkspaceRow } from "@/lib/db";

export async function POST(req: Request) {
  let body: { workspace?: string };
  try {
    body = (await req.json()) as { workspace?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const workspaceSlug = String(body.workspace || "").trim().toLowerCase();

  if (!workspaceSlug) {
    return NextResponse.json(
      { error: "Workspace is required" },
      { status: 400 },
    );
  }

  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, slug, display_name, accent_color
    FROM workspaces
    WHERE LOWER(slug) = LOWER(${workspaceSlug})
    LIMIT 1
  `;

  if (!rows.length) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const ws = mapWorkspaceRow(rows[0] as Record<string, unknown>);
  const token = createSessionToken(ws);
  const res = NextResponse.json({ ok: true, workspace: ws });
  res.cookies.set(sessionCookieOptions(token));
  return res;
}
