import { NextResponse } from "next/server";
import { requireUserSession } from "@/lib/auth";
import { ensureSchema, getDeckCounts, getSql, mapCardRow } from "@/lib/db";

export async function GET(req: Request) {
  const sess = await requireUserSession(req);
  if (!sess) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const view = url.searchParams.get("view") || "inbox"; // inbox | vault | all
  const cohort = url.searchParams.get("cohort") || "all"; // builder | broad | all
  const deckType = url.searchParams.get("deck_type") || "all"; // breakout | daily | all
  const status = url.searchParams.get("status") || "all"; // saved | queued | filmed | all
  const category = url.searchParams.get("category") || "all";
  const style = url.searchParams.get("style") || "all";
  const q = (url.searchParams.get("q") || "").trim();

  await ensureSchema();
  const sql = getSql();

  const clauses: string[] = ["workspace_id = $1"];
  const params: unknown[] = [sess.id];

  const push = (val: unknown): string => {
    params.push(val);
    return `$${params.length}`;
  };

  if (view === "inbox") {
    clauses.push("status = 'inbox'");
  } else if (view === "vault") {
    if (status === "saved" || status === "queued" || status === "filmed") {
      clauses.push(`status = ${push(status)}`);
    } else {
      clauses.push("status IN ('saved', 'queued', 'filmed')");
    }
  } else if (status !== "all") {
    clauses.push(`status = ${push(status)}`);
  }

  if (cohort === "builder" || cohort === "broad") {
    clauses.push(`cohort = ${push(cohort)}`);
  }

  if (deckType === "breakout" || deckType === "daily") {
    clauses.push(`deck_type = ${push(deckType)}`);
  }

  if (category && category !== "all") {
    clauses.push(`hook_category = ${push(category)}`);
  }

  if (style && style !== "all") {
    clauses.push(`style = ${push(style)}`);
  }

  if (q) {
    const like = `%${q}%`;
    const p = push(like);
    clauses.push(
      `(headline ILIKE ${p} OR COALESCE(subhead, '') ILIKE ${p} OR COALESCE(handle, '') ILIKE ${p} OR COALESCE(artifact_ref, '') ILIKE ${p} OR COALESCE(user_note, '') ILIKE ${p})`,
    );
  }

  const orderSql =
    view === "vault"
      ? "CASE WHEN status = 'queued' THEN 0 WHEN status = 'saved' THEN 1 ELSE 2 END ASC, decided_at DESC NULLS LAST, deck_date DESC, rank ASC"
      : "deck_date DESC, CASE WHEN deck_type = 'breakout' THEN 0 ELSE 1 END ASC, rank ASC";

  const query = `
    SELECT *
    FROM cards
    WHERE ${clauses.join(" AND ")}
    ORDER BY ${orderSql}
    LIMIT 200
  `;

  const [rows, counts] = await Promise.all([
    sql.query(query, params),
    getDeckCounts(sess.id),
  ]);

  return NextResponse.json({
    cards: rows.map((r) => mapCardRow(r as Record<string, unknown>)),
    counts,
  });
}
