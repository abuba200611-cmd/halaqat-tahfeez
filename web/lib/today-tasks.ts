/*
  منطق نقي لصفحة «اليوم» (004 / T121–T123): حالة مهام اليوم، حلقة التقدّم،
  شريط الأسبوع وتسمية التاريخ. الأرقام لاتينية كبقية الواجهة. بلا React.
*/
import { HIJRI_MONTH_NAMES, hijriPartsOfISO } from "@/lib/hijri";

export type AttendanceTotals = {
  present: number;
  late: number;
  excused: number;
  absent: number;
  unmarked: number;
};

export function attendanceTotal(c: AttendanceTotals): number {
  return c.present + c.late + c.excused + c.absent + c.unmarked;
}

/** الحضور «تمّ» لما يوجد طلاب ولا أحد بلا تسجيل */
export function isAttendanceDone(c: AttendanceTotals | null): boolean {
  if (!c) return false;
  return attendanceTotal(c) > 0 && c.unmarked === 0;
}

/**
 * هل لمهمة الورد حالة «تمّ»؟ فقط حين يرسل الطلاب أوراداً ويعتمدها المعلّم:
 * «لا شيء ينتظر» تعني أنه أنهى المراجعة. أما حين يسجّل المعلّم الورد بنفسه
 * فالعدد المنتظر صفر دائماً ولا يدل على إنجاز، فلا تُعرض «تمّ».
 */
export function wardsCanComplete(teacherRecords: boolean): boolean {
  return !teacherRecords;
}

/** عدد مهام الحلقة: الحضور دائماً + الورد إن كان له حالة إنجاز (التسميع الآن بلا حالة) */
export function ringTotal(teacherRecords: boolean): number {
  return wardsCanComplete(teacherRecords) ? 2 : 1;
}

/** منجَز الحلقة: الحضور تمّ + (إن كان للورد حالة) لا ورد ينتظر بعد اكتمال التحميل */
export function ringDone(input: { attendanceDone: boolean; newWards: number | null; teacherRecords?: boolean }): number {
  const wardsDone = wardsCanComplete(input.teacherRecords ?? false) && input.newWards === 0;
  return (input.attendanceDone ? 1 : 0) + (wardsDone ? 1 : 0);
}

const WEEKDAY_FORMAT = new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "long", timeZone: "UTC" });
const GREG_FORMAT = new Intl.DateTimeFormat("ar-u-nu-latn", { day: "numeric", month: "long", timeZone: "UTC" });

function noonUTC(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

/** «الثلاثاء 17 جمادى الآخرة 1448 · 8 ديسمبر» ليوم YYYY-MM-DD (يوم الرياض) */
export function todayDateLabel(iso: string): string {
  const h = hijriPartsOfISO(iso);
  const date = noonUTC(iso);
  return `${WEEKDAY_FORMAT.format(date)} ${h.day} ${HIJRI_MONTH_NAMES[h.month - 1]} ${h.year} · ${GREG_FORMAT.format(date)}`;
}

export type WeekStripDay = {
  iso: string;
  weekdayName: string;
  dayNumber: number;
  isToday: boolean;
  hasSession: boolean;
};

function addDays(iso: string, n: number): string {
  const d = noonUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** أحد–خميس من أسبوع اليوم المعطى، مع علامة اليوم وأيام الحلقة */
export function weekStripDays(todayIso: string, sessionDates: ReadonlySet<string>): WeekStripDay[] {
  const sunday = addDays(todayIso, -noonUTC(todayIso).getUTCDay());
  return Array.from({ length: 5 }, (_, i) => {
    const iso = addDays(sunday, i);
    return {
      iso,
      weekdayName: WEEKDAY_FORMAT.format(noonUTC(iso)).replace(/^ال/, ""),
      dayNumber: noonUTC(iso).getUTCDate(),
      isToday: iso === todayIso,
      hasSession: sessionDates.has(iso),
    };
  });
}

/** «+6 عن الماضي» للزيادة، «-2 عن الماضي» للنقصان، null لا فرق/غير معروف */
export function deltaLabel(delta: number | null | undefined): { text: string; positive: boolean } | null {
  if (delta === undefined || delta === null || delta === 0) return null;
  const n = Math.abs(delta).toLocaleString("en");
  return delta > 0 ? { text: `+${n} عن الماضي`, positive: true } : { text: `-${n} عن الماضي`, positive: false };
}

/** «10 ديسمبر» لتاريخ YYYY-MM-DD */
export function dayMonthLabel(iso: string): string {
  return GREG_FORMAT.format(noonUTC(iso));
}
