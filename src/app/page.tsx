import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { ensureSchema, getDeckCounts, getSql, mapCardRow } from "@/lib/db";
import { AuthedWorkspace } from "@/components/AuthedWorkspace";

export const dynamic = "force-dynamic";

export default async function DeckPage() {
  const sess = await getServerSession();
  if (!sess) redirect("/login");

  await ensureSchema();
  const sql = getSql();
  const [rows, counts] = await Promise.all([
    sql`
      SELECT *
      FROM cards
      WHERE workspace_id = ${sess.id} AND status = 'inbox'
      ORDER BY deck_date DESC, CASE WHEN deck_type = 'breakout' THEN 0 ELSE 1 END ASC, rank ASC
      LIMIT 200
    `,
    getDeckCounts(sess.id),
  ]);

  const cards = rows.map((r) => mapCardRow(r as Record<string, unknown>));
  return (
    <AuthedWorkspace
      workspace={sess}
      mode="deck"
      initialCards={cards}
      initialCounts={counts}
    />
  );
}
