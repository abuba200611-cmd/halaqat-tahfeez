"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SurfaceCard } from "@/components/ds";
import { useIsChildStudent } from "@/components/use-is-child-student";

/*
  صفحة وجهة رمز الحضور (/student/checkin?t=…): الطالب مسجّل الدخول (بوابة
  الطالب تعرض الدخول قبل هذه الصفحة وتعود إليها)، فنرسل الرمز للخادم الذي
  يتحقق منه ويسجّل الحضور. الرمز يُزال من شريط العنوان بعد القراءة.
*/

type State =
  | { kind: "loading" }
  | { kind: "done"; alreadyRecorded: boolean; statusLabel: string }
  | { kind: "error"; message: string };

export default function StudentCheckinPage() {
  const child = useIsChildStudent();
  const [state, setState] = useState<State>({ kind: "loading" });
  // يُقرأ مرة واحدة ويُحتفظ به (إعادة تشغيل التأثير في الوضع الصارم لا تجد العنوان بعد تنظيفه)
  const tokenRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    if (tokenRef.current === undefined) {
      tokenRef.current = new URLSearchParams(window.location.search).get("t");
      // لا يبقى الرمز بالعنوان/السجل بعد قراءته
      window.history.replaceState(null, "", window.location.pathname);
    }
    const token = tokenRef.current;

    async function run() {
      if (!token) {
        setState({ kind: "error", message: "لا يوجد رمز — امسح الرمز من شاشة معلّمك" });
        return;
      }
      try {
        const res = await fetch("/api/student/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ t: token }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          alreadyRecorded?: boolean;
          statusLabel?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setState({ kind: "error", message: data.error ?? "تعذّر تسجيل الحضور" });
          return;
        }
        setState({ kind: "done", alreadyRecorded: data.alreadyRecorded === true, statusLabel: data.statusLabel ?? "حاضر" });
      } catch {
        if (!cancelled) setState({ kind: "error", message: "تعذّر الاتصال بالخادم — حاول مرة أخرى" });
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className={`mx-auto max-w-md py-8 text-center ${child ? "space-y-6" : "space-y-5"}`}>
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[40px]" : "text-[34px]"}`}>تسجيل الحضور</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>
          رمز الحضور من شاشة معلّمك.
        </p>
      </header>

      {state.kind === "loading" && (
        <SurfaceCard className="px-5 py-8" role="status">
          <p className={`text-muted-foreground ${child ? "text-lg" : "text-sm"}`}>جارٍ تسجيل حضورك…</p>
        </SurfaceCard>
      )}

      {state.kind === "done" && (
        <SurfaceCard role="status" className="space-y-1 bg-success-soft px-5 py-6">
          <p className={`font-bold text-success ${child ? "text-2xl" : "text-lg"}`}>
            {state.alreadyRecorded ? `حضورك مسجّل مسبقاً — ${state.statusLabel}` : "تم تسجيل حضورك"}
          </p>
          <p className={`text-muted-foreground ${child ? "text-base" : "text-sm"}`}>بارك الله فيك.</p>
        </SurfaceCard>
      )}

      {state.kind === "error" && (
        <SurfaceCard role="alert" className="space-y-1 bg-destructive-soft px-5 py-6">
          <p className={`font-semibold text-destructive ${child ? "text-lg" : "text-base"}`}>{state.message}</p>
        </SurfaceCard>
      )}

      {state.kind !== "loading" && (
        <Link
          href="/student"
          className={`ink-press inline-flex items-center justify-center rounded-md bg-primary px-6 font-semibold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            child ? "min-h-14 text-lg" : "min-h-12 text-base"
          }`}
        >
          الرئيسية
        </Link>
      )}
    </div>
  );
}
