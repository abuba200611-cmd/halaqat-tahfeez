"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandLockup } from "@/components/brand";
import { SurfaceCard } from "@/components/ds";
import { Button } from "@/components/mosque/ui";
import { HALAQAH_FULL_MESSAGE } from "@/lib/halaqah-capacity";

/*
  نموذج التسجيل العام لحلقة مستقلة (009 US5، FR-045). عامّ بلا جلسة: يعرض اسم الحلقة فقط، ولا يُنشئ طالباً
  (طلب بانتظار قبول المشرف). حقل «website» فخّ مخفي للروبوتات. إقرار الخصوصية إلزامي.
*/

const INPUT =
  "mt-1.5 block h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

type View = { kind: "loading" } | { kind: "closed" } | { kind: "full" } | { kind: "open"; halaqahName: string } | { kind: "done" };

export function PublicRegistrationForm({ code }: { code: string }) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [level, setLevel] = useState("");
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/public/halaqah-registration?code=${encodeURIComponent(code)}`)
      .then(async (res) => {
        if (!alive) return;
        const data = (res.ok ? await res.json() : null) as { halaqahName?: string; full?: boolean } | null;
        if (data?.full) return setView({ kind: "full" });
        setView(data?.halaqahName ? { kind: "open", halaqahName: data.halaqahName } : { kind: "closed" });
      })
      .catch(() => alive && setView({ kind: "closed" }));
    return () => {
      alive = false;
    };
  }, [code]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/public/halaqah-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name,
          phone,
          birthYear: birthYear.trim() || null,
          level: level || null,
          privacyConsent: consent,
          website: trap,
        }),
      });
      if (res.status === 404) return setView({ kind: "closed" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return setError(data.error ?? "تعذّر التسجيل");
      setView({ kind: "done" });
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" />
      </div>
      <h1 className="font-display mb-1 pb-[0.3em] text-center text-[28px] font-bold leading-[1.4] text-foreground sm:text-[34px]">
        تسجيل طالب جديد
      </h1>
      {view.kind === "open" && (
        <p className="mb-5 text-center text-sm text-muted-foreground">
          تسجّل في<span className="font-semibold text-foreground"> {view.halaqahName}</span>
        </p>
      )}

      <SurfaceCard className="p-6">
        {view.kind === "loading" && (
          <p role="status" className="py-6 text-center text-sm text-muted-foreground">
            لحظة…
          </p>
        )}
        {view.kind === "closed" && (
          <p role="status" className="rounded-xl bg-muted px-3 py-4 text-center text-sm leading-7 text-foreground">
            التسجيل مغلق حالياً. تواصل مع مشرف الحلقة.
          </p>
        )}
        {view.kind === "full" && (
          <p role="status" className="rounded-xl bg-muted px-3 py-4 text-center text-sm leading-7 text-foreground">
            {HALAQAH_FULL_MESSAGE}
          </p>
        )}
        {view.kind === "done" && (
          <p role="status" className="rounded-xl bg-success-soft px-3 py-3 text-center text-sm leading-7 text-success">
            تم استلام طلبك ✓ ينتظر قبول مشرف الحلقة، وسيتواصلون معك.
          </p>
        )}
        {view.kind === "open" && (
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-foreground">الاسم</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم الطالب الكامل" required maxLength={100} autoComplete="off" className={INPUT} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-foreground">رقم الجوال (اختياري)</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05xxxxxxxx" type="tel" maxLength={30} autoComplete="off" className={INPUT} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-foreground">سنة الميلاد (اختياري)</span>
              <input value={birthYear} onChange={(e) => setBirthYear(e.target.value)} placeholder="2014" inputMode="numeric" maxLength={4} className={INPUT} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-foreground">المستوى (اختياري)</span>
              <select value={level} onChange={(e) => setLevel(e.target.value)} className={INPUT}>
                <option value="">غير محدد</option>
                <option value="beginner">مبتدئ</option>
                <option value="intermediate">متوسط</option>
                <option value="advanced">متقدم</option>
              </select>
            </label>
            {/* فخّ للروبوتات: مخفي عن البشر وقارئات الشاشة */}
            <div aria-hidden="true" className="absolute -start-[9999px] h-0 w-0 overflow-hidden">
              <label>
                الموقع
                <input value={trap} onChange={(e) => setTrap(e.target.value)} tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <label className="flex min-h-11 items-start gap-3">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                required
                className="mt-1 size-5 shrink-0 accent-[var(--color-primary)]"
              />
              <span className="text-sm leading-6 text-foreground">
                أوافق على{" "}
                <Link href="/privacy" target="_blank" className="font-semibold text-primary underline">
                  سياسة الخصوصية
                </Link>{" "}
                وعلى حفظ هذه البيانات لمراجعة الطلب فقط.
              </span>
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || !consent} className="h-12 w-full text-base">
              {busy ? "لحظة…" : "إرسال الطلب"}
            </Button>
          </form>
        )}
      </SurfaceCard>
    </main>
  );
}
