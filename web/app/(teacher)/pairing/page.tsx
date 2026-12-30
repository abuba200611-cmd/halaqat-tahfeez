"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui";
import { EmptyState, Pill, SectionTitle, Skeleton, StatCard, SurfaceCard } from "@/components/ds";
import { ShuffleIcon } from "@/components/icons";
import type { AttendanceStatus } from "@/lib/attendance";
import { DEFAULT_SETTINGS, generatePairs, pageCount, studentJuzes } from "@/lib/pairing";
import { juzLabel } from "@/lib/quran";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import type { SavedScheduleDay, SavedScheduleInfo, SavedScheduleRecord } from "@/lib/schedule";
import { useStudents } from "@/lib/store";
import { resolveTodayPairs, type TodayPairsResult } from "@/lib/today-pairing";
import type { PairingResult, PairingSettings, Student } from "@/lib/types";

/** هيكل تحميل مشترك للصفحة — الكلمة لقارئ الشاشة تبقى كما كانت */
function PairingLoading({ label }: { label: string }) {
  return (
    <div className="space-y-5" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-14 w-2/3" />
      <Skeleton className="h-40" />
      <Skeleton className="h-56" />
    </div>
  );
}

/** مؤشّر الزوج: اسمان تفصل بينهما أيقونة تبديل وكلمة «مع» لقارئ الشاشة */
function PairNames({ a, b, large = false }: { a: string; b: string; large?: boolean }) {
  return (
    <span className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold leading-snug ${large ? "text-xl font-bold" : "text-base"}`}>
      <span className="break-words">{a}</span>
      <span className="inline-flex shrink-0 items-center text-accent-ink" aria-hidden="true">
        <ShuffleIcon size={large ? 18 : 16} />
      </span>
      <span className="sr-only">مع</span>
      <span className="break-words">{b}</span>
    </span>
  );
}

/** رقم الزوج في دائرة التمييز */
function PairIndex({ n }: { n: number }) {
  return (
    <span className="tabular flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent-ink">
      {n}
    </span>
  );
}

/**
 * ?today=1 ⇒ وضع «اليوم» (003 US1): ترتيب فوري من حضور اليوم بلا أي كتابة للقاعدة.
 * بلا المعامل تبقى الصفحة الكاملة كما كانت حرفياً.
 */
export default function PairingPage() {
  return (
    <Suspense fallback={<PairingLoading label="جارٍ التحميل…" />}>
      <PairingSwitch />
    </Suspense>
  );
}

function PairingSwitch() {
  const today = useSearchParams().get("today") === "1";
  return today ? <TodayPairing /> : <ClassicPairing />;
}

function ClassicPairing() {
  const { students, loading } = useStudents();
  const [settings, setSettings] = useState<PairingSettings>(DEFAULT_SETTINGS);
  const [result, setResult] = useState<PairingResult | null>(null);

  const active = students.filter((s) => s.active);

  if (loading) {
    return <PairingLoading label="جارٍ تحميل الطلاب…" />;
  }

  if (students.length === 0) {
    return <EmptyState title="أضف الطلاب أولاً، ثم عُد لتوليد أزواج التسميع." />;
  }

  function run() {
    setResult(generatePairs(students, settings));
  }

  const matchRate = result && active.length ? (result.pairs.length * 2) / active.length : 0;

  return (
    <div className="space-y-5 lg:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">من يسمّع مع من</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">يقترح النظام مع من يسمّع كل طالب، حسب المقرر المشترك وتقارب الإتقان.</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Button onClick={run} className="min-h-11 px-4">
            رتّب الطلاب للتسميع
          </Button>
          {result && (
            <Button variant="ghost" onClick={() => window.print()} className="min-h-11 px-4">
              طباعة
            </Button>
          )}
        </div>
      </header>

      <section aria-labelledby="pairing-criteria-title" className="no-print">
        <SectionTitle id="pairing-criteria-title">معايير من يسمّع مع من</SectionTitle>
        <SurfaceCard padding="md">
          <div className="grid gap-5 sm:grid-cols-3 sm:gap-4">
            <Slider
              label="أقل تقاطع مقبول"
              suffix="صفحة"
              value={settings.minOverlapPages}
              min={5}
              max={120}
              onChange={(v) => setSettings({ ...settings, minOverlapPages: v })}
              hint="أقل مقدار مشترك يسمح لهما بالتسميع لبعض"
            />
            <Slider
              label="أقصى فارق إتقان"
              suffix="نقطة"
              value={settings.maxMasteryGap}
              min={5}
              max={60}
              onChange={(v) => setSettings({ ...settings, maxMasteryGap: v })}
              hint="فارق أكبر يعني أن أحدهما يضيع وقته"
            />
            <Slider
              label="خصم تكرار الشريك"
              suffix="نقطة"
              value={settings.repeatPenalty}
              min={0}
              max={100}
              onChange={(v) => setSettings({ ...settings, repeatPenalty: v })}
              hint="لتدوير الشركاء بين الأسابيع"
            />
          </div>
        </SurfaceCard>
      </section>

      {!result ? (
        <EmptyState title={`جاهز — ${active.length} طالباً نشطاً. اضغط «رتّب الطلاب للتسميع».`} />
      ) : (
        <>
          <section aria-labelledby="pairing-summary-title">
            <SectionTitle id="pairing-summary-title">ملخّص الترتيب</SectionTitle>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="أزواج التسميع" value={result.pairs.length.toLocaleString("en")} />
              <StatCard
                label="نسبة التغطية"
                value={`${Math.round(matchRate * 100)}٪`}
                meter={matchRate * 100}
                foot={<span>{`${result.pairs.length * 2} من ${active.length}`}</span>}
              />
              <StatCard
                label="بلا شريك"
                value={result.unmatched.length.toLocaleString("en")}
                foot={<span>يحتاجون المعلّم</span>}
              />
              <StatCard
                label="الأزواج الممكنة"
                value={result.candidateCount.toLocaleString("en")}
                foot={<span>{`حُسبت في ${result.elapsedMs} م.ث`}</span>}
              />
            </div>
          </section>

          <section aria-labelledby="pairing-list-title">
            <SectionTitle id="pairing-list-title">أزواج التسميع</SectionTitle>
            <SurfaceCard padding="xs">
              <ol className="divide-y divide-border">
                {result.pairs.map((pair, index) => (
                  <li key={`${pair.a.id}-${pair.b.id}`} className="flex min-h-16 items-center gap-3.5 rounded-2xl px-3 py-2.5">
                    <PairIndex n={index + 1} />
                    <div className="min-w-0 flex-1">
                      <PairNames a={pair.a.name} b={pair.b.name} />
                      <span className="tabular mt-0.5 block text-[13px] text-muted-foreground">
                        {juzLabel(pair.overlapJuz)} · تقاطع {pair.overlapPages} ص
                      </span>
                    </div>
                    <Pill tone={pair.gap <= 10 ? "ok" : "default"}>فارق {Math.round(pair.gap)}</Pill>
                  </li>
                ))}
              </ol>
            </SurfaceCard>
          </section>

          {result.unmatched.length > 0 && (
            <section aria-labelledby="pairing-unmatched-title">
              <SectionTitle id="pairing-unmatched-title">بلا شريك</SectionTitle>
              <SurfaceCard padding="md">
                <p className="mb-2 text-[13px] text-muted-foreground">
                  لا يوجد من يشاركهم مقرراً كافياً بإتقان متقارب. يسمّعون للمعلّم، أو يُضمّون لزوج قائم.
                </p>
                <ul className="divide-y divide-border">
                  {result.unmatched.map((student) => (
                    <li key={student.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 font-medium">{student.name}</span>
                      <span className="tabular shrink-0 text-[13px] text-muted-foreground">
                        {pageCount(student)} صفحة · {juzLabel(studentJuzes(student))}
                      </span>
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

function Slider({
  label,
  value,
  min,
  max,
  suffix,
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  hint: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular font-semibold text-foreground">
          {value} {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-11 w-full cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </label>
  );
}

/* ————— وضع «اليوم» (?today=1) ————— */

type TodayContext = {
  rows: { studentId: string; status: AttendanceStatus | null }[];
  savedToday: SavedScheduleDay | null;
  halaqahId: number | null;
  date: string;
};

/** يجمع حضور اليوم وجدول اليوم المعتمد (إن وُجد) من مسارات قائمة — فشل أيٍّ منها لا يمنع الترتيب */
function useTodayContext(): TodayContext | null {
  const [data, setData] = useState<TodayContext | null>(null);

  useEffect(() => {
    let cancelled = false;
    const getJson = (url: string) =>
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

    async function load() {
      const [att, me, schedules] = await Promise.all([
        getJson("/api/attendance"),
        getJson("/api/auth/me"),
        getJson("/api/schedules"),
      ]);
      const date: string = typeof att?.today === "string" ? att.today : riyadhTodayISO();
      const [year, month] = date.split("-").map(Number);
      const current = ((schedules?.schedules as SavedScheduleInfo[]) ?? []).find(
        (s) => s.year === year && s.month === month,
      );
      const full = current ? await getJson(`/api/schedules?id=${current.id}`) : null;
      const days = (full?.schedule as SavedScheduleRecord | undefined)?.schedule?.days ?? [];
      if (cancelled) return;
      setData({
        rows: Array.isArray(att?.rows)
          ? (att.rows as { studentId: string; status: AttendanceStatus | null }[]).map((r) => ({
              studentId: r.studentId,
              status: r.status,
            }))
          : [],
        savedToday: days.find((d) => d.date === date) ?? null,
        halaqahId: typeof me?.teacher?.halaqahId === "number" ? me.teacher.halaqahId : null,
        date,
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return data;
}

/* ثبات الترتيب عند تحديث الصفحة: تفضيل تجميلي بالمتصفح فقط (معرّفات بلا أسماء)، وسقوطه آمن */

type StoredPairs = { pairs: [string, string][]; unmatched: string[] };

const storageKey = (halaqahId: number, date: string) => `pairs:${halaqahId}:${date}`;

function readStored(key: string): StoredPairs | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const { pairs, unmatched } = data as Partial<StoredPairs>;
    const isId = (v: unknown): v is string => typeof v === "string";
    if (!Array.isArray(pairs) || !Array.isArray(unmatched)) return null;
    if (!pairs.every((p) => Array.isArray(p) && p.length === 2 && p.every(isId))) return null;
    if (!unmatched.every(isId)) return null;
    return { pairs, unmatched };
  } catch {
    return null;
  }
}

function writeStored(key: string, result: TodayPairsResult): void {
  try {
    const data: StoredPairs = {
      pairs: result.pairs.map((p) => [p.a.id, p.b.id]),
      unmatched: result.unmatched.map((s) => s.id),
    };
    window.sessionStorage.setItem(key, JSON.stringify(data));
  } catch {
    // التخزين غير متاح: يُعاد التوليد عند التحديث فقط
  }
}

/** يعيد بناء النتيجة المحفوظة بأسماء اليوم؛ null إن لم تعد تطابق الحاضرين الآن */
function rehydrate(stored: StoredPairs, students: Student[], rows: TodayContext["rows"]): TodayPairsResult | null {
  const away = new Set(rows.filter((r) => r.status === "absent" || r.status === "excused").map((r) => r.studentId));
  const eligible = new Map(students.filter((s) => s.active && !away.has(s.id)).map((s) => [s.id, s]));
  const ref = (id: string) => {
    const s = eligible.get(id);
    return s ? { id: s.id, name: s.name } : null;
  };

  const pairs: TodayPairsResult["pairs"] = [];
  const seen = new Set<string>();
  for (const [aId, bId] of stored.pairs) {
    const a = ref(aId);
    const b = ref(bId);
    if (!a || !b) return null;
    seen.add(aId);
    seen.add(bId);
    pairs.push({ a, b, overlapJuz: [] });
  }
  const unmatched: TodayPairsResult["unmatched"] = [];
  for (const id of stored.unmatched) {
    const s = ref(id);
    if (!s) return null;
    seen.add(id);
    unmatched.push(s);
  }
  if (seen.size !== eligible.size || pairs.length * 2 + unmatched.length !== seen.size) return null;
  return { source: "instant", pairs, unmatched };
}

function TodayPairing() {
  const { students, loading } = useStudents();
  const ctx = useTodayContext();
  const [settings, setSettings] = useState<PairingSettings>(DEFAULT_SETTINGS);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [override, setOverride] = useState<TodayPairsResult | null>(null);

  const key = ctx && ctx.halaqahId !== null ? storageKey(ctx.halaqahId, ctx.date) : null;

  const base = useMemo(() => {
    if (!ctx || loading) return null;
    if (!ctx.savedToday && key) {
      const stored = readStored(key);
      const restored = stored ? rehydrate(stored, students, ctx.rows) : null;
      if (restored) return restored;
    }
    return resolveTodayPairs({ students, attendanceRows: ctx.rows, savedToday: ctx.savedToday });
  }, [ctx, loading, students, key]);

  const result = override ?? base;

  useEffect(() => {
    if (key && result && result.source === "instant" && !result.reason) writeStored(key, result);
  }, [key, result]);

  if (loading || !ctx || !result) return <PairingLoading label="جارٍ ترتيب التسميع…" />;

  const addStudent = (label: string) => (
    <Link href="/students" className="ink-press inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      {label}
    </Link>
  );

  if (students.length === 0) {
    return <EmptyState title="لا طلاب في حلقتك بعد، أضف طلابك ثم عُد لترتيب التسميع." action={addStudent("أضف أول طالب")} />;
  }

  if (result.reason === "too_few") {
    return (
      <div className="space-y-5">
        <header>
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">من يسمّع الآن</h1>
        </header>
        <EmptyState title="تحتاج طالبين حاضرين على الأقل لترتيب التسميع." action={addStudent("أضف طالباً")} />
      </div>
    );
  }

  function reroll() {
    if (!ctx) return;
    setOverride(
      resolveTodayPairs({
        students,
        attendanceRows: ctx.rows,
        savedToday: ctx.savedToday,
        settings,
        previous: result,
        forceInstant: true,
      }),
    );
  }

  return (
    <div className="space-y-5 lg:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">من يسمّع الآن</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {result.source === "saved"
              ? "هذا ترتيب جدول الشهر المعتمد لليوم."
              : "ترتيب مولَّد الآن من طلاب اليوم الحاضرين."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-12 px-4" onClick={reroll}>
            اقتراح ترتيب آخر
          </Button>
          <Button
            variant="ghost"
            className="min-h-12 px-4"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
          >
            إعدادات متقدمة
          </Button>
        </div>
      </header>

      {showAdvanced && (
        <section aria-labelledby="pairing-settings-title">
          <SectionTitle id="pairing-settings-title">إعدادات الترتيب</SectionTitle>
          <SurfaceCard padding="md">
            <div className="grid gap-5 sm:grid-cols-3 sm:gap-4">
              <Slider
                label="أقل تقاطع مقبول"
                suffix="صفحة"
                value={settings.minOverlapPages}
                min={5}
                max={120}
                onChange={(v) => setSettings({ ...settings, minOverlapPages: v })}
                hint="أقل مقدار مشترك يسمح لهما بالتسميع لبعض"
              />
              <Slider
                label="أقصى فارق إتقان"
                suffix="نقطة"
                value={settings.maxMasteryGap}
                min={5}
                max={60}
                onChange={(v) => setSettings({ ...settings, maxMasteryGap: v })}
                hint="فارق أكبر يعني أن أحدهما يضيع وقته"
              />
              <Slider
                label="خصم تكرار الشريك"
                suffix="نقطة"
                value={settings.repeatPenalty}
                min={0}
                max={100}
                onChange={(v) => setSettings({ ...settings, repeatPenalty: v })}
                hint="لتدوير الشركاء بين الأيام"
              />
            </div>
            <p className="mt-3 text-[13px] text-muted-foreground">تُطبَّق التغييرات عند الضغط على «أعد الترتيب».</p>
          </SurfaceCard>
        </section>
      )}

      <section aria-labelledby="pairing-today-title">
        <SectionTitle id="pairing-today-title">أزواج اليوم</SectionTitle>
        {result.pairs.length === 0 ? (
          <EmptyState title="لا يوجد طالبان يشتركان في مقرر كافٍ اليوم، فيسمّع الجميع للمعلّم." />
        ) : (
          <ol className="grid gap-3 sm:grid-cols-2">
            {result.pairs.map((pair, index) => (
              <li key={`${pair.a.id}-${pair.b.id}`}>
                <SurfaceCard padding="md" className="flex items-center gap-3.5">
                  <PairIndex n={index + 1} />
                  <div className="min-w-0 flex-1">
                    <PairNames a={pair.a.name} b={pair.b.name} large />
                  </div>
                </SurfaceCard>
              </li>
            ))}
          </ol>
        )}
      </section>

      {result.unmatched.length > 0 && (
        <section aria-labelledby="pairing-today-unmatched-title">
          <SectionTitle id="pairing-today-unmatched-title">بلا شريك</SectionTitle>
          <SurfaceCard padding="md">
            <p className="mb-2 text-[13px] text-muted-foreground">يسمّعون للمعلّم، أو يُضمّون لزوج قائم.</p>
            <ul className="divide-y divide-border">
              {result.unmatched.map((student) => (
                <li key={student.id} className="flex min-h-12 items-center py-2 text-base font-medium">
                  {student.name}
                </li>
              ))}
            </ul>
          </SurfaceCard>
        </section>
      )}

      <p className="text-[13px] text-muted-foreground">
        تريد التفاصيل (المقرر المشترك وفارق الإتقان)؟{" "}
        <Link
          href="/pairing"
          className="inline-flex min-h-11 items-center font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          افتح الصفحة الكاملة
        </Link>
      </p>
    </div>
  );
}
