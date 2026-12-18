import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { ensureSchema, getDeckCounts, getSql, mapCardRow } from "@/lib/db";
import { AuthedWorkspace } from "@/components/AuthedWorkspace";

export const dynamic = "force-dynamic";

export default async function VaultPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const initialStatusFilter = sp.status === "killed" ? "killed" : "all";

  const sess = await getServerSession();
  if (!sess) redirect("/login");

  await ensureSchema();
  const sql = getSql();
  const [rows, counts] = await Promise.all([
    sql`
      SELECT *
      FROM cards
      WHERE workspace_id = ${sess.id} AND status IN ('saved', 'queued', 'filmed', 'killed')
      ORDER BY
        CASE
          WHEN status = 'queued' THEN 0
          WHEN status = 'saved' THEN 1
          WHEN status = 'filmed' THEN 2
          ELSE 3
        END ASC,
        decided_at DESC NULLS LAST,
        deck_date DESC,
        rank ASC
      LIMIT 300
    `,
    getDeckCounts(sess.id),
  ]);

  const cards = rows.map((r) => mapCardRow(r as Record<string, unknown>));
  return (
    <AuthedWorkspace
      workspace={sess}
      mode="vault"
      initialCards={cards}
      initialCounts={counts}
      initialStatusFilter={initialStatusFilter}
    />
  );
}
