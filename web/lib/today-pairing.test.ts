import { describe, expect, it } from "vitest";
import type { AttendanceStatus } from "./attendance";
import type { SavedScheduleDay } from "./schedule";
import { resolveTodayPairs } from "./today-pairing";
import type { Student } from "./types";

/** طالب وهمي بحفظ يغطّي الصفحات 1–100 وإتقان متساوٍ، فيصلح للمطابقة بأي شريك */
function student(n: number, overrides: Partial<Student> = {}): Student {
  return {
    id: `s${n}`,
    name: `طالب ${n}`,
    group: "",
    ranges: [{ from: 1, to: 100, monthsAgo: 6 }],
    mastery: {},
    active: true,
    rating: 0,
    ...overrides,
  };
}

const row = (n: number, status: AttendanceStatus | null) => ({ studentId: `s${n}`, status });

const students = (count: number) => Array.from({ length: count }, (_, i) => student(i + 1));

function idsOf(result: ReturnType<typeof resolveTodayPairs>): string[] {
  return [...result.pairs.flatMap((p) => [p.a.id, p.b.id]), ...result.unmatched.map((s) => s.id)];
}

describe("resolveTodayPairs — من يسمّع الآن بلا جدول شهري", () => {
  it("(أ) جدول معتمد لليوم ⇒ يُرجَع كما هو بمصدر saved", () => {
    const savedToday: SavedScheduleDay = {
      date: "2026-11-30",
      dayNumber: 30,
      weekdayName: "الإثنين",
      pairs: [{ a: { id: "s1", name: "طالب 1" }, b: { id: "s2", name: "طالب 2" }, overlapJuz: [1] }],
      unmatched: [{ id: "s3", name: "طالب 3" }],
    };
    const result = resolveTodayPairs({ students: students(3), attendanceRows: [], savedToday });
    expect(result.source).toBe("saved");
    expect(result.pairs).toEqual(savedToday.pairs);
    expect(result.unmatched).toEqual(savedToday.unmatched);
  });

  it("(ب) بلا جدول ⇒ أزواج فورية من النشطين بمصدر instant", () => {
    const result = resolveTodayPairs({ students: students(4), attendanceRows: [], savedToday: null });
    expect(result.source).toBe("instant");
    expect(result.pairs).toHaveLength(2);
    expect(result.unmatched).toHaveLength(0);
    expect(result.reason).toBeUndefined();
  });

  it("الطالب غير النشط لا يدخل الأزواج", () => {
    const list = [...students(3), student(4, { active: false })];
    const result = resolveTodayPairs({ students: list, attendanceRows: [], savedToday: null });
    expect(idsOf(result)).not.toContain("s4");
    expect(idsOf(result).sort()).toEqual(["s1", "s2", "s3"]);
  });

  it("(ج) من سُجّل غائباً أو مستأذناً يُستثنى", () => {
    const rows = [row(1, "present"), row(2, "absent"), row(3, "excused"), row(4, "late"), row(5, "present")];
    const result = resolveTodayPairs({ students: students(5), attendanceRows: rows, savedToday: null });
    const ids = idsOf(result);
    expect(ids).not.toContain("s2");
    expect(ids).not.toContain("s3");
    expect(ids.sort()).toEqual(["s1", "s4", "s5"]);
  });

  it("(د) لا حضور مسجّل بعد ⇒ كل النشطين (الصفوف بلا حالة لا تستثني أحداً)", () => {
    const rows = [row(1, null), row(2, null), row(3, null), row(4, null)];
    const result = resolveTodayPairs({ students: students(4), attendanceRows: rows, savedToday: null });
    expect(idsOf(result).sort()).toEqual(["s1", "s2", "s3", "s4"]);
    expect(result.pairs).toHaveLength(2);
  });

  it("من لم يُسجَّل بعد يبقى مع الحاضرين إن سُجّل غيره", () => {
    const rows = [row(1, "present"), row(2, "absent"), row(3, null), row(4, null)];
    const result = resolveTodayPairs({ students: students(4), attendanceRows: rows, savedToday: null });
    expect(idsOf(result).sort()).toEqual(["s1", "s3", "s4"]);
  });

  it("(هـ) أقل من طالبين ⇒ لا أزواج وسبب too_few", () => {
    for (const count of [0, 1]) {
      const result = resolveTodayPairs({ students: students(count), attendanceRows: [], savedToday: null });
      expect(result.pairs).toEqual([]);
      expect(result.reason).toBe("too_few");
      expect(result.source).toBe("instant");
    }
  });

  it("حضر واحد فقط من كثيرين ⇒ too_few أيضاً", () => {
    const rows = [row(1, "present"), row(2, "absent"), row(3, "absent")];
    const result = resolveTodayPairs({ students: students(3), attendanceRows: rows, savedToday: null });
    expect(result.pairs).toEqual([]);
    expect(result.reason).toBe("too_few");
    expect(result.unmatched.map((s) => s.id)).toEqual(["s1"]);
  });

  it("(و) عدد فردي ⇒ واحد في بلا شريك", () => {
    const result = resolveTodayPairs({ students: students(5), attendanceRows: [], savedToday: null });
    expect(result.pairs).toHaveLength(2);
    expect(result.unmatched).toHaveLength(1);
  });

  it("(ز) لا طالب يتكرر في زوجين ولا بين الأزواج وبلا شريك", () => {
    const result = resolveTodayPairs({ students: students(9), attendanceRows: [], savedToday: null });
    const ids = idsOf(result);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(9);
  });

  it("طلاب بلا مقرر مشترك كافٍ يصيرون بلا شريك بدل أزواج وهمية", () => {
    const far = [
      student(1, { ranges: [{ from: 1, to: 100, monthsAgo: 1 }] }),
      student(2, { ranges: [{ from: 300, to: 400, monthsAgo: 1 }] }),
    ];
    const result = resolveTodayPairs({ students: far, attendanceRows: [], savedToday: null });
    expect(result.pairs).toEqual([]);
    expect(result.unmatched).toHaveLength(2);
    expect(result.reason).toBeUndefined();
  });

  it("الأزواج تحمل اسمين ومعرّفين فقط (بلا نسخة كاملة من الطالب)", () => {
    const result = resolveTodayPairs({ students: students(2), attendanceRows: [], savedToday: null });
    const [pair] = result.pairs;
    expect(Object.keys(pair.a).sort()).toEqual(["id", "name"]);
    expect(pair.overlapJuz.length).toBeGreaterThan(0);
  });

  it("إعادة الترتيب: تجنّب أزواج النتيجة السابقة عند وجود بديل", () => {
    const first = resolveTodayPairs({ students: students(4), attendanceRows: [], savedToday: null });
    const second = resolveTodayPairs({
      students: students(4),
      attendanceRows: [],
      savedToday: null,
      previous: first,
    });
    const key = (p: { a: { id: string }; b: { id: string } }) => [p.a.id, p.b.id].sort().join("|");
    const firstKeys = new Set(first.pairs.map(key));
    expect(second.pairs).toHaveLength(2);
    for (const p of second.pairs) expect(firstKeys.has(key(p))).toBe(false);
  });

  it("إعادة الترتيب مع جدول معتمد تتجاهل الجدول وتولّد فورياً", () => {
    const savedToday: SavedScheduleDay = {
      date: "2026-11-30",
      dayNumber: 30,
      weekdayName: "الإثنين",
      pairs: [],
      unmatched: [],
    };
    const result = resolveTodayPairs({
      students: students(4),
      attendanceRows: [],
      savedToday,
      forceInstant: true,
    });
    expect(result.source).toBe("instant");
    expect(result.pairs).toHaveLength(2);
  });
});
