"use client";

import { BackButton } from "@/components/back-button";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/mosque/ui";
import { SurfaceCard } from "@/components/ds";
import { BrandLockup } from "@/components/brand";

export default function JoinPage() {
  const params = useParams<{ mosqueId: string }>();
  const mosqueId = Number(params.mosqueId);

  const [mosqueName, setMosqueName] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [level, setLevel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);

  useEffect(() => {
    fetch(`/api/mosques/${mosqueId}/public`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { name?: string } | null) => {
        if (d?.name) setMosqueName(d.name);
        else setNotFound(true);
      })
      .catch(() => setNotFound(true));
  }, [mosqueId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mosqueId, name, phone, birthYear: birthYear.trim() || null, level: level || null }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; waitlisted?: boolean };
      if (!res.ok) {
        setError(data.error ?? "تعذّر التسجيل");
        return;
      }
      setWaitlisted(data.waitlisted === true);
      setDone(true);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10 text-center">
        <BackButton force href="/welcome" className="mb-4 self-start" />
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2 text-sm text-destructive">رابط التسجيل غير صحيح.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <BackButton className="mb-3 self-start" />
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" />
      </div>
      <h1 className="font-display mb-1 text-center text-[28px] font-bold leading-[1.4] pb-[0.3em] text-foreground sm:text-[34px]">تسجيل طالب جديد</h1>
      {mosqueName && (
        <p className="mb-5 text-center text-sm text-muted-foreground">
          تسجّل بـ<span className="font-semibold text-foreground"> {mosqueName}</span>
        </p>
      )}

      <SurfaceCard className="p-6 shadow-[0_30px_60px_-36px_color-mix(in_srgb,var(--color-primary)_40%,transparent)]">
        {done ? (
          <p role="status" className="rounded-xl bg-success-soft px-3 py-3 text-center text-sm leading-7 text-success">
            {waitlisted
              ? "تم استلام تسجيلك ✓ الحلقات ممتلئة حالياً وأُضفت لقائمة الانتظار، وراح يتواصلون معك عند توفّر مقعد."
              : "تم استلام تسجيلك ✓ راح يتواصلون معك بعد ما يوزّعونك على حلقة."}
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-foreground">الاسم</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="اسمك الكامل"
                required
                className="mt-1.5 block h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-foreground">رقم الجوال</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="05xxxxxxxx"
                type="tel"
                className="mt-1.5 block h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-foreground">سنة الميلاد (اختياري)</span>
              <input
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder="2014"
                inputMode="numeric"
                maxLength={4}
                className="mt-1.5 block h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-foreground">المستوى (اختياري)</span>
              <select value={level} onChange={(e) => setLevel(e.target.value)} className="mt-1.5 block h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <option value="">غير محدد</option>
                <option value="beginner">مبتدئ</option>
                <option value="intermediate">متوسط</option>
                <option value="advanced">متقدم</option>
              </select>
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || !mosqueName} className="h-12 w-full text-base">
              {busy ? "لحظة…" : "تسجيل"}
            </Button>
          </form>
        )}
      </SurfaceCard>
    </main>
  );
}
