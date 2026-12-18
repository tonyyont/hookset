import { NextResponse } from "next/server";
import { createSessionToken, safeEqual, sessionCookieOptions } from "@/lib/auth";
import { ensureSchema, getSql, mapWorkspaceRow } from "@/lib/db";

export async function POST(req: Request) {
  let body: { workspace?: string; passcode?: string };
  try {
    body = (await req.json()) as { workspace?: string; passcode?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const workspaceSlug = String(body.workspace || "").trim().toLowerCase();
  const passcode = String(body.passcode || "").trim();

  if (!workspaceSlug || !passcode) {
    return NextResponse.json(
      { error: "Workspace and passcode are required" },
      { status: 400 },
    );
  }

  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, slug, display_name, accent_color, passcode
    FROM workspaces
    WHERE LOWER(slug) = LOWER(${workspaceSlug})
    LIMIT 1
  `;

  if (!rows.length) {
    return NextResponse.json({ error: "Invalid workspace or passcode" }, { status: 401 });
  }

  const storedPasscode = String(rows[0].passcode || "");
  if (!storedPasscode || !safeEqual(passcode, storedPasscode)) {
    return NextResponse.json({ error: "Invalid workspace or passcode" }, { status: 401 });
  }

  const ws = mapWorkspaceRow(rows[0] as Record<string, unknown>);
  const token = createSessionToken(ws);
  const res = NextResponse.json({ ok: true, workspace: ws });
  res.cookies.set(sessionCookieOptions(token));
  return res;
}
