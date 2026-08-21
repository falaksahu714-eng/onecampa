"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button, Input, Card } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(
    params.get("error") === "inactive" ? "Your account is inactive. Contact the admin." : null
  );
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setErr(error.message);
      setBusy(false);
      return;
    }
    router.replace(params.get("next") || "/finance/dashboard");
    router.refresh();
  }

  return (
    <Card className="w-full max-w-sm p-7">
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-forest text-2xl">🌿</div>
        <div>
          <div className="text-lg font-extrabold text-forest-dark">Forest Finance</div>
          <div className="text-xs text-black/50">Kawardha Forest Division</div>
        </div>
      </div>
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-black/60">Official email</label>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@cgforest.gov.in" autoComplete="username" required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-black/60">Password</label>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </div>
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Signing in…" : "Sign in →"}
        </Button>
      </form>
      <p className="mt-4 text-center text-[11px] text-black/40">
        Accounts are created by the division admin. First login uses a temporary password.
      </p>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-forest-tint p-4">
      <Suspense fallback={<div className="text-forest-dark">Loading…</div>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
