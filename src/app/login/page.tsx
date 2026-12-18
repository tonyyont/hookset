import { redirect } from "next/navigation";
import { LoginView } from "@/components/LoginView";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const session = await getServerSession();
  if (session) {
    redirect("/");
  }

  const params = await searchParams;
  const initialError =
    params.err === "invalid"
      ? "That sign-in link is invalid or expired. Enter your workspace and passcode below."
      : null;

  return <LoginView initialError={initialError} />;
}
