"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, INK_PRESS, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { ATTENDANCE_LABEL, ATTENDANCE_STATUSES, type AttendanceStatus } from "@/lib/attendance";
import { todayDateLabel } from "@/lib/today-tasks";

/*
  «حضور الحلقة» للعريف (009 US8): طالب منحه المشرف صلاحية تسجيل الحضور. يرى أسماء طلاب حلقته وحالة اليوم فقط
  (لا أوراد ولا جوالات ولا ملاحظات) ويسجّل واحدة من أربع: حاضر/متأخر/مستأذن/غائب. من سجّله المعلّم أو مسح الرمز مقفول.
  الصلاحية تُفحص عند كل طلب في الخادم؛ سحبها ⇒ 403 فتُخفى القائمة برسالة واضحة.
*/

type Student = { id: string; name: string; status: AttendanceStatus | null; locked: boolean };
type State =
  | { kind: "loading" }
  | { kind: "denied" }
  | { kind: "error" }
  | { kind: "ready"; date: string; students: Student[] };

const TONE: Record<AttendanceStatus, { on: string; off: string }> = {
  present: { on: "border-success bg-success text-on-primary", off: "border-border bg-surface text-foreground hover:bg-success-soft" },
  late: { on: "border-secondary bg-secondary text-on-secondary", off: "border-border bg-surface text-foreground hover:bg-accent-soft" },
  excused: { on: "border-secondary bg-secondary text-on-secondary", off: "border-border bg-surface text-foreground hover:bg-accent-soft" },
  absent: { on: "border-destructive bg-destructive text-on-primary", off: "border-border bg-surface text-foreground hover:bg-destructive-soft" },
};

type PutOutcome = "ok" | "locked" | "denied" | "failed";

async function putStatus(studentId: string, status: AttendanceStatus): Promise<PutOutcome> {
  try {
    const res = await fetch("/api/student/arif/attendance", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, status }),
    });
    if (res.ok) return "ok";
    if (res.status === 403) return "denied";
    if (res.status === 409) return "locked";
    return "failed";
  } catch {
    return "failed";
  }
}

export default function ArifAttendancePage() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/arif/attendance")
      .then(async (res): Promise<State> => {
        if (res.status === 403) return { kind: "denied" };
        if (!res.ok) return { kind: "error" };
        const data = (await res.json()) as { date: string; students: Student[] };
        return { kind: "ready", date: data.date, students: data.students };
      })
      .catch((): State => ({ kind: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const patch = useCallback((id: string, changes: Partial<Student>) => {
    setState((prev) =>
      prev.kind === "ready" ? { ...prev, students: prev.students.map((s) => (s.id === id ? { ...s, ...changes } : s)) } : prev,
    );
  }, []);

  /** تحديث تفاؤلي فوري؛ عند الفشل نعيد الحالة السابقة ونُظهر السبب */
  async function choose(student: Student, status: AttendanceStatus) {
    if (student.locked || student.status === status) return;
    setNotice(null);
    const previous = student.status;
    patch(student.id, { status });
    const outcome = await putStatus(student.id, status);
    if (outcome === "ok") return;
    patch(student.id, { status: previous });
    if (outcome === "denied") setState({ kind: "denied" });
    else if (outcome === "locked") {
      setNotice(`سجّل المعلّم حضور ${student.name} — لا يمكنك تعديله.`);
      setReload((n) => n + 1);
    } else setNotice("تعذّر حفظ آخر تغيير — حاول مرة أخرى.");
  }

  const students = state.kind === "ready" ? state.students : [];
  const unmarked = students.filter((s) => s.status === null).length;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">حضور الحلقة</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {state.kind === "ready" ? todayDateLabel(state.date) : "سجّل حضور زملائك اليوم."}
        </p>
      </header>

      {notice && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          {notice}
        </p>
      )}

      {state.kind === "loading" && (
        <div role="status" className="space-y-3" aria-busy="true">
          <span className="sr-only">جارٍ تحميل الأسماء…</span>
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      )}

      {state.kind === "denied" && <EmptyState title="ليست لديك صلاحية تسجيل الحضور. اطلبها من مشرف الحلقة." />}

      {state.kind === "error" && (
        <SurfaceCard padding="md" className="border-destructive">
          <p role="alert" className="text-sm text-destructive">
            تعذّر تحميل القائمة.
          </p>
        </SurfaceCard>
      )}

      {state.kind === "ready" &&
        (students.length === 0 ? (
          <EmptyState title="لا يوجد طلاب فعّالون في الحلقة." />
        ) : (
          <section aria-labelledby="arif-list-title">
            <SectionTitle id="arif-list-title">{unmarked > 0 ? `بقي ${unmarked} بلا تسجيل` : "اكتمل تسجيل اليوم"}</SectionTitle>
            <SurfaceCard padding="xs">
              <ul>
                {students.map((s) => (
                  <li key={s.id} className="space-y-3 border-border px-3 py-3.5 not-first:border-t">
                    <div className="flex min-h-11 items-center gap-3.5">
                      <span
                        aria-hidden="true"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-base font-bold text-accent-ink"
                      >
                        {s.name.trim().charAt(0)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-base font-semibold leading-tight">{s.name}</span>
                      {s.locked && <Pill>سجّله المعلّم</Pill>}
                    </div>
                    <div className="grid grid-cols-4 gap-2" role="group" aria-label={`حالة ${s.name}`}>
                      {ATTENDANCE_STATUSES.map((status) => (
                        <button
                          key={status}
                          type="button"
                          disabled={s.locked}
                          aria-pressed={s.status === status}
                          onClick={() => void choose(s, status)}
                          className={`${INK_PRESS} min-h-11 cursor-pointer rounded-xl border px-1 py-2 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                            s.status === status ? TONE[status].on : TONE[status].off
                          }`}
                        >
                          {ATTENDANCE_LABEL[status]}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </SurfaceCard>
          </section>
        ))}
    </div>
  );
}
