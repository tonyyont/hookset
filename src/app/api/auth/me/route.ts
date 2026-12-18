import { NextResponse } from "next/server";
import { requireUserSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const workspace = await requireUserSession(req);
  if (!workspace) {
    return NextResponse.json({ authenticated: false, error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true, workspace });
}
