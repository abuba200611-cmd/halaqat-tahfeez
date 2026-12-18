import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US8 — طبقة الحضور بمحاكاة db().sql (لا اتصال بقاعدة حقيقية). نثبّت: الحالات الأربع للعريف،
  شرط القفل داخل الاستعلام (معلّم/QR)، القراءة الدنيا لقائمة العريف، ووسم recordedByStudent بتسامح مع غياب المخطط.
*/

const sqlMock = vi.fn();
vi.mock("./db", () => ({ db: () => ({ sql: sqlMock }) }));

import { getDayAttendanceData, listDayForStudentDuty, setAttendance, setAttendanceAsStudent } from "./attendance-db";

const text = (call: unknown[]) => (call[0] as readonly string[]).join("?").replace(/\s+/g, " ").trim();
const missing = () => Object.assign(new Error("missing"), { code: "42703" });
const missingWrapped = () => Object.assign(new Error("Failed query: UPDATE attendance"), { cause: { code: "42703" } });

beforeEach(() => {
  sqlMock.mockReset();
});

describe("setAttendanceAsStudent", () => {
  it("يقبل الحالات الأربع ويكتب مصدر arif ومعرّف العريف بلا معلّم ولا ملاحظة", async () => {
    sqlMock.mockResolvedValue([{ found: 1, written: 1, previous: null }]);
    for (const status of ["present", "late", "excused", "absent"] as const) {
      expect(await setAttendanceAsStudent(7, "arif1", "s2", "2026-12-14", status)).toEqual({ ok: true, previous: null });
    }
    const call = sqlMock.mock.calls[0];
    const sql = text(call);
    expect(sql).toContain("'arif'");
    expect(sql).toContain("recorded_by_student");
    expect(sql).toMatch(/recorded_by, .*updated_at\) SELECT .*NULL, .*now\(\)/);
    expect(sql).not.toContain("note");
    // الحلقة والطالب والتاريخ والحالة والعريف كلها معاملات (لا دمج نصوص)
    expect(call.slice(1)).toEqual(expect.arrayContaining([7, "s2", "2026-12-14", "arif1"]));
  });

  it("شرط القفل داخل الاستعلام: لا يحدّث صفّ معلّم ولا QR", async () => {
    sqlMock.mockResolvedValue([{ found: 1, written: 1, previous: null }]);
    await setAttendanceAsStudent(7, "arif1", "s2", "2026-12-14", "absent");
    const sql = text(sqlMock.mock.calls[0]);
    expect(sql).toContain("WHERE attendance.recorded_by IS NULL");
    expect(sql).toContain("attendance.checkin_source IS DISTINCT FROM 'qr'");
  });

  it("طالب غير موجود/موقوف/محذوف/من حلقة أخرى ⇒ not_found", async () => {
    sqlMock.mockResolvedValue([{ found: 0, written: 0, previous: null }]);
    expect(await setAttendanceAsStudent(7, "arif1", "x", "2026-12-14", "present")).toEqual({ ok: false, reason: "not_found" });
    expect(text(sqlMock.mock.calls[0])).toContain("s.active AND s.deleted_at IS NULL");
  });

  it("صفّ معلّم أو QR (موجود ولم يُكتب) ⇒ locked", async () => {
    sqlMock.mockResolvedValue([{ found: 1, written: 0, previous: "present" }]);
    expect(await setAttendanceAsStudent(7, "arif1", "s2", "2026-12-14", "absent")).toEqual({ ok: false, reason: "locked" });
  });

  it("يعيد الحالة السابقة عند التعديل", async () => {
    sqlMock.mockResolvedValue([{ found: 1, written: 1, previous: "late" }]);
    expect(await setAttendanceAsStudent(7, "arif1", "s2", "2026-12-14", "present")).toEqual({ ok: true, previous: "late" });
  });
});

describe("listDayForStudentDuty", () => {
  it("أسماء الفعّالين وحالة اليوم وlocked فقط — بلا جوال/أوراد/ملاحظات", async () => {
    sqlMock.mockResolvedValue([
      { id: "s1", name: "طالب أ", status: null, locked: false },
      { id: "s2", name: "طالب ب", status: "late", locked: true },
    ]);
    expect(await listDayForStudentDuty(7, "2026-12-14")).toEqual([
      { id: "s1", name: "طالب أ", status: null, locked: false },
      { id: "s2", name: "طالب ب", status: "late", locked: true },
    ]);
    const sql = text(sqlMock.mock.calls[0]);
    expect(sql).toContain("s.active AND s.deleted_at IS NULL");
    for (const forbidden of ["phone", "note", "ward_logs", "parent"]) expect(sql).not.toContain(forbidden);
    expect(sql).toContain("recorded_by IS NOT NULL");
    expect(sql).toContain("'qr'");
  });
});

describe("getDayAttendanceData — وسم العريف", () => {
  const students = [{ id: "s1", name: "طالب أ" }];
  const wire = (stored: Record<string, unknown>[] | "missing-first") => {
    sqlMock.mockImplementation(async (strings: readonly string[]) => {
      const t = strings.join("?");
      if (t.includes("FROM students")) return students;
      if (t.includes("FROM ward_logs")) return [];
      if (stored === "missing-first" && t.includes("recorded_by_student")) throw missing();
      return stored === "missing-first" ? [{ student_id: "s1", status: "present", note: null, checkin_source: null, updated_at: null }] : stored;
    });
  };

  it("يحمل recordedByStudent من الصفّ", async () => {
    wire([{ student_id: "s1", status: "late", note: null, checkin_source: "arif", recorded_by_student: "arif1", updated_at: null }]);
    const data = await getDayAttendanceData(7, "2026-12-14");
    expect(data.stored[0]).toMatchObject({ studentId: "s1", status: "late", source: "arif", recordedByStudent: "arif1" });
  });

  it("غياب العمود (مخطط لم يُطبَّق) ⇒ يرجع للاستعلام القديم بلا كسر", async () => {
    wire("missing-first");
    const data = await getDayAttendanceData(7, "2026-12-14");
    expect(data.stored[0]).toMatchObject({ studentId: "s1", status: "present", recordedByStudent: null });
  });

  it("خطأ غير مخطط يُرمى", async () => {
    sqlMock.mockRejectedValue(new Error("boom"));
    await expect(getDayAttendanceData(7, "2026-12-14")).rejects.toThrow("boom");
  });
});

describe("setAttendance (المعلّم) — تعديل المعلّم يزيل وسم العريف", () => {
  it("يصفّر recorded_by_student ولا يُبقي مصدر arif", async () => {
    sqlMock.mockResolvedValue([{ written: 1, previous: "present" }]);
    await setAttendance(7, "s1", "2026-12-14", "present", undefined, 3);
    expect(sqlMock).toHaveBeenCalledTimes(1);
    const sql = text(sqlMock.mock.calls[0]);
    expect(sql).toContain("recorded_by_student = NULL");
    expect(sql).toContain("attendance.checkin_source IS DISTINCT FROM 'arif'");
  });

  it("غياب عمود recorded_by_student (42703) ⇒ الجملة القديمة والنتيجة العادية", async () => {
    sqlMock.mockRejectedValueOnce(missing()).mockResolvedValueOnce([{ written: 1, previous: "late" }]);
    expect(await setAttendance(7, "s1", "2026-12-14", "absent", undefined, 3)).toEqual({ found: true, previous: "late" });
    expect(sqlMock).toHaveBeenCalledTimes(2);
    expect(text(sqlMock.mock.calls[1])).not.toContain("recorded_by_student");
    expect(text(sqlMock.mock.calls[1])).not.toContain("'arif'");
  });

  it("42703 ملفوف في cause (db().sql) ⇒ نفس التراجع للجملة القديمة", async () => {
    sqlMock.mockRejectedValueOnce(missingWrapped()).mockResolvedValueOnce([{ written: 1, previous: null }]);
    expect(await setAttendance(7, "s1", "2026-12-14", "present", undefined, 3)).toEqual({ found: true, previous: null });
    expect(sqlMock).toHaveBeenCalledTimes(2);
  });

  it("خطأ آخر يُعاد رميه بلا استعلام ثانٍ", async () => {
    sqlMock.mockRejectedValueOnce(new Error("boom"));
    await expect(setAttendance(7, "s1", "2026-12-14", "present", undefined, 3)).rejects.toThrow("boom");
    expect(sqlMock).toHaveBeenCalledTimes(1);
  });
});
