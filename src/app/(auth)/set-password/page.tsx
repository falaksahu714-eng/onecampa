"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setPassword } from "./actions";
import { Button, Input, Card } from "@/components/ui";

export default function SetPasswordPage() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function action(fd: FormData) {
    setBusy(true);
    setMsg(null);
    const res = await setPassword({}, fd);
    if (res.error) {
      setMsg(res.error);
      setBusy(false);
      return;
    }
    router.replace("/finance/dashboard");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-forest-tint p-4">
      <Card className="w-full max-w-sm p-7">
        <h1 className="mb-1 text-lg font-extrabold text-forest-dark">Set a new password</h1>
        <p className="mb-4 text-xs text-black/50">Choose a personal password to replace the temporary one.</p>
        <form action={action} className="space-y-3">
          <Input type="password" name="password" placeholder="New password" required />
          <Input type="password" name="confirm" placeholder="Confirm password" required />
          {msg && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{msg}</div>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save password"}</Button>
        </form>
      </Card>
    </main>
  );
}
