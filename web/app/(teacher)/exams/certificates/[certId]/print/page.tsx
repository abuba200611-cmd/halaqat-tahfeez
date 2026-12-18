"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { CERTIFICATE_KIND_LABELS, hijriDateLabel } from "@/lib/mosque/exams";

/*
  شهادة إنجاز الحلقة المستقلة قابلة للطباعة A4 (009 US5، قرار T002-ب): الاسم الرئيسي هو الطالب، وسطر الجهة
  «اسم الحلقة — أسماء المشرفين» لقطة وقت الإصدار، ثم التاريخ الهجري/الميلادي والتوقيع ورمز التحقق.
  تُقرأ من GET /api/halaqah-certificates/[certId] (بلا بوابة ميزة/جامع — تعمل قبل وبعد الانضمام). زر الطباعة خارج الورقة (no-print).
*/

type Certificate = {
  id: number;
  code: string;
  holderName: string;
  issuerLine: string;
  title: string;
  issuedAt: string;
  revokedAt: string | null;
  payload: Record<string, string>;
};

export default function HalaqahCertificatePrintPage() {
  const { certId } = useParams<{ certId: string }>();
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [status, setStatus] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/halaqah-certificates/${certId}`)
      .then(async (res) => ({ ok: res.ok, status: res.status, body: res.ok ? await res.json() : null }))
      .then((outcome) => {
        if (cancelled) return;
        setCertificate(outcome.ok ? ((outcome.body?.certificate as Certificate | undefined) ?? null) : null);
        setStatus(outcome.status);
      })
      .catch(() => {
        if (!cancelled) setStatus(0);
      });
    return () => {
      cancelled = true;
    };
  }, [certId]);

  if (certificate === null) {
    return (
      <main className="flex min-h-dvh flex-1 items-center justify-center px-4">
        <p className="text-sm text-muted-foreground" role="status">
          {status === null ? "جارٍ التحميل…" : status === 401 ? "سجّل دخولك أولاً." : status === 404 ? "الشهادة غير موجودة." : "تعذّر التحميل."}
        </p>
      </main>
    );
  }

  const halaqahName = certificate.payload.halaqahName;
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center gap-4 bg-muted px-4 py-6">
      <div className="no-print flex w-full max-w-[210mm] items-center justify-between">
        <BackButton />
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-11 cursor-pointer rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary hover:opacity-90"
        >
          طباعة الشهادة
        </button>
      </div>

      {certificate.revokedAt && (
        <p role="alert" className="no-print w-full max-w-[210mm] rounded-xl bg-accent-soft px-4 py-2 text-sm text-accent-ink">
          هذه الشهادة مسحوبة — طباعتها لا تعيدها صالحة، وصفحة التحقق تظهر مسحوبة.
        </p>
      )}

      <article
        dir="rtl"
        className="print-block force-light flex w-full max-w-[210mm] flex-col items-center justify-between gap-6 border-[6px] border-double border-foreground bg-white p-6 text-center shadow-sm sm:p-10"
        style={{ aspectRatio: "210 / 297" }}
      >
        <header className="flex flex-col items-center space-y-1">
          <p className="text-[10px] text-muted-foreground">أثر</p>
          {halaqahName && <h1 className="font-display text-2xl font-bold text-foreground">{halaqahName}</h1>}
        </header>

        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">{CERTIFICATE_KIND_LABELS.student_exam}</h2>
          <div className="mx-auto h-1 w-40 rounded bg-secondary" />
          <p className="text-base text-stone-700">يشهد المشرف بأن الطالب:</p>
          <p className="font-display text-3xl font-bold text-foreground sm:text-4xl">{certificate.holderName}</p>
          <p className="max-w-prose text-lg leading-relaxed text-stone-800">{certificate.title}</p>
          {certificate.payload.typeName && <p className="text-sm text-stone-600">في {certificate.payload.typeName}</p>}
        </div>

        <div className="w-full space-y-6">
          <p className="tabular text-sm text-stone-600">
            بتاريخ {hijriDateLabel(certificate.issuedAt)}، الموافق {certificate.issuedAt}م
          </p>
          <div className="flex items-end justify-between text-sm text-stone-700">
            <div className="flex-1 space-y-8 px-2">
              <p>{certificate.issuerLine}</p>
              <p className="border-t border-stone-400 pt-1 text-xs text-stone-400">التوقيع</p>
            </div>
            <div className="flex-1 space-y-8 px-2">
              <p>الختم</p>
              <p className="border-t border-stone-400 pt-1 text-xs text-stone-400"> </p>
            </div>
          </div>
          <p className="text-xs text-stone-400">للتحقق من صلاحية هذه الشهادة: رمزها {certificate.code} عبر صفحة التحقق العامة</p>
        </div>
      </article>
    </main>
  );
}
