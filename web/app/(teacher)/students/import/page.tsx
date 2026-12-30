"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EmptyState, Skeleton } from "@/components/ds";
import { FeatureGate } from "@/components/features/feature-gate";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { ImportPanel } from "@/components/enrollment/import-panel";

/** استيراد المعلّم لطلاب حلقته من Excel/CSV — الحلقة من جلسته حصراً (الخادم يتجاهل أي حلقة بالملف) */
export default function TeacherImportPage() {
  return (
    <FeatureGate feature="student_import" fallback={<EmptyState title="استيراد الطلاب مُعطَّل من مميزات الحلقة." />}>
      <TeacherImportContent />
    </FeatureGate>
  );
}

function TeacherImportContent() {
  const { hasMosque } = useTeacherNav();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/import")
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { enabled?: boolean } | null) => {
        if (!cancelled) setEnabled(d?.enabled === true);
      })
      .catch(() => {
        if (!cancelled) setEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (enabled === null) {
    return (
      <div className="space-y-5" role="status" aria-busy="true">
        <span className="sr-only">جارٍ التحميل…</span>
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-56" />
      </div>
    );
  }
  if (!enabled) {
    return <EmptyState title={hasMosque ? "استيراد الطلاب غير مفعّل لجامع حلقتك." : "استيراد الطلاب غير متاح لحلقتك حالياً."} />;
  }

  return (
    <div className="space-y-5 lg:space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">إضافة طلاب دفعة واحدة</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">من تطبيق حلقات آخر، أو ملف Excel، أو قائمة أسماء.</p>
        </div>
        <Link href="/students" className="inline-flex min-h-11 shrink-0 items-center text-[13px] font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          رجوع للطلاب
        </Link>
      </header>
      <ImportPanel endpoint="/api/teacher/import" templateUrl="/api/teacher/import/template" showHalaqah={false} />
    </div>
  );
}
