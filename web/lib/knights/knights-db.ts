import "server-only";

import { db } from "@/lib/db";
import { isMissingSchemaError } from "@/lib/db-missing";
import type { AttendanceStatus } from "@/lib/attendance";
import {
  KNIGHT_KINDS,
  isFinal,
  lastClosedPeriod,
  recentFinalPeriods,
  type KnightKind,
  type KnightPeriod,
} from "./periods";
import {
  DEFAULT_KNIGHT_WEIGHTS,
  computeBoard,
  pickKnights,
  type Board,
  type KnightWeights,
  type StudentWardStats,
} from "./score";

/*
  فارس الأسبوع/الشهر ولوحة المتميزين — الوصول لقاعدة البيانات (FR-115، FR-124).
  كل استعلام محصور بحلقة المستدعي (الحلقة من الجلسة) ولا يحتسب طالباً موقوفاً (active = false) أو محذوفاً
  (deleted_at) ولا ورداً غير معتمد. المصدر الوحيد للأوراد: ward_logs المعتمدة (مثل «نجوم الأسبوع»).
*/

export type PublicKnight = {
  studentName: string;
  score: number;
  hifzPages: number;
  reviewPages: number;
  activeDays: number;
};

export type PublicKnightPeriod = {
  periodStart: string;
  periodEnd: string;
  knights: PublicKnight[];
  closed: boolean;
};

/** إحصاء الأوراد المعتمدة لكل طالب فعّال غير محذوف في الفترة (استعلام مجمَّع واحد) */
export async function loadWardStats(halaqahId: number, period: Pick<KnightPeriod, "start" | "end">): Promise<StudentWardStats[]> {
  const rows = await db().sql`
    WITH per_ward AS (
      SELECT w.student_id, w.date,
             CASE WHEN w.hifz_from IS NOT NULL AND w.hifz_to IS NOT NULL THEN w.hifz_to - w.hifz_from + 1 ELSE 0 END AS hifz,
             COALESCE(
               (SELECT NULLIF(COUNT(DISTINCT p.n), 0) FROM ward_review_segments rs, generate_series(rs.from_page, rs.to_page) AS p(n) WHERE rs.ward_log_id = w.id),
               CASE WHEN w.review_from IS NOT NULL AND w.review_to IS NOT NULL THEN w.review_to - w.review_from + 1 ELSE 0 END
             ) AS review
      FROM ward_logs w
      WHERE w.teacher_id = ${halaqahId} AND w.status = 'approved'
        AND w.date >= ${period.start} AND w.date <= ${period.end}
    )
    SELECT s.id AS student_id, s.name,
           COALESCE(SUM(p.hifz), 0)::int AS hifz_pages,
           COALESCE(SUM(p.review), 0)::int AS review_pages,
           COUNT(DISTINCT p.date)::int AS active_days
    FROM students s
    LEFT JOIN per_ward p ON p.student_id = s.id
    WHERE s.teacher_id = ${halaqahId} AND s.active AND s.deleted_at IS NULL
    GROUP BY s.id, s.name
  `;
  return rows.map((r) => ({
    studentId: r.student_id as string,
    name: r.name as string,
    hifzPages: Number(r.hifz_pages ?? 0),
    reviewPages: Number(r.review_pages ?? 0),
    activeDays: Number(r.active_days ?? 0),
  }));
}

/** لوحة المتميزين لفترة: ثلاثة استعلامات مجمَّعة (أوراد معتمدة، حضور مخزَّن، أيام الورد للحضور الضمني) */
export async function loadBoard(
  halaqahId: number,
  period: Pick<KnightPeriod, "start" | "end">,
  weights: KnightWeights = DEFAULT_KNIGHT_WEIGHTS,
): Promise<Board> {
  const [stats, attendanceRows, wardRows] = await Promise.all([
    loadWardStats(halaqahId, period),
    db().sql`
      SELECT a.student_id, a.date, a.status
      FROM attendance a JOIN students s ON s.teacher_id = a.halaqah_id AND s.id = a.student_id
      WHERE a.halaqah_id = ${halaqahId} AND s.active AND s.deleted_at IS NULL
        AND a.date >= ${period.start} AND a.date <= ${period.end}
    `,
    db().sql`
      SELECT DISTINCT w.student_id, w.date
      FROM ward_logs w JOIN students s ON s.teacher_id = w.teacher_id AND s.id = w.student_id
      WHERE w.teacher_id = ${halaqahId} AND s.active AND s.deleted_at IS NULL
        AND w.date >= ${period.start} AND w.date <= ${period.end}
    `,
  ]);

  const attendanceBy = new Map<string, { date: string; status: AttendanceStatus }[]>();
  const classDates = new Set<string>();
  for (const r of attendanceRows) {
    const id = r.student_id as string;
    const list = attendanceBy.get(id) ?? [];
    list.push({ date: r.date as string, status: r.status as AttendanceStatus });
    attendanceBy.set(id, list);
    classDates.add(r.date as string);
  }
  const wardDatesBy = new Map<string, string[]>();
  for (const r of wardRows) {
    const id = r.student_id as string;
    const list = wardDatesBy.get(id) ?? [];
    list.push(r.date as string);
    wardDatesBy.set(id, list);
  }

  return computeBoard({
    periodStart: period.start,
    periodEnd: period.end,
    classDays: classDates.size,
    weights,
    students: stats.map((s) => ({
      ...s,
      attendance: attendanceBy.get(s.studentId) ?? [],
      wardDates: wardDatesBy.get(s.studentId) ?? [],
    })),
  });
}

async function earliestApprovedWardDate(halaqahId: number): Promise<string | null> {
  const rows = await db().sql`
    SELECT MIN(date) AS earliest FROM ward_logs
    WHERE teacher_id = ${halaqahId} AND status = 'approved'
  `;
  const earliest = rows[0]?.earliest;
  return earliest != null ? String(earliest) : null;
}

async function storedPeriodStarts(halaqahId: number): Promise<Map<KnightKind, Set<string>>> {
  const rows = await db().sql`
    SELECT period_kind, period_start FROM halaqah_knights WHERE halaqah_id = ${halaqahId}
  `;
  const map = new Map<KnightKind, Set<string>>([
    ["week", new Set()],
    ["month", new Set()],
  ]);
  for (const r of rows) {
    const kind = r.period_kind as KnightKind;
    map.get(kind)?.add(r.period_start as string);
  }
  return map;
}

function publicFromPicked(
  period: Pick<KnightPeriod, "start" | "end">,
  knights: ReturnType<typeof pickKnights>,
  closed: boolean,
): PublicKnightPeriod {
  return {
    periodStart: period.start,
    periodEnd: period.end,
    closed,
    knights: knights.map((k) => ({
      studentName: k.name,
      score: k.score,
      hifzPages: k.hifzPages,
      reviewPages: k.reviewPages,
      activeDays: k.activeDays,
    })),
  };
}

async function insertKnightsPeriod(
  halaqahId: number,
  period: KnightPeriod,
  weights: KnightWeights,
  knights: ReturnType<typeof pickKnights>,
): Promise<number> {
  if (knights.length === 0) return 0;
  const payload = JSON.stringify(
    knights.map((k) => ({
      student_id: k.studentId,
      student_name: k.name,
      score: k.score,
      hifz_pages: k.hifzPages,
      review_pages: k.reviewPages,
      active_days: k.activeDays,
    })),
  );
  const inserted = await db().sql`
    INSERT INTO halaqah_knights
      (halaqah_id, period_kind, period_start, period_end, student_id, student_name, score, hifz_pages, review_pages, active_days, weights)
    SELECT ${halaqahId}::int, ${period.kind}::text, ${period.start}::text, ${period.end}::text,
           x.student_id, x.student_name, x.score, x.hifz_pages, x.review_pages, x.active_days, ${JSON.stringify(weights)}::jsonb
    FROM jsonb_to_recordset(${payload}::jsonb)
      AS x(student_id text, student_name text, score numeric, hifz_pages int, review_pages int, active_days int)
    WHERE NOT EXISTS (
      SELECT 1 FROM halaqah_knights k
      WHERE k.halaqah_id = ${halaqahId}::int AND k.period_kind = ${period.kind}::text AND k.period_start = ${period.start}::text
    )
    ON CONFLICT DO NOTHING
    RETURNING student_id
  `;
  return inserted.length;
}

/**
 * يملأ السجل بكل فترة نهائية ضمن آخر ١٢ فترة مُثبتة لكل نوع — كسول وحتمي (FR-115).
 * الفترة المسجَّلة لا تُعاد كتابتها أبداً. فترة بلا ورد معتمد لا تُكتب. لا يُحسب شيء قبل
 * أول ورد معتمد في الحلقة.
 */
export async function ensureClosedKnights(
  halaqahId: number,
  today: string,
  weights: KnightWeights = DEFAULT_KNIGHT_WEIGHTS,
): Promise<{ written: number }> {
  try {
    const earliest = await earliestApprovedWardDate(halaqahId);
    if (earliest == null) return { written: 0 };
    const stored = await storedPeriodStarts(halaqahId);
    let written = 0;
    for (const kind of KNIGHT_KINDS) {
      const have = stored.get(kind) ?? new Set();
      for (const period of recentFinalPeriods(kind, today, 12)) {
        if (have.has(period.start)) continue;
        if (earliest && period.end < earliest) continue;
        written += await insertKnightsPeriod(halaqahId, period, weights, pickKnights(await loadWardStats(halaqahId, period), weights));
      }
    }
    return { written };
  } catch (error) {
    if (isMissingSchemaError(error)) return { written: 0 };
    throw error;
  }
}

type HistoryRow = Record<string, unknown>;

/** يجمّع صفوف السجل (مرتّبة بالفترة تنازلياً) في فترات؛ الفرسان المشتركون = عدة صفوف لفترة واحدة */
export function groupKnightRows(rows: HistoryRow[]): PublicKnightPeriod[] {
  const periods: PublicKnightPeriod[] = [];
  const index = new Map<string, PublicKnightPeriod>();
  for (const r of rows) {
    const start = r.period_start as string;
    let period = index.get(start);
    if (!period) {
      period = { periodStart: start, periodEnd: r.period_end as string, knights: [], closed: true };
      index.set(start, period);
      periods.push(period);
    }
    period.knights.push({
      studentName: r.student_name as string,
      score: Number(r.score),
      hifzPages: Number(r.hifz_pages),
      reviewPages: Number(r.review_pages),
      activeDays: Number(r.active_days),
    });
  }
  for (const p of periods) {
    p.knights.sort((a, b) => b.score - a.score || b.activeDays - a.activeDays || a.studentName.localeCompare(b.studentName, "ar"));
  }
  return periods;
}

/** سجل فرسان نوع واحد: أحدث `periods` فترة أولاً، ولا يُحذف منه شيء */
export async function listKnightHistory(halaqahId: number, kind: KnightKind, periods = 12): Promise<PublicKnightPeriod[]> {
  const rows = await db().sql`
    SELECT period_start, period_end, student_name, score, hifz_pages, review_pages, active_days
    FROM halaqah_knights
    WHERE halaqah_id = ${halaqahId} AND period_kind = ${kind}
      AND period_start IN (
        SELECT DISTINCT period_start FROM halaqah_knights
        WHERE halaqah_id = ${halaqahId} AND period_kind = ${kind}
        ORDER BY period_start DESC
        LIMIT ${periods}
      )
    ORDER BY period_start DESC, score DESC, student_name
  `;
  return groupKnightRows(rows);
}

export type KnightsOverview = {
  current: { week: PublicKnightPeriod | null; month: PublicKnightPeriod | null };
  history: { week: PublicKnightPeriod[]; month: PublicKnightPeriod[] };
};

async function currentKnightPeriod(
  halaqahId: number,
  kind: KnightKind,
  today: string,
  history: PublicKnightPeriod[],
  weights: KnightWeights,
): Promise<PublicKnightPeriod | null> {
  const ended = lastClosedPeriod(kind, today);
  if (!isFinal(ended, today)) {
    const knights = pickKnights(await loadWardStats(halaqahId, ended), weights);
    return knights.length === 0 ? null : publicFromPicked(ended, knights, false);
  }
  return history.find((p) => p.periodStart === ended.start) ?? null;
}

/** يثبّت الفترات النهائية الناقصة ثم يقرأ «الحالي» والسجل — الحالي مؤقت قبل انقضاء مهلة السماح */
export async function getKnightsOverview(
  halaqahId: number,
  today: string,
  weights: KnightWeights = DEFAULT_KNIGHT_WEIGHTS,
): Promise<KnightsOverview> {
  let historyWeek: PublicKnightPeriod[] = [];
  let historyMonth: PublicKnightPeriod[] = [];
  try {
    await ensureClosedKnights(halaqahId, today, weights);
    [historyWeek, historyMonth] = await Promise.all([listKnightHistory(halaqahId, "week"), listKnightHistory(halaqahId, "month")]);
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
  }
  const [currentWeek, currentMonth] = await Promise.all([
    currentKnightPeriod(halaqahId, "week", today, historyWeek, weights),
    currentKnightPeriod(halaqahId, "month", today, historyMonth, weights),
  ]);
  return { current: { week: currentWeek, month: currentMonth }, history: { week: historyWeek, month: historyMonth } };
}
