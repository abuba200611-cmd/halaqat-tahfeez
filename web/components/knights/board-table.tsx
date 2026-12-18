"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, ChevronLeftIcon } from "@/components/icons";
import { EmptyState, SurfaceCard, Skeleton } from "@/components/ds";
import { addDays, previousPeriod } from "@/lib/knights/periods";

/*
  لوحة المتميزين (FR-120، FR-123، FR-126، SC-032): أسبوع/شهر، فرز بأي عمود (الافتراضي الدرجة)، ونفس البيانات
  جدول على الشاشات العريضة وبطاقات على الجوال (بلا تمرير أفقي). الأرقام الأربعة معاً: الدرجة، نسبة الحضور،
  مرات التأخر، انتظام التسميع. الحضور لا يدخل في الدرجة. «لا بيانات» بدل صفر مضلِّل.
  للمشرف والمعلّم فقط؛ أي رفض من الخادم (ميزة مطفأة/حلقة جامع) يُعرض كرسالة لا كبيانات.
*/

export type BoardRowData = {
  studentId: string;
  name: string;
  score: number;
  hifzPages: number;
  reviewPages: number;
  activeDays: number;
  attendanceRate: number | null;
  lateCount: number;
  recitationRegularity: number | null;
};

type BoardData = {
  periodStart: string;
  periodEnd: string;
  classDays: number;
  rows: BoardRowData[];
  empty: boolean;
};

export type SortKey = "name" | "score" | "attendanceRate" | "lateCount" | "recitationRegularity";
export type SortDir = "asc" | "desc";
export type Sort = { key: SortKey; dir: SortDir };

export const DEFAULT_SORT: Sort = { key: "score", dir: "desc" };

export const COLUMN_LABEL: Record<SortKey, string> = {
  name: "الطالب",
  score: "الدرجة",
  attendanceRate: "نسبة الحضور",
  lateCount: "مرات التأخر",
  recitationRegularity: "انتظام التسميع",
};

const SORT_KEYS = Object.keys(COLUMN_LABEL) as SortKey[];

/** الفرز في العميل: اللاقيم (null) دائماً في الآخر مهما كان الاتجاه، والتعادل بالاسم فتبقى النتيجة ثابتة */
export function sortRows(rows: BoardRowData[], sort: Sort): BoardRowData[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === "name") return sign * a.name.localeCompare(b.name, "ar") || a.studentId.localeCompare(b.studentId);
    const av = a[sort.key];
    const bv = b[sort.key];
    if (av === null && bv === null) return a.name.localeCompare(b.name, "ar");
    if (av === null) return 1;
    if (bv === null) return -1;
    return sign * (av - bv) || a.name.localeCompare(b.name, "ar") || a.studentId.localeCompare(b.studentId);
  });
}

/** أول نقرة على عمود جديد: الاسم تصاعدي والأرقام تنازلي؛ نقرة ثانية تعكس الاتجاه */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "name" ? "asc" : "desc" };
}

const num = (n: number) => n.toLocaleString("en");
const NO_DATA = "لا بيانات";

function Percent({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-muted-foreground">{NO_DATA}</span>;
  return <span className="tabular font-semibold">{num(value)}%</span>;
}

function SortHeader({ column, sort, onSort }: { column: SortKey; sort: Sort; onSort: (key: SortKey) => void }) {
  const active = sort.key === column;
  const Arrow = sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      className="px-3 py-1 text-start font-medium"
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
          active ? "text-accent-ink" : "text-muted-foreground"
        }`}
      >
        {COLUMN_LABEL[column]}
        {active && <Arrow size={14} aria-hidden="true" />}
      </button>
    </th>
  );
}

/** جدول للشاشات العريضة */
function RowsTable({ rows, sort, onSort }: { rows: BoardRowData[]; sort: Sort; onSort: (key: SortKey) => void }) {
  return (
    <SurfaceCard className="hidden overflow-hidden sm:block">
      <table className="w-full text-sm">
        <caption className="sr-only">لوحة المتميزين: الدرجة ونسبة الحضور ومرات التأخر وانتظام التسميع لكل طالب</caption>
        <thead className="border-b border-border text-[13px]">
          <tr>
            {SORT_KEYS.map((key) => (
              <SortHeader key={key} column={key} sort={sort} onSort={onSort} />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.studentId} className="border-border not-first:border-t">
              <th scope="row" className="px-3 py-3 text-start font-semibold">
                <span className="block truncate">{row.name}</span>
                <small className="tabular block text-xs font-normal text-muted-foreground">
                  حفظ {num(row.hifzPages)} · مراجعة {num(row.reviewPages)}
                </small>
              </th>
              <td className="tabular px-3 py-3 text-base font-bold">{num(row.score)}</td>
              <td className="px-3 py-3">
                <Percent value={row.attendanceRate} />
              </td>
              <td className="tabular px-3 py-3 font-semibold">{num(row.lateCount)}</td>
              <td className="px-3 py-3">
                <Percent value={row.recitationRegularity} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </SurfaceCard>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

/** بطاقات للجوال: كل طالب بطاقة بالأرقام الأربعة */
function RowsCards({ rows }: { rows: BoardRowData[] }) {
  return (
    <ul className="space-y-3 sm:hidden">
      {rows.map((row, index) => (
        <li key={row.studentId}>
          <SurfaceCard className="p-4">
            <div className="flex items-baseline gap-2">
              <span aria-hidden="true" className="tabular w-6 shrink-0 text-sm text-muted-foreground">
                {num(index + 1)}
              </span>
              <p className="min-w-0 flex-1 truncate text-base font-semibold">{row.name}</p>
            </div>
            <p className="tabular mt-0.5 text-xs text-muted-foreground">
              حفظ {num(row.hifzPages)} · مراجعة {num(row.reviewPages)}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-border pt-3 text-sm">
              <Stat label={COLUMN_LABEL.score}>
                <span className="tabular text-lg font-bold">{num(row.score)}</span>
              </Stat>
              <Stat label={COLUMN_LABEL.attendanceRate}>
                <Percent value={row.attendanceRate} />
              </Stat>
              <Stat label={COLUMN_LABEL.lateCount}>
                <span className="tabular font-semibold">{num(row.lateCount)}</span>
              </Stat>
              <Stat label={COLUMN_LABEL.recitationRegularity}>
                <Percent value={row.recitationRegularity} />
              </Stat>
            </dl>
          </SurfaceCard>
        </li>
      ))}
    </ul>
  );
}

type Kind = "week" | "month";
const KIND_LABEL: Record<Kind, string> = { week: "أسبوع", month: "شهر" };

export function KnightsBoard() {
  const [kind, setKind] = useState<Kind>("week");
  const [start, setStart] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  const [board, setBoard] = useState<BoardData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "denied" | "error">("loading");
  // بداية الفترة الحالية لكل نوع (تُعرف من أول رد بلا start) كي لا نتجاوز الحاضر
  const [currentStart, setCurrentStart] = useState<Partial<Record<Kind, string>>>({});

  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({ period: kind });
    if (start) query.set("start", start);
    fetch(`/api/halaqah/knights/board?${query}`)
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 409) return setState("denied");
        if (!r.ok) return setState("error");
        const data = (await r.json()) as BoardData;
        if (cancelled) return;
        if (!start) setCurrentStart((c) => ({ ...c, [kind]: data.periodStart }));
        setBoard(data);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [kind, start]);

  const go = (nextKind: Kind, nextStart: string | null) => {
    setState("loading");
    setKind(nextKind);
    setStart(nextStart);
  };

  const atCurrent = !start || (board !== null && board.periodStart === currentStart[kind]);
  const sorted = board ? sortRows(board.rows, sort) : [];

  return (
    <div className="space-y-4">
      <div role="group" aria-label="نوع الفترة" className="grid grid-cols-2 gap-2">
        {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => kind !== k && go(k, null)}
            className={`ink-press min-h-11 cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              kind === k ? "border-accent bg-accent-soft text-accent-ink" : "border-border bg-surface text-foreground hover:bg-muted"
            }`}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>

      {board && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="الفترة السابقة"
            onClick={() => go(kind, previousPeriod({ kind, start: board.periodStart, end: board.periodEnd }).start)}
            className="ink-press flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronLeftIcon size={18} aria-hidden="true" className="rotate-180" />
          </button>
          <p className="tabular min-w-0 flex-1 text-center text-sm font-medium" aria-live="polite">
            {board.periodStart} — {board.periodEnd}
          </p>
          <button
            type="button"
            aria-label="الفترة التالية"
            disabled={atCurrent}
            onClick={() => go(kind, addDays(board.periodEnd, 1))}
            className="ink-press flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeftIcon size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {state === "loading" && <Skeleton className="h-56" />}

      {state === "denied" && (
        <EmptyState
          title="لوحة المتميزين غير متاحة"
          text="الميزة غير مفعّلة لحلقتك أو ليست ضمن صلاحياتك. بياناتك محفوظة كما هي."
          action={
            <Link href="/more" className="inline-flex min-h-11 items-center text-sm font-medium text-accent-ink">
              العودة إلى «المزيد»
            </Link>
          }
        />
      )}

      {state === "error" && <EmptyState title="تعذّر تحميل اللوحة" text="تحقّق من الاتصال ثم أعد المحاولة." />}

      {state === "ready" && board && (board.empty || board.rows.length === 0) && (
        <EmptyState title="لا بيانات لهذه الفترة" text="لا حضور مسجَّل ولا ورد معتمد في هذه الفترة بعد." />
      )}

      {state === "ready" && board && !board.empty && board.rows.length > 0 && (
        <>
          <div className="sm:hidden">
            <label htmlFor="knights-sort" className="text-xs text-muted-foreground">
              الترتيب حسب
            </label>
            <div className="mt-1 flex gap-2">
              <select
                id="knights-sort"
                value={sort.key}
                onChange={(e) => setSort(nextSort(DEFAULT_SORT.key === e.target.value ? { key: "name", dir: "asc" } : DEFAULT_SORT, e.target.value as SortKey))}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {SORT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {COLUMN_LABEL[key]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSort({ key: sort.key, dir: sort.dir === "asc" ? "desc" : "asc" })}
                aria-label={sort.dir === "asc" ? "الاتجاه تصاعدي، اضغط للتنازلي" : "الاتجاه تنازلي، اضغط للتصاعدي"}
                className="ink-press flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {sort.dir === "asc" ? <ArrowUpIcon size={18} aria-hidden="true" /> : <ArrowDownIcon size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <RowsTable rows={sorted} sort={sort} onSort={(key) => setSort((s) => nextSort(s, key))} />
          <RowsCards rows={sorted} />

          <SurfaceCard className="space-y-1.5 p-4 text-xs leading-relaxed text-muted-foreground">
            <p>
              <strong className="font-semibold text-foreground">الدرجة</strong> = صفحات الحفظ المعتمدة + صفحات المراجعة المعتمدة (بالأوزان
              الحالية). الحضور لا يدخل في الدرجة.
            </p>
            <p>
              <strong className="font-semibold text-foreground">نسبة الحضور</strong> = (حاضر + متأخر) ÷ الأيام المحسوبة. يوم المستأذن يُحسب
              يوماً لكنه لا يُعدّ حاضراً ولا غائباً.
            </p>
            <p>
              <strong className="font-semibold text-foreground">مرات التأخر</strong> = عدد أيام «متأخر» في الفترة.{" "}
              <strong className="font-semibold text-foreground">انتظام التسميع</strong> = أيام الورد المعتمد ÷ أيام انعقاد الحلقة ({num(board.classDays)} يوماً).
            </p>
          </SurfaceCard>
        </>
      )}
    </div>
  );
}
