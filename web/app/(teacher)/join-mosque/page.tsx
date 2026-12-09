"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { EmptyState, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { mosqueLabel } from "@/lib/mosque-name";

/*
  يفتحه المعلّم من رابط يشاركه مدير الجامع. يقع تحت (teacher) فيمرّ بـAuthGate:
  غير المسجّل يرى شاشة الدخول بنفس الرابط، وبعد الدخول تظهر هذي الصفحة مباشرة.
*/
export default function JoinMosquePage() {
  return (
    <Suspense>
      <JoinMosque />
    </Suspense>
  );
}

type Preview = { role: "supervisor" | "assistant"; halaqahName: string; mosqueName?: string; city?: string };

function JoinMosque() {
  const code = useSearchParams().get("code")?.trim() ?? "";
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [done, setDone] = useState<{ mosqueName: string; alreadyJoined: boolean } | null>(null);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    fetch(`/api/teacher/join-mosque?code=${encodeURIComponent(code)}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as Preview & { error?: string };
        if (cancelled) return;
        if (!res.ok) setLoadError(data.error ?? "تعذّر فتح رابط الانضمام");
        else setPreview(data);
      })
      .catch(() => {
        if (!cancelled) setLoadError("تعذّر الاتصال، حاول لاحقاً");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  async function join() {
    setBusy(true);
    setJoinError(null);
    try {
      const res = await fetch("/api/teacher/join-mosque", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        mosqueName?: string;
        alreadyJoined?: boolean;
      };
      if (!res.ok) {
        setJoinError(data.error ?? "تعذّر الانضمام");
        return;
      }
      setDone({ mosqueName: data.mosqueName ?? preview?.mosqueName ?? "", alreadyJoined: data.alreadyJoined === true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الانضمام لجامع</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">رابط الانضمام الذي وصلك من مدير الجامع.</p>
      </header>
      {renderBody()}
    </div>
  );

  function renderBody() {
    if (!code) return <EmptyState title="رابط الانضمام ناقص — اطلب الرابط من مدير الجامع." />;
    if (loading) {
      return (
        <div role="status">
          <Skeleton className="h-40" />
          <span className="sr-only">جارٍ فتح الرابط…</span>
        </div>
      );
    }
    if (loadError) return <EmptyState title={loadError} />;
    if (!preview) return null;

    if (preview.role !== "supervisor") {
      return (
        <SurfaceCard padding="md" className="text-center">
          <p className="text-sm">اطلب من مشرف الحلقة أن يفتح هذا الرابط وينضم بحلقته.</p>
        </SurfaceCard>
      );
    }

    if (done) {
      return (
        <SurfaceCard padding="md" className="text-center">
          <p role="status" className="font-semibold text-success">
            {done.alreadyJoined ? `حلقتك مضافة سابقاً إلى ${mosqueLabel(done.mosqueName)}` : `تمت إضافة حلقتك إلى ${mosqueLabel(done.mosqueName)}`}
          </p>
        </SurfaceCard>
      );
    }

    return (
      <SurfaceCard padding="md" className="space-y-4">
        <h2 className="text-lg font-bold leading-snug">
          انضمام حلقتك «{preview.halaqahName}» إلى «{mosqueLabel(preview.mosqueName)}»
          {preview.city ? ` — ${preview.city}` : ""}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          بعد الانضمام يرى مدير الجامع إحصائيات حلقتك (عدد الطلاب النشطين والمحفوظ والإتقان) وقائمة طلابك بأسمائهم.
        </p>
        <Button onClick={join} disabled={busy} className="min-h-11 rounded-xl px-6">
          {busy ? "لحظة…" : "انضم"}
        </Button>
        {joinError && <p role="alert" className="text-sm text-destructive">{joinError}</p>}
      </SurfaceCard>
    );
  }
}
