import { NextResponse } from "next/server";
import { requireUserSession } from "@/lib/auth";
import { computeTasteProfile } from "@/lib/taste";

export async function GET(req: Request) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const cohort = url.searchParams.get("cohort") || "all";
  const profile = await computeTasteProfile(sess.id, cohort, sess);
  return NextResponse.json(profile);
}
