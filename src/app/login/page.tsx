import { redirect } from "next/navigation";
import { LoginView } from "@/components/LoginView";
import { getServerSession } from "@/lib/auth";
import { listWorkspaces } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; switch?: string }>;
}) {
  const params = await searchParams;
  const session = await getServerSession();
  if (session && params.switch !== "1") {
    redirect("/");
  }

  const workspaces = await listWorkspaces();
  const initialError =
    params.err === "invalid"
      ? "That link is invalid or expired. Choose your desk below."
      : null;

  return (
    <LoginView
      workspaces={workspaces}
      currentWorkspaceId={session?.id ?? null}
      initialError={initialError}
    />
  );
}
