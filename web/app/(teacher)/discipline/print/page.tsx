"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { EmptyState, Skeleton } from "@/components/ds";
import { Button } from "@/components/ui";
import { DisciplineDoc } from "@/components/discipline-doc";
import { DISCIPLINE_NOTE_MAX, DOC_KIND_LABEL, docKindsForEvent, type DisciplineDocKind } from "@/lib/discipline";
import type { DisciplineConfig, DisciplineEventKind } from "@/lib/discipline";
import type { DisciplineEventRow } from "@/lib/discipline-db";

/*
  A2 — طباعة مستند انضباط (إنذار/تعهد/استدعاء) من سجل المعلّم:
  /discipline/print?event=<id>&doc=<warning|pledge|summons> — صفحة A4 RTL
  بترويسة الجامع وخانات التوقيع.
*/

type DisciplineData = {
  config: DisciplineConfig;
  mosqueName: string;
  halaqahName: string;
  events: DisciplineEventRow[];
};

const DOC_KINDS: DisciplineDocKind[] = ["warning", "pledge", "summons"];

export default function PrintPage() {
  return (
    <Suspense>
      <PrintDoc />
    </Suspense>
  );
}

function PrintDoc() {
  const params = useSearchParams();
  const eventId = Number(params.get("event"));
  const docParam = params.get("doc");
  const docKind = (DOC_KINDS as string[]).includes(docParam ?? "") ? (docParam as DisciplineDocKind) : null;

  const [data, setData] = useState<DisciplineData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/discipline")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((d: DisciplineData) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return <EmptyState title="تعذّر تحميل المستند." />;
  if (!data) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="جارٍ التحميل">
        <Skeleton className="h-12" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const event = data.events.find((e) => e.id === eventId);
  if (!event || !docKind) return <EmptyState title="المستند غير موجود." />;
  if (!docKindsForEvent(event.kind as DisciplineEventKind, event.level).includes(docKind)) {
    return <EmptyState title="هذا المستند غير متاح لهذا الحدث." />;
  }

  return (
    <div className="space-y-5">
      <header className="discipline-doc-print-hidden flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/discipline"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            ← العودة للانضباط
          </Link>
          <p className="text-[13px] text-muted-foreground">معاينة المستند قبل الطباعة</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-muted-foreground">{DOC_KIND_LABEL[docKind]}</span>
          <Button className="min-h-11 rounded-xl px-5" onClick={() => window.print()}>
            طباعة
          </Button>
        </div>
      </header>

      <DisciplineDoc
        doc={{
          mosqueName: data.mosqueName,
          halaqahName: data.halaqahName,
          studentName: event.studentName,
          docKind,
          eventDate: event.createdAt.slice(0, 10),
          reason: event.reason.slice(0, DISCIPLINE_NOTE_MAX * 2),
        }}
      />
    </div>
  );
}
