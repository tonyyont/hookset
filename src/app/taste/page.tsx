import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { getDeckCounts } from "@/lib/db";
import { computeTasteProfile } from "@/lib/taste";
import { AuthedWorkspace } from "@/components/AuthedWorkspace";

export const dynamic = "force-dynamic";

export default async function TastePage() {
  const sess = await getServerSession();
  if (!sess) redirect("/login");

  const [profile, counts] = await Promise.all([
    computeTasteProfile(sess.id, "all"),
    getDeckCounts(sess.id),
  ]);

  return (
    <AuthedWorkspace
      workspace={sess}
      mode="taste"
      initialProfile={profile}
      initialCounts={counts}
    />
  );
}
