import { redirect } from "next/navigation";
import { getSession, isExec } from "@/lib/auth";

export default async function Home() {
  const session = await getSession();
  // CAMPA executives land on their all-division view; everyone else on the finance dashboard.
  if (session && isExec(session.role)) redirect("/exec/dashboard");
  redirect("/finance/dashboard");
}
