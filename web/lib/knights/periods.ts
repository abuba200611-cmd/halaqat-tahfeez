/*
  فترات فارس الأسبوع/الشهر (FR-111، research R12): أسبوع الأحد–السبت وشهر ميلادي كاملان.
  حساب نقي على نصوص YYYY-MM-DD (UTC تقويمي) بلا Date محلي؛ «اليوم» يُمرَّر من المستدعي
  (riyadhTodayISO بتقويم الرياض) فلا يعتمد هذا الملف على الساعة ولا على المنطقة الزمنية.
*/

export const KNIGHT_KINDS = ["week", "month"] as const;
export type KnightKind = (typeof KNIGHT_KINDS)[number];

export type KnightPeriod = { kind: KnightKind; start: string; end: string };

/** أيام السماح بعد انتهاء الفترة قبل تثبيت الفارس في السجل (FR-115) */
export const KNIGHT_GRACE_DAYS = 3;

const DAY_MS = 86_400_000;

function toMs(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}
function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** YYYY-MM-DD صالح تقويمياً (يرفض 2026-02-31 وصيغ غير صارمة) */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toMs(value);
  return !Number.isNaN(ms) && fromMs(ms) === value;
}

export function isKnightKind(value: unknown): value is KnightKind {
  return value === "week" || value === "month";
}

export function addDays(iso: string, days: number): string {
  return fromMs(toMs(iso) + days * DAY_MS);
}

/** الأسبوع (الأحد–السبت) الذي يحوي التاريخ */
export function weekPeriod(date: string): KnightPeriod {
  const dow = new Date(toMs(date)).getUTCDay(); // 0 = الأحد
  const start = addDays(date, -dow);
  return { kind: "week", start, end: addDays(start, 6) };
}

/** الشهر الميلادي الذي يحوي التاريخ */
export function monthPeriod(date: string): KnightPeriod {
  const [y, m] = date.split("-").map(Number);
  const start = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { kind: "month", start, end: `${start.slice(0, 8)}${String(lastDay).padStart(2, "0")}` };
}

export function periodContaining(kind: KnightKind, date: string): KnightPeriod {
  return kind === "week" ? weekPeriod(date) : monthPeriod(date);
}

/** الفترة السابقة مباشرة لفترة معطاة */
export function previousPeriod(period: KnightPeriod): KnightPeriod {
  return periodContaining(period.kind, addDays(period.start, -1));
}

/** انتهت الفترة تقويمياً (period_end < today) — ليس بالضرورة جاهزة للتثبيت */
export function isClosed(period: KnightPeriod, today: string): boolean {
  return period.end < today;
}

/** جاهزة للتثبيت: اليوم بعد نهاية الفترة بأكثر من KNIGHT_GRACE_DAYS */
export function isFinal(period: KnightPeriod, today: string): boolean {
  return today > addDays(period.end, KNIGHT_GRACE_DAYS);
}

/** آخر فترة انتهت تقويمياً من النوع المعطى بالنسبة لليوم */
export function lastClosedPeriod(kind: KnightKind, today: string): KnightPeriod {
  const current = periodContaining(kind, today);
  return previousPeriod(current);
}

/** أحدث `limit` فترة مُثبتة (نهائية) قبل اليوم */
export function recentFinalPeriods(kind: KnightKind, today: string, limit = 12): KnightPeriod[] {
  const out: KnightPeriod[] = [];
  let cursor = lastClosedPeriod(kind, today);
  for (let step = 0; step < 520 && out.length < limit; step++) {
    if (isFinal(cursor, today)) out.push(cursor);
    cursor = previousPeriod(cursor);
  }
  return out;
}

/** عدد أيام الفترة (للأسبوع ٧ دائماً) */
export function periodLengthDays(period: KnightPeriod): number {
  return Math.round((toMs(period.end) - toMs(period.start)) / DAY_MS) + 1;
}
