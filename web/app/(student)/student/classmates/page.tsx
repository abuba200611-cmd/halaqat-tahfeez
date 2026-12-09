"use client";

import { useEffect, useState } from "react";
import { EmptyState, Skeleton, SurfaceCard } from "@/components/ds";
import { useStudentNav } from "@/components/student-nav-context";
import { isChildStudent } from "@/lib/student-nav";

/*
  "زملائي في الحلقة" — أسماء طلاب حلقتي فقط، بلا أي بيانات أخرى. إن عطّل
  المعلّم الميزة يردّ الخادم 403 فنعرض رسالة بدل القائمة.
*/

type State = { status: "loading" } | { status: "disabled" } | { status: "error" } | { status: "ok"; names: string[] };

export default function StudentClassmatesPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  const nav = useStudentNav();
  const child = nav ? isChildStudent(nav) : false;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/classmates")
      .then(async (res): Promise<State> => {
        if (res.status === 403 || res.status === 404) return { status: "disabled" };
        if (!res.ok) return { status: "error" };
        const data = (await res.json()) as { classmates?: { name: string }[] };
        return { status: "ok", names: (data.classmates ?? []).map((c) => c.name) };
      })
      .catch((): State => ({ status: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-5">
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[38px]" : "text-[34px]"}`}>زملائي في الحلقة</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>أسماء طلاب حلقتك.</p>
      </header>

      {state.status === "loading" && (
        <div role="status" className="space-y-2">
          <span className="sr-only">جارٍ التحميل…</span>
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      )}
      {state.status === "error" && (
        <SurfaceCard padding="md" className="border-destructive">
          <p role="alert" className={`text-destructive ${child ? "text-base" : "text-sm"}`}>تعذّر تحميل القائمة.</p>
        </SurfaceCard>
      )}
      {state.status === "disabled" && <EmptyState title="عرض زملاء الحلقة غير مفعّل من معلّمك." />}
      {state.status === "ok" &&
        (state.names.length === 0 ? (
          <EmptyState title="لا يوجد طلاب بعد." />
        ) : (
          <SurfaceCard padding="xs">
            <ul className="grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
              {state.names.map((name, index) => (
                <li
                  key={`${index}-${name}`}
                  className={`flex items-center gap-3.5 px-3 sm:border-b sm:border-border sm:last:border-b-0 ${
                    child ? "min-h-[72px] py-3" : "min-h-16 py-2.5"
                  }`}
                >
                  <span
                    className={`tabular flex shrink-0 items-center justify-center bg-accent-soft font-bold text-accent-ink ${
                      child ? "h-14 w-14 rounded-[18px] text-xl" : "h-11 w-11 rounded-[14px] text-base"
                    }`}
                  >
                    {(name || "ط").trim().charAt(0)}
                  </span>
                  <span className={`min-w-0 flex-1 truncate font-semibold text-foreground ${child ? "text-[19px]" : "text-base"}`}>
                    {name}
                  </span>
                </li>
              ))}
            </ul>
          </SurfaceCard>
        ))}
    </div>
  );
}
