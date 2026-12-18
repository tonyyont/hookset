import { NextResponse } from "next/server";
import { createSessionToken, safeEqual, sessionCookieOptions } from "@/lib/auth";
import { ensureSchema, getSql, mapWorkspaceRow } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token: rawToken } = await context.params;
  const token = decodeURIComponent(rawToken || "").trim();
  const invalidRedirect = NextResponse.redirect(new URL("/login?err=invalid", req.url), 302);

  if (!token) {
    return invalidRedirect;
  }

  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, slug, display_name, accent_color, magic_token
    FROM workspaces
  `;

  const match = rows.find((row) => {
    const stored = String(row.magic_token || "");
    return stored.length > 0 && safeEqual(token, stored);
  });

  if (!match) {
    return invalidRedirect;
  }

  const ws = mapWorkspaceRow(match as Record<string, unknown>);
  const sessionToken = createSessionToken(ws);
  const res = NextResponse.redirect(new URL("/", req.url), 302);
  res.cookies.set(sessionCookieOptions(sessionToken));
  return res;
}
