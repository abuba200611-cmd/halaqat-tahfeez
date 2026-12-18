import { describe, expect, it } from "vitest";
import {
  ARIF_BADGE_LABEL,
  countAttendance,
  isArifRecorded,
  isAttendanceStatus,
  isValidAttendanceDate,
  mergeDayAttendance,
  summarizeAttendance,
} from "./attendance";

describe("التحقق من المدخلات (STEP 62)", () => {
  it("الحالات: الأربع فقط", () => {
    for (const s of ["present", "late", "excused", "absent"]) expect(isAttendanceStatus(s)).toBe(true);
    for (const s of ["", "PRESENT", "sick", null, 1, undefined]) expect(isAttendanceStatus(s)).toBe(false);
  });

  it("التاريخ: صيغة وتقويم صحيحان فقط", () => {
    expect(isValidAttendanceDate("2026-10-20")).toBe(true);
    for (const d of ["2026-2-3", "20261020", "2026-02-31", "2026-13-01", "", null, 5, "2026-10-20x"]) {
      expect(isValidAttendanceDate(d)).toBe(false);
    }
  });
});

describe("mergeDayAttendance — الحضور الضمني من الورد (STEP 62)", () => {
  const students = [
    { id: "a", name: "أحمد" },
    { id: "b", name: "بدر" },
    { id: "c", name: "جاسم" },
  ];

  it("طالب أرسل ورداً بلا صفّ مخزَّن: حاضر ضمنياً", () => {
    const rows = mergeDayAttendance(students, [], ["a"]);
    expect(rows[0]).toMatchObject({ studentId: "a", status: "present", implicit: true });
    expect(rows[1]).toMatchObject({ studentId: "b", status: null, implicit: false });
  });

  it("الصفّ المخزَّن يغلب الضمني (غائب رغم وجود ورد) ويحمل ملاحظته", () => {
    const rows = mergeDayAttendance(students, [{ studentId: "a", status: "absent", note: "مريض" }], ["a"]);
    expect(rows[0]).toMatchObject({ status: "absent", implicit: false, note: "مريض" });
  });

  it("العدّادات تحسب غير المحدَّد", () => {
    const rows = mergeDayAttendance(students, [{ studentId: "b", status: "late", note: null }], ["a"]);
    expect(countAttendance(rows)).toEqual({ present: 1, late: 1, excused: 0, absent: 0, unmarked: 1 });
  });
});

describe("summarizeAttendance — آخر ٣٠ يوماً", () => {
  const today = "2026-10-30";

  it("بلا بيانات: null ولا قسمة على صفر", () => {
    expect(summarizeAttendance([], [], today)).toMatchObject({ days: 0, presentPct: null });
  });

  it("يحسب النسبة (حاضر+متأخر) والغياب، والورد يُحسب حضوراً ضمنياً، والصفّ المخزَّن يغلب", () => {
    const s = summarizeAttendance(
      [
        { date: "2026-10-29", status: "absent" },
        { date: "2026-10-28", status: "late" },
        { date: "2026-10-27", status: "excused" },
      ],
      ["2026-10-29", "2026-10-26"],
      today,
    );
    expect(s).toMatchObject({ days: 4, present: 1, late: 1, excused: 1, absent: 1, presentPct: 50 });
  });

  it("يتجاهل ما خارج النافذة والمستقبل", () => {
    const s = summarizeAttendance(
      [
        { date: "2026-09-30", status: "absent" }, // قبل ٣٠ يوماً
        { date: "2026-10-31", status: "absent" }, // مستقبل
        { date: "2026-10-01", status: "present" }, // أول يوم بالنافذة
      ],
      [],
      today,
    );
    expect(s).toMatchObject({ days: 1, present: 1, absent: 0, presentPct: 100 });
  });
});


describe("mergeDayAttendance — تسجيل الرمز (qr_attendance)", () => {
  const students = [{ id: "a", name: "أ" }];
  it("صفّ حاضر مصدره qr يحمل viaQr ووقته", () => {
    const rows = mergeDayAttendance(
      students,
      [{ studentId: "a", status: "present", note: null, source: "qr", at: "2026-10-19T05:00:00.000Z" }],
      [],
    );
    expect(rows[0]).toMatchObject({ status: "present", viaQr: true, at: "2026-10-19T05:00:00.000Z" });
  });
  it("قرار المعلّم المختلف أو التسجيل اليدوي بلا viaQr", () => {
    expect(
      mergeDayAttendance(students, [{ studentId: "a", status: "absent", note: null, source: "qr" }], [])[0],
    ).not.toHaveProperty("viaQr");
    expect(mergeDayAttendance(students, [{ studentId: "a", status: "present", note: null }], [])[0]).not.toHaveProperty(
      "viaQr",
    );
  });
});

describe("mergeDayAttendance — تسجيل العريف (009 US8، FR-067)", () => {
  const students = [{ id: "a", name: "أ" }];
  it("الوسم نصّه «سجّله العريف»", () => {
    expect(ARIF_BADGE_LABEL).toBe("سجّله العريف");
  });
  it("صفّ مصدره arif ومعه معرّف العريف يحمل viaArif لكل الحالات الأربع", () => {
    for (const status of ["present", "late", "excused", "absent"] as const) {
      const rows = mergeDayAttendance(
        students,
        [{ studentId: "a", status, note: null, source: "arif", recordedByStudent: "arif1" }],
        [],
      );
      expect(rows[0]).toMatchObject({ status, viaArif: true });
    }
  });
  it("بلا معرّف عريف، أو مصدر آخر (تعديل المعلّم/QR/يدوي) ⇒ لا وسم", () => {
    expect(isArifRecorded({ source: "arif", recordedByStudent: null })).toBe(false);
    expect(isArifRecorded({ source: "arif" })).toBe(false);
    expect(isArifRecorded({ source: null, recordedByStudent: "arif1" })).toBe(false);
    expect(isArifRecorded({ source: "qr", recordedByStudent: "arif1" })).toBe(false);
    for (const source of ["qr", null, undefined]) {
      expect(
        mergeDayAttendance(students, [{ studentId: "a", status: "late", note: null, source, recordedByStudent: null }], [])[0],
      ).not.toHaveProperty("viaArif");
    }
  });
  it("الوسم لا يظهر لحضور ضمني من ورد ولا يكسر الحقول القائمة", () => {
    const rows = mergeDayAttendance(students, [], ["a"]);
    expect(rows[0]).toEqual({ studentId: "a", name: "أ", status: "present", implicit: true, note: "" });
  });
});
