"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EmptyState, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { TeacherWardForm } from "@/components/teacher-ward-form";
import type { PersonalWardStatus } from "@/lib/personal-ward";
import { formatWardDate, PersonalWardStatusBadge } from "./status-badge";

/*
  «وردي» (009 US4، FR-035/039): نموذج تسجيل المعلّم لحفظه ومراجعته، وتاريخ أوراده بحالة كل ورد.
  ورده فقط (الخادم يقيّد بالجلسة). ورد «مطلوب إعادة» يُصحَّح بإعادة إدخاله، والمعتمد نهائي.
*/

type Ward = {
  id: number;
  date: string;
  hifz: string | null;
  review: string | null;
  note: string;
  status: PersonalWardStatus;
  reviewNote: string | null;
};
type State = { kind: "loading" } | { kind: "ready"; wards: Ward[] } | { kind: "unavailable" } | { kind: "error" };

export function MyWardPanel() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<Ward | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/my-wards")
      .then(async (res): Promise<State> => {
        if (res.status === 403) return { kind: "unavailable" };
        if (!res.ok) return { kind: "error" };
        const data = (await res.json()) as { wards?: Ward[] };
        return { kind: "ready", wards: data.wards ?? [] };
      })
      .catch((): State => ({ kind: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const onSaved = useCallback(() => {
    setNotice(editing ? "حُفظ التصحيح وأُرسل للمشرف." : "حُفظ وردك وأُرسل للمشرف.");
    setEditing(null);
    setFormKey((k) => k + 1);
    setReload((n) => n + 1);
  }, [editing]);

  if (state.kind === "loading") {
    return (
      <div className="space-y-3" role="status" aria-busy="true">
        <span className="sr-only">جارٍ التحميل…</span>
        <Skeleton className="h-64" />
        <Skeleton className="h-20" />
      </div>
    );
  }
  if (state.kind === "unavailable") {
    return <EmptyState title="وردي متاح للحلقات المستقلة فقط" text="حلقة الجامع تتابع المعلّمين من إدارة الجامع." />;
  }
  if (state.kind === "error") {
    return (
      <EmptyState
        title="تعذّر تحميل وردك."
        action={
          <Button variant="ghost" onClick={() => setReload((n) => n + 1)} className="min-h-11 px-4">
            حاول مرة أخرى
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="my-ward-form-title" ref={formRef}>
        <SectionTitle id="my-ward-form-title">{editing ? "تصحيح الورد" : "سجّل وردك"}</SectionTitle>
        <SurfaceCard padding="md">
          {editing && (
            <div className="mb-4 space-y-2 rounded-xl border border-accent bg-accent-soft p-3.5">
              <p className="text-sm font-semibold text-accent-ink">
                تصحّح ورد {formatWardDate(editing.date)}. أعد إدخال الحفظ والمراجعة كما تريدهما.
              </p>
              {editing.reviewNote && <p className="text-sm text-foreground">ملاحظة المشرف: {editing.reviewNote}</p>}
              <Button variant="ghost" onClick={() => setEditing(null)} className="min-h-11 px-4">
                إلغاء التصحيح
              </Button>
            </div>
          )}
          {notice && (
            <p role="status" className="mb-4 rounded-xl bg-success-soft px-3 py-2.5 text-sm text-success">
              {notice}
            </p>
          )}
          <TeacherWardForm key={`${formKey}-${editing?.id ?? "new"}`} mode="personal" editId={editing?.id} onSaved={onSaved} />
        </SurfaceCard>
      </section>

      <section aria-labelledby="my-ward-history-title">
        <SectionTitle id="my-ward-history-title">أورادي</SectionTitle>
        {state.wards.length === 0 ? (
          <EmptyState title="لم تسجّل وردًا بعد." text="يظهر هنا تاريخ أوراده وحالة كل ورد." />
        ) : (
          <SurfaceCard padding="md">
            <ul className="divide-y divide-border">
              {state.wards.map((ward) => (
                <li key={ward.id} className="space-y-1.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular text-sm font-semibold text-foreground">{formatWardDate(ward.date)}</span>
                    <PersonalWardStatusBadge status={ward.status} />
                  </div>
                  {ward.hifz && <p className="text-sm text-foreground">حفظ: {ward.hifz}</p>}
                  {ward.review && <p className="text-sm text-foreground">مراجعة: {ward.review}</p>}
                  {ward.note && <p className="text-[13px] text-muted-foreground">{ward.note}</p>}
                  {ward.reviewNote && (
                    <p className="text-[13px] text-foreground">
                      <span className="font-semibold">ملاحظة المشرف: </span>
                      {ward.reviewNote}
                    </p>
                  )}
                  {ward.status === "needs_revision" && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setNotice(null);
                        setEditing(ward);
                        formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="min-h-11 px-4"
                    >
                      صحّح هذا الورد
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </SurfaceCard>
        )}
      </section>
    </div>
  );
}
