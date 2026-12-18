import type { AttendanceStatus } from "@/lib/attendance";

/*
  درجة الفارس ولوحة المتميزين (FR-111–113، 120–123، قرار 31) — منطق نقي بلا قاعدة بيانات.
  الدرجة = صفحات الحفظ المعتمدة × وزن الحفظ + صفحات المراجعة المعتمدة × وزن المراجعة.
  الحضور يُعرض بجانب الدرجة للشفافية ولا يدخل في الدرجة ولا في اختيار الفارس أبداً.
*/

export type KnightWeights = { hifz: number; review: number };

/** موضع واحد للأوزان: متساوية افتراضياً (FR-111). تُحفظ نسختها مع كل صف فارس فلا يغيّرها تعديل لاحق */
export const DEFAULT_KNIGHT_WEIGHTS: KnightWeights = { hifz: 1, review: 1 };

export type StudentWardStats = {
  studentId: string;
  name: string;
  /** صفحات الحفظ في أوراد معتمدة داخل الفترة */
  hifzPages: number;
  /** صفحات المراجعة في أوراد معتمدة داخل الفترة */
  reviewPages: number;
  /** عدد الأيام المميّزة التي فيها ورد معتمد */
  activeDays: number;
};

export type ScoredStudent = StudentWardStats & { score: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeScore(stats: Pick<StudentWardStats, "hifzPages" | "reviewPages">, weights: KnightWeights): number {
  return round2(stats.hifzPages * weights.hifz + stats.reviewPages * weights.review);
}

/** ترتيب كامل حتمي: الدرجة ↓ ثم أيام الورد المعتمد ↓، وللعرض فقط بعدهما الاسم ثم المعرّف (لا أثر له على من يفوز) */
export function rankStudents(stats: StudentWardStats[], weights: KnightWeights): ScoredStudent[] {
  return stats
    .map((s) => ({ ...s, score: computeScore(s, weights) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.activeDays - a.activeDays ||
        a.name.localeCompare(b.name, "ar") ||
        (a.studentId < b.studentId ? -1 : a.studentId > b.studentId ? 1 : 0),
    );
}

/**
 * فرسان الفترة: أعلى (درجة، أيام) — التعادل التام في الاثنين = فرسان مشتركون (FR-112).
 * بلا ورد معتمد (درجة ≤ 0 أو بلا أيام) ⇒ لا فارس (مصفوفة فارغة).
 */
export function pickKnights(stats: StudentWardStats[], weights: KnightWeights): ScoredStudent[] {
  const eligible = rankStudents(
    stats.filter((s) => s.activeDays > 0),
    weights,
  ).filter((s) => s.score > 0);
  if (eligible.length === 0) return [];
  const top = eligible[0];
  return eligible.filter((s) => s.score === top.score && s.activeDays === top.activeDays);
}

/* ————— الحضور بقاعدة lib/attendance.ts (summarizeAttendance) على نافذة الفترة ————— */

export type PeriodAttendance = {
  /** أيام محسوبة للطالب: صفّ مخزَّن (أي حالة) أو حضور ضمني (يوم ورد بلا صفّ) */
  countedDays: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  /** نسبة مئوية صحيحة (٠–١٠٠) = (حاضر+متأخر) ÷ الأيام المحسوبة؛ null بلا أيام محسوبة */
  rate: number | null;
};

/**
 * مثل summarizeAttendance تماماً (الصفّ المخزَّن يغلب الضمني؛ المستأذن يُحسب يوماً بلا حضور ولا غياب؛
 * التقريب Math.round على النسبة المئوية) لكن على نافذة الفترة [start, end] بدل آخر ٣٠ يوماً.
 */
export function summarizePeriodAttendance(
  stored: { date: string; status: AttendanceStatus }[],
  wardDates: string[],
  start: string,
  end: string,
): PeriodAttendance {
  const byDate = new Map<string, AttendanceStatus>();
  for (const d of wardDates) if (d >= start && d <= end) byDate.set(d, "present");
  for (const r of stored) if (r.date >= start && r.date <= end) byDate.set(r.date, r.status);

  const out: PeriodAttendance = { countedDays: byDate.size, present: 0, late: 0, excused: 0, absent: 0, rate: null };
  for (const status of byDate.values()) out[status] += 1;
  if (out.countedDays > 0) out.rate = Math.round(((out.present + out.late) / out.countedDays) * 100);
  return out;
}

/* ————— لوحة المتميزين ————— */

export type BoardStudentInput = StudentWardStats & {
  /** صفوف الحضور المخزَّنة للطالب داخل الفترة */
  attendance: { date: string; status: AttendanceStatus }[];
  /** كل أيام الورد (أي حالة) داخل الفترة — مصدر الحضور الضمني */
  wardDates: string[];
};

export type BoardRow = {
  studentId: string;
  name: string;
  score: number;
  hifzPages: number;
  reviewPages: number;
  activeDays: number;
  /** نسبة مئوية صحيحة أو null (لا بيانات) */
  attendanceRate: number | null;
  lateCount: number;
  /** أيام الورد المعتمد ÷ أيام انعقاد الحلقة، نسبة مئوية صحيحة مسقوفة بـ١٠٠؛ null عند classDays = 0 */
  recitationRegularity: number | null;
};

export type Board = {
  periodStart: string;
  periodEnd: string;
  classDays: number;
  rows: BoardRow[];
  /** لا بيانات إطلاقاً: لا أيام انعقاد ولا ورد معتمد لأي طالب */
  empty: boolean;
};

export function computeBoard(input: {
  periodStart: string;
  periodEnd: string;
  classDays: number;
  students: BoardStudentInput[];
  weights?: KnightWeights;
}): Board {
  const weights = input.weights ?? DEFAULT_KNIGHT_WEIGHTS;
  const byId = new Map(input.students.map((s) => [s.studentId, s]));
  const ranked = rankStudents(input.students, weights);

  const rows: BoardRow[] = ranked.map((s) => {
    const source = byId.get(s.studentId)!;
    const att = summarizePeriodAttendance(source.attendance, source.wardDates, input.periodStart, input.periodEnd);
    const noClassDays = input.classDays <= 0;
    return {
      studentId: s.studentId,
      name: s.name,
      score: s.score,
      hifzPages: s.hifzPages,
      reviewPages: s.reviewPages,
      activeDays: s.activeDays,
      attendanceRate: noClassDays ? null : att.rate,
      lateCount: att.late,
      recitationRegularity: noClassDays ? null : Math.min(100, Math.round((s.activeDays / input.classDays) * 100)),
    };
  });

  const empty = input.classDays <= 0 && rows.every((r) => r.activeDays === 0);
  return { periodStart: input.periodStart, periodEnd: input.periodEnd, classDays: input.classDays, rows, empty };
}
