"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeftIcon } from "@/components/icons";
import { EmptyState, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { SUGGESTION_REASON_LABEL, type Suggestion } from "@/lib/case-study";
import type { CaseSummary } from "@/lib/case-db";

type CasesData = { today: string; cases: CaseSummary[]; suggestions: Suggestion[] };

const dateOnly = (iso: string) => iso.slice(0, 10);

function CaseRow({ c }: { c: CaseSummary }) {
  return (
    <li className="border-border not-first:border-t">
      <Link
        href={`/cases/${c.id}`}
        className="ink-row flex min-h-16 items-center gap-3.5 rounded-2xl px-3 py-2.5 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-base font-bold text-accent-ink"
        >
          {c.studentName.trim().charAt(0)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold leading-tight">{c.studentName}</span>
          <span className="tabular mt-0.5 block text-[13px] text-muted-foreground">
            فُتحت {dateOnly(c.openedAt)}
            {c.closedAt ? ` · أُغلقت ${dateOnly(c.closedAt)}` : ""}
          </span>
        </span>
        <span className="tabular hidden shrink-0 text-xs text-muted-foreground sm:block">
          {c.lastActionDate ? `آخر إجراء: ${c.lastActionDate}` : "لا إجراءات بعد"}
        </span>
        <span className="shrink-0 text-muted-foreground" aria-hidden="true">
          <ChevronLeftIcon size={18} />
        </span>
      </Link>
    </li>
  );
}

export default function CasesPage() {
  const router = useRouter();
  const [data, setData] = useState<CasesData | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [opening, setOpening] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/cases")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((d: CasesData) => {
        if (cancelled) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const refresh = useCallback(() => setReload((n) => n + 1), []);

  async function openCase(studentId: string) {
    setOpening(studentId);
    setNotice(null);
    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: number; caseId?: number; error?: string };
      if (res.ok && body.id) {
        router.push(`/cases/${body.id}`);
        return;
      }
      setNotice(body.error ?? "تعذّر فتح الحالة");
      refresh();
    } catch {
      setNotice("تعذّر فتح الحالة");
    } finally {
      setOpening(null);
    }
  }

  const open = data?.cases.filter((c) => c.status === "open") ?? [];
  const closed = data?.cases.filter((c) => c.status === "closed") ?? [];
  const openPaging = useShowMore(open.length);
  const suggestionsPaging = useShowMore(data?.suggestions.length ?? 0);
  const closedPaging = useShowMore(closed.length);

  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">طلاب يحتاجون متابعة</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">خاصة بمعلّمي الحلقة فقط — لا تظهر للطلاب ولا لأولياء الأمور.</p>
      </header>

      {notice && <p role="status" className="rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent-ink">{notice}</p>}

      {failed && !data ? (
        <EmptyState title="تعذّر تحميل الحالات." />
      ) : !data ? (
        <div className="space-y-3" aria-busy="true" aria-label="جارٍ التحميل">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <>
          <section aria-labelledby="cases-open-title">
            <SectionTitle id="cases-open-title">الحالات المفتوحة ({open.length})</SectionTitle>
            {open.length === 0 ? (
              <EmptyState title="لا حالات مفتوحة." />
            ) : (
              <SurfaceCard padding="xs">
                <ul>
                  {open.slice(0, openPaging.visible).map((c) => (
                    <CaseRow key={c.id} c={c} />
                  ))}
                </ul>
                <ShowMoreButton remaining={openPaging.remaining} onClick={openPaging.more} />
              </SurfaceCard>
            )}
          </section>

          <section aria-labelledby="cases-suggested-title">
            <SectionTitle id="cases-suggested-title">طلاب مقترح فتح حالة لهم ({data.suggestions.length})</SectionTitle>
            {data.suggestions.length === 0 ? (
              <EmptyState title="لا طلاب مرشَّحون حالياً." />
            ) : (
              <SurfaceCard padding="xs">
                <ul>
                  {data.suggestions.slice(0, suggestionsPaging.visible).map((s) => (
                    <li
                      key={s.studentId}
                      className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-border px-3 py-3 not-first:border-t"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="text-base font-semibold leading-tight">{s.name}</div>
                        <div className="flex flex-wrap gap-1.5">
                          {s.reasons.map((r) => (
                            <Pill key={r}>{SUGGESTION_REASON_LABEL[r]}</Pill>
                          ))}
                        </div>
                      </div>
                      <Button
                        onClick={() => openCase(s.studentId)}
                        disabled={opening === s.studentId}
                        className="min-h-11 rounded-xl px-4"
                      >
                        {opening === s.studentId ? "جارٍ الفتح…" : "بدء متابعة الطالب"}
                      </Button>
                    </li>
                  ))}
                </ul>
                <ShowMoreButton remaining={suggestionsPaging.remaining} onClick={suggestionsPaging.more} />
              </SurfaceCard>
            )}
          </section>

          {closed.length > 0 && (
            <details className="group">
              <summary className="min-h-11 cursor-pointer py-2 text-[15px] font-semibold text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                الحالات المغلقة ({closed.length})
              </summary>
              <SurfaceCard padding="xs" className="mt-2">
                <ul>
                  {closed.slice(0, closedPaging.visible).map((c) => (
                    <CaseRow key={c.id} c={c} />
                  ))}
                </ul>
                <ShowMoreButton remaining={closedPaging.remaining} onClick={closedPaging.more} />
              </SurfaceCard>
            </details>
          )}
        </>
      )}
    </div>
  );
}
