"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Badge, Button, Card, Empty, Stat } from "@/components/ui";
import type { AttendanceStatus } from "@/lib/attendance";
import { DEFAULT_SETTINGS, generatePairs, pageCount, studentJuzes } from "@/lib/pairing";
import { juzLabel } from "@/lib/quran";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import type { SavedScheduleDay, SavedScheduleInfo, SavedScheduleRecord } from "@/lib/schedule";
import { useStudents } from "@/lib/store";
import { resolveTodayPairs, type TodayPairsResult } from "@/lib/today-pairing";
import type { PairingResult, PairingSettings, Student } from "@/lib/types";

/**
 * ?today=1 ⇒ وضع «اليوم» (003 US1): ترتيب فوري من حضور اليوم بلا أي كتابة للقاعدة.
 * بلا المعامل تبقى الصفحة الكاملة كما كانت حرفياً.
 */
export default function PairingPage() {
  return (
    <Suspense fallback={<Empty title="جارٍ التحميل…" />}>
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
    return <Empty title="جارٍ تحميل الطلاب…" />;
  }

  if (students.length === 0) {
    return <Empty title="أضف الطلاب أولاً، ثم عُد لتوليد أزواج التسميع." />;
  }

  function run() {
    setResult(generatePairs(students, settings));
  }

  const matchRate = result && active.length ? (result.pairs.length * 2) / active.length : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">من يسمّع مع من</h1>
        <div className="no-print flex gap-2">
          <Button onClick={run}>توليد أزواج التسميع</Button>
          {result && (
            <Button variant="ghost" onClick={() => window.print()}>
              طباعة
            </Button>
          )}
        </div>
      </div>

      <Card className="no-print p-4">
        <h2 className="mb-3 text-sm font-semibold">معايير من يسمّع مع من</h2>
        <div className="grid gap-4 sm:grid-cols-3">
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
      </Card>

      {!result ? (
        <Empty title={`جاهز — ${active.length} طالباً نشطاً. اضغط «توليد أزواج التسميع».`} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="أزواج التسميع" value={result.pairs.length} />
            <Stat
              label="نسبة التغطية"
              value={`${Math.round(matchRate * 100)}٪`}
              hint={`${result.pairs.length * 2} من ${active.length}`}
            />
            <Stat label="بلا شريك" value={result.unmatched.length} hint="يحتاجون المعلّم" />
            <Stat
              label="الأزواج الممكنة"
              value={result.candidateCount.toLocaleString("en")}
              hint={`حُسبت في ${result.elapsedMs} م.ث`}
            />
          </div>

          <Card className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-right text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr className="text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">الطالب الأول</th>
                  <th className="px-3 py-2 font-medium">الطالب الثاني</th>
                  <th className="px-3 py-2 font-medium">المقرر المشترك</th>
                  <th className="px-3 py-2 font-medium">التقاطع</th>
                  <th className="px-3 py-2 font-medium">فارق الإتقان</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.pairs.map((pair, index) => (
                  <tr key={`${pair.a.id}-${pair.b.id}`} className="transition-colors duration-200 hover:bg-muted/40">
                    <td className="tabular px-3 py-2 text-muted-foreground">{index + 1}</td>
                    <td className="px-3 py-2">{pair.a.name}</td>
                    <td className="px-3 py-2">{pair.b.name}</td>
                    <td className="px-3 py-2 text-muted-foreground">{juzLabel(pair.overlapJuz)}</td>
                    <td className="tabular px-3 py-2">{pair.overlapPages} ص</td>
                    <td className="px-3 py-2">
                      <Badge tone={pair.gap <= 10 ? "good" : pair.gap <= 20 ? "neutral" : "warn"}>
                        {Math.round(pair.gap)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {result.unmatched.length > 0 && (
            <Card className="p-4">
              <h2 className="mb-1 font-display text-lg font-bold">بلا شريك</h2>
              <p className="mb-3 text-xs text-muted-foreground">
                لا يوجد من يشاركهم مقرراً كافياً بإتقان متقارب. يسمّعون للمعلّم، أو يُضمّون لزوج قائم.
              </p>
              <ul className="divide-y divide-border">
                {result.unmatched.map((student) => (
                  <li key={student.id} className="flex items-center justify-between py-2 text-sm">
                    <span>{student.name}</span>
                    <span className="tabular text-muted-foreground">
                      {pageCount(student)} صفحة · {juzLabel(studentJuzes(student))}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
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
      <span className="flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular font-medium">
          {value} {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full cursor-pointer accent-primary"
      />
      <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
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

  if (loading || !ctx || !result) return <Empty title="جارٍ ترتيب التسميع…" />;

  const addStudent = (label: string) => (
    <Link href="/students">
      <Button>{label}</Button>
    </Link>
  );

  if (students.length === 0) {
    return <Empty title="لا طلاب في حلقتك بعد، أضف طلابك ثم عُد لترتيب التسميع." action={addStudent("أضف أول طالب")} />;
  }

  if (result.reason === "too_few") {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-bold">من يسمّع الآن</h1>
        <Empty title="تحتاج طالبين حاضرين على الأقل لترتيب التسميع." action={addStudent("أضف طالباً")} />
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">من يسمّع الآن</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {result.source === "saved"
              ? "هذا ترتيب جدول الشهر المعتمد لليوم."
              : "ترتيب مولَّد الآن من طلاب اليوم الحاضرين."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-12 px-4" onClick={reroll}>
            أعد الترتيب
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
      </div>

      {showAdvanced && (
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold">إعدادات الترتيب</h2>
          <div className="grid gap-4 sm:grid-cols-3">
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
          <p className="mt-3 text-xs text-muted-foreground">تُطبَّق التغييرات عند الضغط على «أعد الترتيب».</p>
        </Card>
      )}

      {result.pairs.length === 0 ? (
        <Empty title="لا يوجد طالبان يشتركان في مقرر كافٍ اليوم، فيسمّع الجميع للمعلّم." />
      ) : (
        <ol className="grid gap-3 sm:grid-cols-2">
          {result.pairs.map((pair, index) => (
            <li key={`${pair.a.id}-${pair.b.id}`}>
              <Card className="flex items-center gap-3 p-4">
                <span className="tabular flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent-ink">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 text-xl font-bold leading-snug text-foreground">
                  <div className="break-words">{pair.a.name}</div>
                  <div className="my-0.5 text-xs font-medium text-muted-foreground">يسمّع مع</div>
                  <div className="break-words">{pair.b.name}</div>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}

      {result.unmatched.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-1 font-display text-lg font-bold">بلا شريك</h2>
          <p className="mb-3 text-xs text-muted-foreground">يسمّعون للمعلّم، أو يُضمّون لزوج قائم.</p>
          <ul className="divide-y divide-border">
            {result.unmatched.map((student) => (
              <li key={student.id} className="py-2 text-base font-medium">
                {student.name}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        تريد التفاصيل (المقرر المشترك وفارق الإتقان)؟{" "}
        <Link
          href="/pairing"
          className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          افتح الصفحة الكاملة
        </Link>
      </p>
    </div>
  );
}
