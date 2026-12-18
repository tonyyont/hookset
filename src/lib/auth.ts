import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { ensureSchema, getSql, getWorkspaceById, mapWorkspaceRow } from "./db";
import type { WorkspaceInfo } from "./types";

export const DEFAULT_WORKSPACE_ID = "tony";
export const SESSION_COOKIE_NAME = "hookset_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 days

interface SessionPayload extends WorkspaceInfo {
  exp: number;
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function getSessionSecret(): string {
  const explicit = process.env.HOOKSET_SESSION_SECRET;
  if (explicit && explicit.trim().length > 0) {
    return explicit.trim();
  }
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl && dbUrl.trim().length > 0) {
    return createHash("sha256")
      .update(`hookset-session-secret:${dbUrl.trim()}`)
      .digest("hex");
  }
  throw new Error("HOOKSET_SESSION_SECRET or DATABASE_URL must be configured");
}

function signPayload(payloadB64: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSessionToken(ws: WorkspaceInfo): string {
  const payload: SessionPayload = {
    id: ws.id,
    slug: ws.slug,
    display_name: ws.display_name,
    accent_color: ws.accent_color || "#C4006A",
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): WorkspaceInfo | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  let expectedSig: string;
  try {
    expectedSig = signPayload(payloadB64);
  } catch {
    return null;
  }
  if (!safeEqual(sigB64, expectedSig)) return null;

  try {
    const raw = Buffer.from(payloadB64, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as Partial<SessionPayload>;
    if (
      typeof parsed.id !== "string" ||
      !parsed.id ||
      typeof parsed.slug !== "string" ||
      !parsed.slug ||
      typeof parsed.display_name !== "string" ||
      !parsed.display_name ||
      typeof parsed.accent_color !== "string" ||
      !parsed.accent_color ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: parsed.id,
      slug: parsed.slug,
      display_name: parsed.display_name,
      accent_color: parsed.accent_color,
    };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(token: string) {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function clearSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}

function readCookieFromRequest(req: Request | NextRequest, name: string): string | null {
  if ("cookies" in req && typeof req.cookies?.get === "function") {
    return req.cookies.get(name)?.value || null;
  }
  const header = req.headers.get("cookie") || "";
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const value = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

function readBearerToken(req: Request | NextRequest): string | null {
  const auth = req.headers.get("authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  const token = auth.slice(7).trim();
  return token || null;
}

export async function getServerSession(): Promise<WorkspaceInfo | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function resolveIngestWorkspace(
  req: Request | NextRequest,
): Promise<WorkspaceInfo | null> {
  const token = readBearerToken(req);
  if (!token) return null;

  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, slug, display_name, accent_color, ingest_token
    FROM workspaces
  `;

  for (const row of rows) {
    const storedToken = String(row.ingest_token || "");
    if (storedToken && safeEqual(token, storedToken)) {
      return mapWorkspaceRow(row as Record<string, unknown>);
    }
  }

  const envToken = process.env.HOOKSET_INGEST_TOKEN;
  if (envToken && safeEqual(token, envToken)) {
    return getWorkspaceById(DEFAULT_WORKSPACE_ID);
  }

  return null;
}

export async function requireUserSession(
  req: Request | NextRequest,
): Promise<WorkspaceInfo | null> {
  const cookieToken = readCookieFromRequest(req, SESSION_COOKIE_NAME);
  const fromCookie = verifySessionToken(cookieToken);
  if (fromCookie) return fromCookie;

  return resolveIngestWorkspace(req);
}

export async function verifyIngestBearer(req: Request | NextRequest): Promise<boolean> {
  const ws = await resolveIngestWorkspace(req);
  return ws !== null;
}
