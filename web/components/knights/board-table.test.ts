import { describe, expect, it } from "vitest";
import { DEFAULT_SORT, nextSort, sortRows, type BoardRowData } from "./board-table";

const row = (studentId: string, name: string, over: Partial<BoardRowData> = {}): BoardRowData => ({
  studentId,
  name,
  score: 0,
  hifzPages: 0,
  reviewPages: 0,
  activeDays: 0,
  attendanceRate: null,
  lateCount: 0,
  recitationRegularity: null,
  ...over,
});

const ids = (rows: BoardRowData[]) => rows.map((r) => r.studentId);

describe("لوحة المتميزين — الفرز", () => {
  const rows = [
    row("a", "طالب أ", { score: 5, attendanceRate: 80, lateCount: 3 }),
    row("b", "طالب ب", { score: 9, attendanceRate: null, lateCount: 0 }),
    row("c", "طالب ج", { score: 7, attendanceRate: 100, lateCount: 1, recitationRegularity: 50 }),
  ];

  it("الافتراضي الدرجة تنازلياً", () => {
    expect(DEFAULT_SORT).toEqual({ key: "score", dir: "desc" });
    expect(ids(sortRows(rows, DEFAULT_SORT))).toEqual(["b", "c", "a"]);
  });

  it("عمود «التأخر» يُفرز مستقلاً عن الحضور", () => {
    expect(ids(sortRows(rows, { key: "lateCount", dir: "desc" }))).toEqual(["a", "c", "b"]);
    expect(ids(sortRows(rows, { key: "lateCount", dir: "asc" }))).toEqual(["b", "c", "a"]);
  });

  it("«لا بيانات» (null) في الآخر في الاتجاهين", () => {
    expect(ids(sortRows(rows, { key: "attendanceRate", dir: "desc" }))).toEqual(["c", "a", "b"]);
    expect(ids(sortRows(rows, { key: "attendanceRate", dir: "asc" }))).toEqual(["a", "c", "b"]);
  });

  it("الاسم تصاعدي، ولا يغيّر المصفوفة الأصلية", () => {
    const copy = [...rows];
    expect(ids(sortRows(rows, { key: "name", dir: "asc" }))).toEqual(["a", "b", "c"]);
    expect(rows).toEqual(copy);
  });

  it("نقرة جديدة: الأرقام تنازلي والاسم تصاعدي، والنقرة الثانية تعكس", () => {
    expect(nextSort(DEFAULT_SORT, "lateCount")).toEqual({ key: "lateCount", dir: "desc" });
    expect(nextSort(DEFAULT_SORT, "name")).toEqual({ key: "name", dir: "asc" });
    expect(nextSort(DEFAULT_SORT, "score")).toEqual({ key: "score", dir: "asc" });
  });
});
