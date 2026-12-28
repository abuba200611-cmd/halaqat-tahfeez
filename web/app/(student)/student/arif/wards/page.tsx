"use client";

import { useEffect, useState } from "react";
import { EmptyState, ListRow, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { CheckCircleIcon } from "@/components/icons";
import { TeacherWardForm } from "@/components/teacher-ward-form";
import { todayDateLabel } from "@/lib/today-tasks";
import { MAX_BACKDATE_DAYS } from "@/lib/ward-policy";

/*
  «أوراد الحلقة» لمسؤول الأوراد (009، قرار المالك 2026-12-28): يسجّل ورد زميل نسيه، فيُعتمد فوراً ثم يراجعه المعلّم.
  يرى الأسماء وهل سُجّل اليوم فقط، بلا محتوى أوراد زملائه. الصلاحية تُفحص في الخادم عند كل طلب.
*/

type DutyStudent = { id: string; name: string; state: "none" | "recorded" | "redo" };
type State =
  | { kind: "loading" }
  | { kind: "denied" }
  | { kind: "error" }
  | { kind: "ready"; today: string; date: string; students: DutyStudent[] };

const dayBefore = (iso: string, days: number) => new Date(Date.parse(iso) - days * 86400000).toISOString().slice(0, 10);
const dayLabel = (offset: number, iso: string) => (offset === 0 ? "اليوم" : offset === 1 ? "أمس" : todayDateLabel(iso));

export default function ArifWardsPage() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [date, setDate] = useState("");
  const [reload, setReload] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/student/arif/wards${date ? `?date=${date}` : ""}`)
      .then(async (res): Promise<State> => {
        if (res.status === 403) return { kind: "denied" };
        if (!res.ok) return { kind: "error" };
        return { kind: "ready", ...((await res.json()) as { today: string; date: string; students: DutyStudent[] }) };
      })
      .catch((): State => ({ kind: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [date, reload]);

  const active = state.kind === "ready" ? (state.students.find((s) => s.id === activeId) ?? null) : null;

  const missing = state.kind === "ready" ? state.students.filter((s) => s.state === "none").length : 0;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">أوراد الحلقة</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          سجّل ورد زميلك إذا نسيه. يُعتمد فوراً باسمك، ثم يراجعه المعلّم.
        </p>
      </header>

      {saved && (
        <p role="status" className="rounded-xl bg-success-soft px-3 py-2.5 text-sm font-semibold text-success">
          سُجّل ورد {saved} ✓
        </p>
      )}

      {state.kind === "loading" && (
        <div role="status" className="space-y-3" aria-busy="true">
          <span className="sr-only">جارٍ تحميل الأسماء…</span>
          <Skeleton className="h-14" />
          <Skeleton className="h-64" />
        </div>
      )}
      {state.kind === "denied" && <EmptyState title="ليست لديك صلاحية تسجيل الأوراد. اطلبها من مشرف الحلقة." />}
      {state.kind === "error" && <EmptyState title="تعذّر تحميل القائمة. حدّث الصفحة بعد قليل." />}

      {state.kind === "ready" && active && (
        <SurfaceCard padding="md" className="space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold">{active.name}</h2>
              <p className="text-[13px] text-muted-foreground">{todayDateLabel(state.date)}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveId(null)}
              className="min-h-11 shrink-0 cursor-pointer px-2 text-sm font-semibold text-muted-foreground underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              إغلاق
            </button>
          </div>
          <TeacherWardForm
            key={`${active.id}-${state.date}`}
            mode="officer"
            officerDate={state.date}
            student={active}
            onSaved={() => {
              setSaved(active.name);
              setActiveId(null);
              setReload((n) => n + 1);
            }}
          />
        </SurfaceCard>
      )}

      {state.kind === "ready" && !active && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="يوم الورد">
            {Array.from({ length: MAX_BACKDATE_DAYS + 1 }, (_, offset) => {
              const iso = dayBefore(state.today, offset);
              const on = iso === state.date;
              return (
                <button
                  key={iso}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setSaved(null);
                    setDate(iso);
                  }}
                  className={`min-h-11 cursor-pointer rounded-xl border px-2 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    on ? "border-accent bg-accent-soft text-accent-ink" : "border-border bg-surface text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {dayLabel(offset, iso)}
                </button>
              );
            })}
          </div>

          {state.students.length === 0 ? (
            <EmptyState title="لا يوجد زملاء فعّالون في الحلقة." />
          ) : (
            <section aria-labelledby="arif-wards-title">
              <SectionTitle id="arif-wards-title">
                {missing > 0 ? `بقي ${missing} بلا ورد` : "كل زملائك لهم ورد في هذا اليوم"}
              </SectionTitle>
              <SurfaceCard padding="xs">
                <ul>
                  {state.students.map((s) => (
                    <li key={s.id}>
                      <ListRow
                        onClick={
                          s.state === "none"
                            ? () => {
                                setSaved(null);
                                setActiveId(s.id);
                              }
                            : undefined
                        }
                        done={s.state === "recorded"}
                        icon={
                          s.state === "recorded" ? (
                            <CheckCircleIcon size={22} />
                          ) : (
                            <span className="text-base font-bold">{s.name.trim().charAt(0)}</span>
                          )
                        }
                        title={<span className="block truncate">{s.name}</span>}
                        trailing={
                          s.state === "recorded" ? (
                            <Pill tone="ok">له ورد ✓</Pill>
                          ) : s.state === "redo" ? (
                            <Pill>طلب المعلّم إعادته</Pill>
                          ) : (
                            <span className="shrink-0 text-sm font-semibold text-accent-ink">سجّل ورده</span>
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
              </SurfaceCard>
            </section>
          )}
        </>
      )}
    </div>
  );
}
