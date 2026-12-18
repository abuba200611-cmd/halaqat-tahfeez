"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

/*
  شريط «التسجيل العام صار مفتوحاً» (009 FR-108، SC-029): يظهر مرة واحدة لكل مشرف حلقة مستقلة التسجيل عندها مفتوح،
  مع زر إغلاق بضغطة واحدة، ورابط «مميزات حلقتي»، وإخفاء («فهمت») لا يتكرر بعده. الخادم هو الحَكَم (المفتاح من /api/teacher/notices).
*/

const KEY = "open_registration_v1";

export function OpenRegistrationNotice() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/teacher/notices")
      .then(async (res) => {
        if (!res.ok || !alive) return;
        const data = (await res.json()) as { notices?: { key: string }[] };
        if (alive && data.notices?.some((n) => n.key === KEY)) setShow(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  async function dismiss(): Promise<boolean> {
    const res = await fetch("/api/teacher/notices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: KEY }),
    }).catch(() => null);
    return res?.ok === true;
  }

  async function acknowledge() {
    setBusy(true);
    setError(null);
    if (await dismiss()) setShow(false);
    else setError("تعذّر الحفظ، حاول مرة أخرى.");
    setBusy(false);
  }

  async function closeRegistration() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/halaqah/features", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "registration", enabled: false }),
      });
      if (!res.ok) {
        setError("تعذّر إغلاق التسجيل، حاول مرة أخرى.");
        return;
      }
      await dismiss();
      setShow(false);
    } catch {
      setError("تعذّر الاتصال بالخادم.");
    } finally {
      setBusy(false);
    }
  }

  if (!show) return null;

  return (
    <section
      role="region"
      aria-label="تنبيه التسجيل العام"
      className="mb-4 rounded-[20px] border border-border bg-accent-soft p-4 text-foreground"
    >
      <p className="text-sm font-semibold leading-6">التسجيل العام لحلقتك صار مفتوحاً</p>
      <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
        فُعّلت مميزات جديدة لحلقتك، ومنها رابط تسجيل عام يستقبل الطلبات. لا أحد يصير طالباً حتى تقبله أنت. تقدر تغلقه في أي وقت.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="danger" onClick={closeRegistration} disabled={busy} className="min-h-11 px-4">
          إغلاق التسجيل
        </Button>
        <Link
          href="/features"
          className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          مميزات حلقتي
        </Link>
        <Link
          href="/students/requests"
          className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          طلبات التسجيل
        </Link>
        <Button variant="ghost" onClick={acknowledge} disabled={busy} className="min-h-11 px-4">
          فهمت
        </Button>
      </div>
    </section>
  );
}
