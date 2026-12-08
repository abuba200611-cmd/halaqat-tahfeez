import { describe, expect, it } from "vitest";
import { deltaLabel, isAttendanceDone, ringDone, ringTotal, todayDateLabel, weekStripDays } from "./today-tasks";

const counts = (o: Partial<Record<"present" | "late" | "excused" | "absent" | "unmarked", number>>) => ({
  present: 0,
  late: 0,
  excused: 0,
  absent: 0,
  unmarked: 0,
  ...o,
});

describe("isAttendanceDone", () => {
  it("تمّ لما الكل مسجَّل", () => {
    expect(isAttendanceDone(counts({ present: 10, absent: 2 }))).toBe(true);
  });
  it("لم يتمّ مع وجود غير مسجَّلين", () => {
    expect(isAttendanceDone(counts({ present: 10, unmarked: 1 }))).toBe(false);
  });
  it("لم يتمّ بلا طلاب أو أثناء التحميل", () => {
    expect(isAttendanceDone(counts({}))).toBe(false);
    expect(isAttendanceDone(null)).toBe(false);
  });
});

describe("ringDone", () => {
  it("يعدّ الحضور والورد فقط", () => {
    expect(ringDone({ attendanceDone: true, newWards: 0 })).toBe(2);
    expect(ringDone({ attendanceDone: true, newWards: 3 })).toBe(1);
    expect(ringDone({ attendanceDone: false, newWards: 0 })).toBe(1);
    expect(ringDone({ attendanceDone: false, newWards: null })).toBe(0);
  });
});

describe("weekStripDays", () => {
  it("أحد–خميس مع تمييز اليوم وأيام الحلقة (الثلاثاء 2026-12-08)", () => {
    const days = weekStripDays("2026-12-08", new Set(["2026-12-06", "2026-12-08"]));
    expect(days.map((d) => d.iso)).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]);
    expect(days.filter((d) => d.isToday).map((d) => d.dayNumber)).toEqual([8]);
    expect(days.map((d) => d.hasSession)).toEqual([true, false, true, false, false]);
  });
  it("الجمعة والسبت يرجعان لأسبوعهما (أحد قبلها)", () => {
    expect(weekStripDays("2026-12-11", new Set())[0].iso).toBe("2026-12-06");
  });
});

describe("deltaLabel", () => {
  it("زيادة ونقصان وبلا فرق", () => {
    expect(deltaLabel(6)).toEqual({ text: "+6 عن الماضي", positive: true });
    expect(deltaLabel(-2)).toEqual({ text: "-2 عن الماضي", positive: false });
    expect(deltaLabel(0)).toBeNull();
    expect(deltaLabel(null)).toBeNull();
  });
});

describe("todayDateLabel", () => {
  it("هجري وميلادي", () => {
    const label = todayDateLabel("2026-12-08");
    expect(label).toContain("·");
    expect(label).toContain("1448");
  });
});

describe("ringDone / ringTotal حين يسجّل المعلّم الورد بنفسه", () => {
  it("لا يُحتسب الورد منجزاً ولا يدخل في المجموع", () => {
    expect(ringTotal(true)).toBe(1);
    expect(ringTotal(false)).toBe(2);
    expect(ringDone({ attendanceDone: false, newWards: 0, teacherRecords: true })).toBe(0);
    expect(ringDone({ attendanceDone: true, newWards: 0, teacherRecords: true })).toBe(1);
  });
});
