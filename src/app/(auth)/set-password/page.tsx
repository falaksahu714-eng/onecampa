"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button, Input, Card } from "@/components/ui";

export default function SetPasswordPage() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setMsg("Password must be at least 8 characters.");
    if (pw !== pw2) return setMsg("Passwords do not match.");
    setBusy(true);
    setMsg(null);
    const { error } = await createClient().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg(error.message);
    router.replace("/finance/dashboard");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-forest-tint p-4">
      <Card className="w-full max-w-sm p-7">
        <h1 className="mb-1 text-lg font-extrabold text-forest-dark">Set a new password</h1>
        <p className="mb-4 text-xs text-black/50">Choose a personal password to replace the temporary one.</p>
        <form onSubmit={onSubmit} className="space-y-3">
          <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" required />
          <Input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Confirm password" required />
          {msg && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{msg}</div>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save password"}</Button>
        </form>
      </Card>
    </main>
  );
}
