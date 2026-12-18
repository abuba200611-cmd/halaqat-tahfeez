"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card } from "@/components/ui";
import {
  ERROR_KINDS,
  ERROR_LABELS,
  NOMINATION_STATUS_LABELS,
  juzRangeLabel,
  scoreExam,
  type DeductionRules,
  type ErrorCounts,
  type NominationStatus,
} from "@/lib/mosque/exams";

/*
  الاختبارات للحلقة المستقلة (009 US5): المشرف هو الممتحِن. يرشّح طالباً بنوع ونطاق أجزاء، ثم يسجّل
  أخطاءه (لحن جلي/خفي/تردد/نسيان) فتُحسب الدرجة لحظياً (والخادم يعيد حسابها)، ويحفظها مسوّدة أو
  يعتمدها وينشرها فتصل للطالب وولي الأمر وتصدر شهادة الناجح. المنشورة لا تُعدَّل.
*/

export type HalaqahExamType = {
  id: number;
  name: string;
  juzCount: number;
  maxScore: number;
  passMark: number;
  deductions: DeductionRules;
};
export type HalaqahNomination = {
  id: number;
  typeId: number;
  typeName: string;
  studentId: string;
  studentName: string;
  juzFrom: number;
  juzTo: number;
  status: NominationStatus;
  note: string;
};
export type HalaqahResult = {
  id: number;
  nominationId: number;
  errors: ErrorCounts;
  score: number;
  maxScore: number;
  passed: boolean;
  notes: string;
  publishedAt: string | null;
};
export type HalaqahCertificate = { id: number; resultId: number | null; code: string };
export type HalaqahExamsData = {
  canManage: boolean;
  maxErrorCountPerKind: number;
  types: HalaqahExamType[];
  nominations: HalaqahNomination[];
  results: HalaqahResult[];
  certificates: HalaqahCertificate[];
};

const FIELD =
  "mt-1 block min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

async function errorOf(res: Response, fallback: string): Promise<string> {
  return ((await res.json().catch(() => ({}))) as { error?: string }).error ?? fallback;
}

export function HalaqahExams({
  data,
  students,
  onChanged,
}: {
  data: HalaqahExamsData;
  students: { id: string; name: string }[];
  onChanged: () => void;
}) {
  const [scoringId, setScoringId] = useState<number | null>(null);
  const resultByNomination = useMemo(() => new Map(data.results.map((r) => [r.nominationId, r])), [data.results]);
  const certificateByResult = useMemo(
    () => new Map(data.certificates.flatMap((c) => (c.resultId === null ? [] : [[c.resultId, c] as const]))),
    [data.certificates],
  );
  const scoring = data.nominations.find((n) => n.id === scoringId) ?? null;
  const scoringType = scoring ? data.types.find((t) => t.id === scoring.typeId) ?? null : null;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold text-foreground">الاختبارات</h1>
        <p className="text-sm text-muted-foreground">
          رشّح طلابك واختبرهم بنفسك، ثم انشر النتيجة لتصل للطالب وولي أمره وتصدر شهادة الناجح.
        </p>
      </header>

      {data.canManage ? (
        <NominateCard types={data.types} students={students} onDone={onChanged} />
      ) : (
        <p role="note" className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
          ترشيح الطلاب وتسجيل النتائج يحتاجان صلاحية «الاختبارات والشهادات» — اطلبها من مشرف الحلقة.
        </p>
      )}

      {scoring && scoringType && (
        <ScoreCard
          key={scoring.id}
          nomination={scoring}
          type={scoringType}
          existing={resultByNomination.get(scoring.id) ?? null}
          maxPerKind={data.maxErrorCountPerKind}
          onClose={() => setScoringId(null)}
          onDone={() => {
            setScoringId(null);
            onChanged();
          }}
        />
      )}

      <Card className="p-4">
        <h2 className="mb-3 font-semibold text-foreground">الترشيحات والنتائج</h2>
        {data.nominations.length === 0 ? (
          <p className="text-sm text-muted-foreground">لا ترشيحات بعد — ابدأ بترشيح طالب من الأعلى.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.nominations.map((nomination) => {
              const result = resultByNomination.get(nomination.id) ?? null;
              const certificate = result ? certificateByResult.get(result.id) ?? null : null;
              return (
                <li key={nomination.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0 text-sm text-foreground">
                    <p className="font-semibold">{nomination.studentName}</p>
                    <p className="text-xs text-muted-foreground">
                      {nomination.typeName} ({juzRangeLabel(nomination.juzFrom, nomination.juzTo)})
                      {nomination.note && <span> • {nomination.note}</span>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge nomination={nomination} result={result} />
                    {result && (
                      <span className="tabular text-xs text-muted-foreground">
                        {result.score} من {result.maxScore}
                      </span>
                    )}
                    {certificate && (
                      <Link
                        href={`/exams/certificates/${certificate.id}/print`}
                        className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-xs font-semibold text-accent-ink hover:bg-muted"
                      >
                        الشهادة
                      </Link>
                    )}
                    {data.canManage && nomination.status !== "withdrawn" && !result?.publishedAt && (
                      <Button variant="ghost" className="min-h-11" onClick={() => setScoringId(nomination.id)}>
                        {result ? "تعديل / نشر" : "سجّل النتيجة"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function StatusBadge({ nomination, result }: { nomination: HalaqahNomination; result: HalaqahResult | null }) {
  if (result?.publishedAt) return <Badge tone={result.passed ? "good" : "error"}>{result.passed ? "ناجح" : "لم يُجتز"}</Badge>;
  if (result) return <Badge tone="warn">مسوّدة — لم تُنشر</Badge>;
  return <Badge tone={nomination.status === "withdrawn" ? "warn" : "neutral"}>{NOMINATION_STATUS_LABELS[nomination.status]}</Badge>;
}

function NominateCard({
  types,
  students,
  onDone,
}: {
  types: HalaqahExamType[];
  students: { id: string; name: string }[];
  onDone: () => void;
}) {
  const [typeId, setTypeId] = useState(String(types[0]?.id ?? ""));
  const [studentId, setStudentId] = useState("");
  const [juzFrom, setJuzFrom] = useState("1");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  const type = types.find((t) => String(t.id) === typeId);
  const juzTo = Math.min(30, (Number(juzFrom) || 1) + (type?.juzCount ?? 1) - 1);

  async function nominate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOkMessage(null);
    try {
      const res = await fetch("/api/exam-nominations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ typeId: Number(typeId), studentId, juzFrom: Number(juzFrom), juzTo, note }),
      });
      if (!res.ok) {
        setError(await errorOf(res, "تعذّر الترشيح"));
        return;
      }
      setOkMessage(`رُشّح ${students.find((s) => s.id === studentId)?.name ?? "الطالب"} — سجّل نتيجته من القائمة أدناه.`);
      setStudentId("");
      setNote("");
      onDone();
    } catch {
      setError("تعذّر الاتصال، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-semibold text-foreground">ترشيح طالب</h2>
      {types.length === 0 || students.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {types.length === 0 ? "لا توجد أنواع اختبارات مفعّلة." : "لا طلاب فعّالين بحلقتك بعد."}
        </p>
      ) : (
        <form onSubmit={nominate} className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-muted-foreground">
            نوع الاختبار
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className={FIELD}>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — {t.juzCount === 1 ? "جزء واحد" : `${t.juzCount} أجزاء`}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-muted-foreground">
            الطالب
            <select value={studentId} onChange={(e) => setStudentId(e.target.value)} required className={FIELD}>
              <option value="">اختر طالباً…</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-muted-foreground">
            من الجزء
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={30}
              value={juzFrom}
              onChange={(e) => setJuzFrom(e.target.value)}
              className={`${FIELD} tabular`}
            />
          </label>
          <p className="flex items-end text-xs text-muted-foreground">
            النطاق: {juzRangeLabel(Number(juzFrom) || 1, juzTo)} — الدرجة {type?.maxScore ?? 100} والنجاح عند {type?.passMark ?? 60}
          </p>
          <label className="block text-xs text-muted-foreground sm:col-span-2">
            ملاحظة (اختياري)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={FIELD} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" className="min-h-11" disabled={busy || !studentId || !typeId}>
              ترشيح للاختبار
            </Button>
          </div>
        </form>
      )}
      {okMessage && (
        <p role="status" className="text-sm text-success">
          {okMessage}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </Card>
  );
}

function ScoreCard({
  nomination,
  type,
  existing,
  maxPerKind,
  onClose,
  onDone,
}: {
  nomination: HalaqahNomination;
  type: HalaqahExamType;
  existing: HalaqahResult | null;
  maxPerKind: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [errors, setErrors] = useState<ErrorCounts>(existing?.errors ?? { jali: 0, khafi: 0, taraddud: 0, nisyan: 0 });
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { score, passed } = scoreExam({ maxScore: type.maxScore, passMark: type.passMark, deductions: type.deductions }, errors);

  function bump(kind: (typeof ERROR_KINDS)[number], delta: number) {
    setErrors((current) => ({ ...current, [kind]: Math.min(maxPerKind, Math.max(0, current[kind] + delta)) }));
  }

  async function save(publish: boolean) {
    if (
      publish &&
      !window.confirm("بعد النشر لا تُعدَّل النتيجة، وتصل للطالب وولي أمره" + (passed ? " وتصدر شهادته" : "") + ". متابعة؟")
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/exam-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nominationId: nomination.id, errors, notes, publish }),
      });
      if (!res.ok) {
        setError(await errorOf(res, "تعذّر حفظ النتيجة"));
        return;
      }
      onDone();
    } catch {
      setError("تعذّر الاتصال، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4 border-accent/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-foreground">
            تقييم {nomination.studentName}
          </h2>
          <p className="text-xs text-muted-foreground">
            {type.name} ({juzRangeLabel(nomination.juzFrom, nomination.juzTo)})
          </p>
        </div>
        <div className="text-end" aria-live="polite">
          <p className="tabular text-3xl font-bold text-foreground">
            {score}
            <span className="text-base font-normal text-muted-foreground"> / {type.maxScore}</span>
          </p>
          <Badge tone={passed ? "good" : "error"}>{passed ? `ناجح (النجاح عند ${type.passMark})` : `لم يُجتز (النجاح عند ${type.passMark})`}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ERROR_KINDS.map((kind) => (
          <div key={kind} className="rounded-xl border border-border bg-surface p-3 text-center">
            <p className="text-xs text-muted-foreground">
              {ERROR_LABELS[kind]} <span className="tabular">(−{type.deductions[kind]})</span>
            </p>
            <div className="mt-2 flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label={`إنقاص ${ERROR_LABELS[kind]}`}
                onClick={() => bump(kind, -1)}
                disabled={errors[kind] === 0}
                className="flex size-11 cursor-pointer items-center justify-center rounded-xl border border-border text-xl text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              >
                −
              </button>
              <span className="tabular text-xl font-bold text-foreground">{errors[kind]}</span>
              <button
                type="button"
                aria-label={`زيادة ${ERROR_LABELS[kind]}`}
                onClick={() => bump(kind, 1)}
                disabled={errors[kind] >= maxPerKind}
                className="flex size-11 cursor-pointer items-center justify-center rounded-xl border border-border text-xl text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      <label className="block text-xs text-muted-foreground">
        ملاحظات الممتحِن (لا تظهر للطالب ولا لولي الأمر)
        <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={FIELD} />
      </label>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={busy} onClick={() => save(true)}>
          اعتماد ونشر النتيجة
        </Button>
        <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => save(false)}>
          حفظ كمسوّدة
        </Button>
        <Button variant="ghost" className="min-h-11" disabled={busy} onClick={onClose}>
          إغلاق
        </Button>
      </div>
    </Card>
  );
}
