import { describe, expect, it } from "vitest";
import { summarizeAttendance, type AttendanceStatus } from "@/lib/attendance";
import {
  DEFAULT_KNIGHT_WEIGHTS,
  computeBoard,
  computeScore,
  pickKnights,
  rankStudents,
  summarizePeriodAttendance,
  type BoardStudentInput,
  type StudentWardStats,
} from "./score";

const stat = (id: string, name: string, hifzPages: number, reviewPages: number, activeDays: number): StudentWardStats => ({
  studentId: id,
  name,
  hifzPages,
  reviewPages,
  activeDays,
});

describe("computeScore", () => {
  it("الأوزان الافتراضية متساوية: حفظ + مراجعة", () => {
    expect(DEFAULT_KNIGHT_WEIGHTS).toEqual({ hifz: 1, review: 1 });
    expect(computeScore({ hifzPages: 3, reviewPages: 4 }, DEFAULT_KNIGHT_WEIGHTS)).toBe(7);
  });
  it("وزن مخصّص من موضع واحد", () => {
    expect(computeScore({ hifzPages: 3, reviewPages: 4 }, { hifz: 2, review: 0.5 })).toBe(8);
  });
});

describe("pickKnights — اختيار الفارس", () => {
  it("الأعلى درجة يفوز (حفظ ومراجعة معاً)", () => {
    const k = pickKnights([stat("a", "طالب أ", 5, 0, 2), stat("b", "طالب ب", 2, 4, 3)], DEFAULT_KNIGHT_WEIGHTS);
    expect(k.map((s) => s.studentId)).toEqual(["b"]);
    expect(k[0].score).toBe(6);
  });
  it("مراجعة بلا حفظ وحفظ بلا مراجعة يُحتسبان", () => {
    expect(pickKnights([stat("a", "طالب أ", 0, 4, 1)], DEFAULT_KNIGHT_WEIGHTS)[0].score).toBe(4);
    expect(pickKnights([stat("a", "طالب أ", 4, 0, 1)], DEFAULT_KNIGHT_WEIGHTS)[0].score).toBe(4);
  });
  it("تعادل الدرجة يُكسر بالأكثر أياماً فيها ورد معتمد", () => {
    const k = pickKnights([stat("a", "طالب أ", 4, 0, 1), stat("b", "طالب ب", 2, 2, 3)], DEFAULT_KNIGHT_WEIGHTS);
    expect(k.map((s) => s.studentId)).toEqual(["b"]);
  });
  it("تعادل الدرجة والأيام = فرسان مشتركون (لا عشوائية ولا ترتيب أسماء)", () => {
    const k = pickKnights(
      [stat("b", "طالب ب", 3, 1, 2), stat("a", "طالب أ", 1, 3, 2), stat("c", "طالب ج", 1, 1, 2)],
      DEFAULT_KNIGHT_WEIGHTS,
    );
    expect(k.map((s) => s.studentId).sort()).toEqual(["a", "b"]);
  });
  it("لا ورد معتمد في الفترة ⇒ لا فارس", () => {
    expect(pickKnights([stat("a", "طالب أ", 0, 0, 0), stat("b", "طالب ب", 0, 0, 0)], DEFAULT_KNIGHT_WEIGHTS)).toEqual([]);
    expect(pickKnights([], DEFAULT_KNIGHT_WEIGHTS)).toEqual([]);
  });
  it("حتمي: نفس المدخلات بأي ترتيب = نفس الفرسان", () => {
    const rows = [stat("a", "طالب أ", 2, 2, 2), stat("b", "طالب ب", 2, 2, 2), stat("c", "طالب ج", 1, 0, 1)];
    const one = pickKnights(rows, DEFAULT_KNIGHT_WEIGHTS).map((s) => s.studentId);
    const two = pickKnights([...rows].reverse(), DEFAULT_KNIGHT_WEIGHTS).map((s) => s.studentId);
    expect(two).toEqual(one);
  });
  it("الحضور لا يدخل أبداً في الاختيار (الدالة لا تستقبله)", () => {
    const k = pickKnights([stat("a", "طالب أ", 5, 0, 2), stat("b", "طالب ب", 4, 0, 2)], DEFAULT_KNIGHT_WEIGHTS);
    expect(k.map((s) => s.studentId)).toEqual(["a"]);
  });
});

describe("rankStudents", () => {
  it("الدرجة ثم الأيام ثم الاسم للعرض", () => {
    const r = rankStudents(
      [stat("c", "طالب ج", 1, 0, 1), stat("a", "طالب أ", 1, 0, 1), stat("b", "طالب ب", 5, 0, 1)],
      DEFAULT_KNIGHT_WEIGHTS,
    );
    expect(r.map((s) => s.studentId)).toEqual(["b", "a", "c"]);
  });
});

describe("summarizePeriodAttendance — نفس قاعدة summarizeAttendance", () => {
  const stored = (date: string, status: AttendanceStatus) => ({ date, status });

  it("المتأخر يُحسب حاضراً", () => {
    const r = summarizePeriodAttendance([stored("2026-12-13", "present"), stored("2026-12-14", "late")], [], "2026-12-13", "2026-12-19");
    expect(r).toMatchObject({ countedDays: 2, late: 1, rate: 100 });
  });
  it("المستأذن يُحسب يوماً لكنه ليس حضوراً ولا غياباً", () => {
    const r = summarizePeriodAttendance([stored("2026-12-13", "present"), stored("2026-12-14", "excused")], [], "2026-12-13", "2026-12-19");
    expect(r).toMatchObject({ countedDays: 2, excused: 1, absent: 0, rate: 50 });
  });
  it("الحضور الضمني: يوم ورد بلا صفّ مخزَّن يُحسب حاضراً، والصفّ المخزَّن يغلب", () => {
    const r = summarizePeriodAttendance(
      [stored("2026-12-14", "absent")],
      ["2026-12-13", "2026-12-14"],
      "2026-12-13",
      "2026-12-19",
    );
    expect(r).toMatchObject({ countedDays: 2, present: 1, absent: 1, rate: 50 });
  });
  it("خارج الفترة لا يُحسب", () => {
    const r = summarizePeriodAttendance([stored("2026-12-12", "present")], ["2026-12-20"], "2026-12-13", "2026-12-19");
    expect(r).toMatchObject({ countedDays: 0, rate: null });
  });
  it("يطابق summarizeAttendance حين تغطي النافذةُ الفترةَ نفسها (لا اختلاف بين اللوحة وبطاقة الطالب)", () => {
    const rows = [
      stored("2026-12-13", "present"),
      stored("2026-12-14", "late"),
      stored("2026-12-15", "excused"),
      stored("2026-12-16", "absent"),
      stored("2026-12-17", "late"),
    ];
    const wards = ["2026-12-13", "2026-12-18", "2026-12-19"];
    const mine = summarizePeriodAttendance(rows, wards, "2026-12-13", "2026-12-19");
    const theirs = summarizeAttendance(rows, wards, "2026-12-19");
    expect(mine.countedDays).toBe(theirs.days);
    expect(mine.present).toBe(theirs.present);
    expect(mine.late).toBe(theirs.late);
    expect(mine.excused).toBe(theirs.excused);
    expect(mine.absent).toBe(theirs.absent);
    expect(mine.rate).toBe(theirs.presentPct);
  });
});

describe("computeBoard", () => {
  const base = { periodStart: "2026-12-13", periodEnd: "2026-12-19" };
  const student = (over: Partial<BoardStudentInput> & { studentId: string; name: string }): BoardStudentInput => ({
    hifzPages: 0,
    reviewPages: 0,
    activeDays: 0,
    attendance: [],
    wardDates: [],
    ...over,
  });

  it("الصفوف: الدرجة والحضور والتأخر والانتظام، مرتّبة افتراضياً بالدرجة", () => {
    const board = computeBoard({
      ...base,
      classDays: 4,
      students: [
        student({ studentId: "b", name: "طالب ب", hifzPages: 1, activeDays: 1 }),
        student({
          studentId: "a",
          name: "طالب أ",
          hifzPages: 3,
          reviewPages: 2,
          activeDays: 2,
          attendance: [
            { date: "2026-12-13", status: "present" },
            { date: "2026-12-14", status: "late" },
            { date: "2026-12-15", status: "excused" },
            { date: "2026-12-16", status: "absent" },
          ],
        }),
      ],
    });
    expect(board.empty).toBe(false);
    expect(board.classDays).toBe(4);
    expect(board.rows.map((r) => r.studentId)).toEqual(["a", "b"]);
    expect(board.rows[0]).toEqual({
      studentId: "a",
      name: "طالب أ",
      score: 5,
      hifzPages: 3,
      reviewPages: 2,
      activeDays: 2,
      attendanceRate: 50,
      lateCount: 1,
      recitationRegularity: 50,
    });
    // طالب بلا صفوف حضور ولا أوراد في الأيام: لا أيام محسوبة ⇒ null لا صفر مضلّل
    expect(board.rows[1].attendanceRate).toBeNull();
    expect(board.rows[1].lateCount).toBe(0);
  });

  it("classDays = 0 ⇒ نسبة الحضور والانتظام null", () => {
    const board = computeBoard({
      ...base,
      classDays: 0,
      students: [student({ studentId: "a", name: "طالب أ", hifzPages: 2, activeDays: 1, wardDates: ["2026-12-14"] })],
    });
    expect(board.rows[0].attendanceRate).toBeNull();
    expect(board.rows[0].recitationRegularity).toBeNull();
    expect(board.empty).toBe(false);
  });

  it("لا انعقاد ولا ورد ⇒ empty", () => {
    const board = computeBoard({ ...base, classDays: 0, students: [student({ studentId: "a", name: "طالب أ" })] });
    expect(board.empty).toBe(true);
  });

  it("الانتظام مسقوف بـ١٠٠٪", () => {
    const board = computeBoard({
      ...base,
      classDays: 1,
      students: [student({ studentId: "a", name: "طالب أ", hifzPages: 2, activeDays: 3 })],
    });
    expect(board.rows[0].recitationRegularity).toBe(100);
  });

  it("الحضور لا يغيّر الدرجة ولا الترتيب", () => {
    const mk = (status: AttendanceStatus) =>
      computeBoard({
        ...base,
        classDays: 1,
        students: [
          student({ studentId: "a", name: "طالب أ", hifzPages: 3, activeDays: 1, attendance: [{ date: "2026-12-13", status }] }),
          student({ studentId: "b", name: "طالب ب", hifzPages: 2, activeDays: 1, attendance: [{ date: "2026-12-13", status: "present" }] }),
        ],
      });
    expect(mk("absent").rows.map((r) => [r.studentId, r.score])).toEqual(mk("present").rows.map((r) => [r.studentId, r.score]));
  });

  it("الأوزان المخصّصة تنعكس في الدرجة", () => {
    const board = computeBoard({
      ...base,
      classDays: 1,
      weights: { hifz: 2, review: 1 },
      students: [student({ studentId: "a", name: "طالب أ", hifzPages: 2, reviewPages: 1, activeDays: 1 })],
    });
    expect(board.rows[0].score).toBe(5);
  });
});
