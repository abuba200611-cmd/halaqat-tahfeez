"use client";

import { BackButton } from "@/components/back-button";
import { useEffect, useState } from "react";
import { Button, Empty } from "@/components/ui";
import { SurfaceCard } from "@/components/ds";
import { BrandLockup } from "@/components/brand";

// /admin صار بوابة دخول فقط: الاقتراحات قسم داخل لوحة المطوّر بقائمتها الجانبية
export default function AdminPage() {
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    fetch("/api/admin/suggestions")
      .then((res) => {
        if (res.status === 401) setNeedsLogin(true);
        else window.location.replace("/dev/suggestions");
      })
      .catch(() => setNeedsLogin(true));
  }, []);

  if (needsLogin) return <AdminLogin onIn={async () => {}} />;
  return <Empty title="جارٍ التحميل…" />;
}

function AdminLogin({ onIn }: { onIn: () => Promise<void> }) {
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
      });
      if (!res.ok) {
        // نعرض رسالة الخادم كما هي حتى لا يختلط «محاولات كثيرة» بـ«كلمة سر خاطئة»
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "كلمة السر غير صحيحة");
        return;
      }
      // بعد الدخول نفتح لوحة المطوّر نفسها، والاقتراحات قسم داخلها
      window.location.assign("/dev");
      await onIn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <BackButton className="mb-3 self-start" />
      <SurfaceCard className="p-6 shadow-[0_30px_60px_-36px_color-mix(in_srgb,var(--color-primary)_40%,transparent)]">
        <div className="mb-4 flex justify-center">
          <BrandLockup tone="onLight" />
        </div>
        <h1 className="font-display mb-5 text-center text-[28px] font-bold leading-[1.4] pb-[0.3em] sm:text-[34px]">لوحة المطوّر</h1>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-foreground">كلمة السر</span>
            <input
              type="password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="كلمة السر"
              autoFocus
              required
              className="mt-1.5 block h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </label>
          {error && (
            <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-12 w-full text-base">
            {busy ? "لحظة…" : "دخول"}
          </Button>
        </form>
      </SurfaceCard>
    </main>
  );
}
