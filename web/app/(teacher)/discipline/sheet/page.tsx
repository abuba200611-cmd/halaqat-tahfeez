"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EmptyState, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { hijriMonthOfISO, monthLabel, shiftMonthKey } from "@/lib/hijri";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { sheetToCsv } from "@/lib/discipline";
import type { MonthlySheetData } from "@/lib/discipline-db";
import { mosqueLabel } from "@/lib/mosque-name";

/*
  A2 — كشف المتابعة الشهري للحلقة: حضور/غياب/استئذان، صفحات الحفظ
  والمراجعة، تقدّم الخطة، الاختبارات (إن وُجدت)، وأحداث الانضباط —
  لكل طالب. قابل للطباعة (A4) وللتصدير CSV، ويسلّمه المعلّم لإدارة الجامع.
*/

type SheetResponse = { sheet: MonthlySheetData; halaqahName: string; mosqueName: string };

const STATUS_LABEL: Record<MonthlySheetData["status"], string> = {
  draft: "مسوّدة",
  submitted: "مُسلَّم للإدارة",
  reviewed: "مراجَع",
};
const STATUS_PILL: Record<MonthlySheetData["status"], string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-accent-soft text-accent-ink",
  reviewed: "bg-success-soft text-success",
};

const PLAN_STATUS_LABEL: Record<string, string> = {
  ahead: "متقدّم",
  on_track: "على المسار",
  behind: "متأخر",
};

export default function TeacherSheetPage() {
  const [month, setMonth] = useState(() => hijriMonthOfISO(riyadhTodayISO()));
  const [data, setData] = useState<SheetResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    fetch(`/api/discipline/sheet?month=${encodeURIComponent(month)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((d: SheetResponse) => {
        if (!cancelled) {
          setData(d);
          setNotes(d.sheet.notes ?? "");
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  useEffect(() => load(), [load]);

  async function action(kind: "submit" | "reopen") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/discipline/sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, action: kind, notes: notes.trim() || undefined }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(d.error ?? "تعذّر التنفيذ");
        return;
      }
      load();
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  function downloadCsv() {
    if (!data) return;
    const header = [
      "الطالب",
      "حاضر",
      "متأخر",
      "مستأذن",
      "غائب",
      "غير مسجَّل",
      "صفحات حفظ",
      "صفحات مراجعة",
      "مستهدف حفظ",
      "مستهدف مراجعة",
      "نسبة الخطة",
      "الاختبارات",
      "أحداث انضباط",
    ];
    const rows = data.sheet.students.map((s) => [
      s.name,
      s.attendance.present,
      s.attendance.late,
      s.attendance.excused,
      s.attendance.absent,
      s.attendance.unmarked,
      s.hifzPages,
      s.reviewPages,
      s.plan?.hifzTarget ?? "",
      s.plan?.reviewTarget ?? "",
      s.plan?.overallPct !== null && s.plan?.overallPct !== undefined ? `${s.plan.overallPct}%` : "",
      s.examsPassed ?? "",
      s.disciplineEvents,
    ]);
    // BOM حتى تفتح العربية سليمة في Excel
    const blob = new Blob([`\uFEFF${sheetToCsv(header, rows)}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `كشف-المتابعة-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const label = useMemo(() => monthLabel(month), [month]);

  if (failed) {
    return (
      <EmptyState
        title="تعذّر تحميل الكشف — الانضباط غير مفعّل لحلقتك؟"
        action={
          <Link
            href="/discipline"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            العودة للانضباط
          </Link>
        }
      />
    );
  }
  if (!data) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="جارٍ التحميل">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-24" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  const sheet = data.sheet;
  const prev = shiftMonthKey(month, -1);
  const next = shiftMonthKey(month, 1);

  return (
    <div className="space-y-5">
      <div className="space-y-5 print:hidden">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">كشف المتابعة الشهري</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {data.mosqueName ? `${data.mosqueName} — ` : ""}{data.halaqahName} · {label}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              className="min-h-11 min-w-11 rounded-xl"
              onClick={() => prev && setMonth(prev)}
              disabled={!prev}
              aria-label="الشهر السابق"
            >
              ←
            </Button>
            <span className="min-w-32 text-center text-sm font-semibold">{label}</span>
            <Button
              variant="ghost"
              className="min-h-11 min-w-11 rounded-xl"
              onClick={() => next && setMonth(next)}
              disabled={!next}
              aria-label="الشهر التالي"
            >
              →
            </Button>
          </div>
        </header>

        <section aria-labelledby="sheet-actions-title">
          <SectionTitle id="sheet-actions-title">حالة الكشف والإجراءات</SectionTitle>
          <SurfaceCard padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`tabular shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_PILL[sheet.status]}`}
              >
                {STATUS_LABEL[sheet.status]}
              </span>
              <Button variant="ghost" className="min-h-11 rounded-xl px-4" onClick={() => window.print()}>
                طباعة
              </Button>
              <Button variant="ghost" className="min-h-11 rounded-xl px-4" onClick={downloadCsv}>
                تنزيل ملف Excel
              </Button>
              {sheet.status !== "reviewed" && (
                <>
                  <Button className="min-h-11 rounded-xl px-5" onClick={() => action("submit")} disabled={busy}>
                    {sheet.status === "draft" ? "إرسال الكشف لإدارة الجامع" : "إرساله مرة أخرى"}
                  </Button>
                  {sheet.status === "submitted" && (
                    <Button
                      variant="ghost"
                      className="min-h-11 rounded-xl px-4"
                      onClick={() => action("reopen")}
                      disabled={busy}
                    >
                      إرجاعه للتعديل
                    </Button>
                  )}
                </>
              )}
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
                {error}
              </p>
            )}

            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-muted-foreground">
                ملاحظات تُسلَّم مع الكشف (اختياري)
              </span>
              <textarea
                value={notes}
                maxLength={500}
                rows={2}
                disabled={sheet.status === "reviewed"}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-[88px] w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
            </label>
          </SurfaceCard>
        </section>
      </div>

      <section aria-labelledby="sheet-table-title">
        <div className="print:hidden">
          <SectionTitle id="sheet-table-title">كشف الطلاب</SectionTitle>
        </div>
        <SheetTable sheet={sheet} label={label} halaqahName={data.halaqahName} mosqueName={data.mosqueName} />
      </section>
    </div>
  );
}

/** الجدول نفسه يظهر على الشاشة وفي الطباعة (A4 RTL) */
function SheetTable({
  sheet,
  label,
  halaqahName,
  mosqueName,
}: {
  sheet: MonthlySheetData;
  label: string;
  halaqahName: string;
  mosqueName: string;
}) {
  return (
    <div className="overflow-x-auto rounded-[20px] border border-border bg-surface print:rounded-none print:border-0">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
        }
      `}</style>
      <div className="hidden p-4 text-center print:block">
        <p className="font-naskh text-xl font-bold">{mosqueName ? mosqueLabel(mosqueName) : halaqahName}</p>
        <p className="text-sm">
          كشف المتابعة الشهري — حلقة {halaqahName} — {label}
        </p>
      </div>
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-border bg-muted text-right">
            <th className="px-2 py-2 font-semibold">الطالب</th>
            <th className="px-2 py-2 font-semibold">حاضر</th>
            <th className="px-2 py-2 font-semibold">متأخر</th>
            <th className="px-2 py-2 font-semibold">مستأذن</th>
            <th className="px-2 py-2 font-semibold">غائب</th>
            <th className="px-2 py-2 font-semibold">حفظ</th>
            <th className="px-2 py-2 font-semibold">مراجعة</th>
            <th className="px-2 py-2 font-semibold">الخطة</th>
            {sheet.examsAvailable && <th className="px-2 py-2 font-semibold">اختبارات</th>}
            <th className="px-2 py-2 font-semibold">انضباط</th>
          </tr>
        </thead>
        <tbody>
          {sheet.students.length === 0 ? (
            <tr>
              <td colSpan={sheet.examsAvailable ? 10 : 9} className="px-2 py-6 text-center text-muted-foreground">
                لا طلاب في الحلقة.
              </td>
            </tr>
          ) : (
            sheet.students.map((s) => (
              <tr key={s.studentId} className="border-b border-border/60 text-right">
                <td className="px-2 py-1.5">
                  {s.name}
                  {!s.active && <span className="text-xs text-muted-foreground"> (غير فعّال)</span>}
                </td>
                <td className="tabular px-2 py-1.5">{s.attendance.present}</td>
                <td className="tabular px-2 py-1.5">{s.attendance.late}</td>
                <td className="tabular px-2 py-1.5">{s.attendance.excused}</td>
                <td className="tabular px-2 py-1.5 font-semibold text-destructive">{s.attendance.absent}</td>
                <td className="tabular px-2 py-1.5">{s.hifzPages}</td>
                <td className="tabular px-2 py-1.5">{s.reviewPages}</td>
                <td className="px-2 py-1.5">
                  {s.plan ? (
                    <span className="tabular">
                      {s.plan.overallPct !== null ? `${s.plan.overallPct}%` : "—"}
                      {s.plan.status && <span className="text-xs text-muted-foreground"> ({PLAN_STATUS_LABEL[s.plan.status] ?? s.plan.status})</span>}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">بلا خطة</span>
                  )}
                </td>
                {sheet.examsAvailable && <td className="tabular px-2 py-1.5">{s.examsPassed ?? "—"}</td>}
                <td className="tabular px-2 py-1.5">{s.disciplineEvents}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
