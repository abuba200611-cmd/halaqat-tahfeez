import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US8 — /api/student/arif/attendance (contracts/attendance-arif-api.md + قرار المالك: الحالات الأربع).
  الصلاحية تُفحص عند كل طلب، التاريخ من الخادم، والحلقة والعريف من الجلسة فقط. قاعدة وهمية بالكامل.
*/

const authMocks = vi.hoisted(() => ({
  currentStudent: vi.fn(),
  studentUnauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const attDb = vi.hoisted(() => ({ listDayForStudentDuty: vi.fn(), setAttendanceAsStudent: vi.fn() }));
vi.mock("@/lib/attendance-db", () => attDb);
const rateMocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "slow" }, { status: 429 })),
}));
vi.mock("@/lib/rate-limit", () => rateMocks);
const hookMocks = vi.hoisted(() => ({ emitHalaqahEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/webhooks-db", () => hookMocks);
const logMocks = vi.hoisted(() => ({ logServerError: vi.fn(async () => undefined) }));
vi.mock("@/lib/dev-error-log", () => logMocks);
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2026-12-14" }));
// أي مسار إشعار/سُلّم يجب ألا يُستدعى: لو استوردته الراوت لكسر الاختبار بنداء غير محاكى
const pushMocks = vi.hoisted(() => ({ sendPushToParentsOfAbsence: vi.fn() }));
vi.mock("@/lib/push", () => pushMocks);
const disciplineMocks = vi.hoisted(() => ({ runAbsenceLadder: vi.fn(), disciplineContextForHalaqah: vi.fn() }));
vi.mock("@/lib/discipline-db", () => disciplineMocks);

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { GET, PUT } = await import("./route");

const arif = { teacherId: 5, id: "arif1", name: "طالب عريف", halaqahName: "ح" };
const put = (body: unknown) =>
  PUT(new Request("http://localhost/api/student/arif/attendance", { method: "PUT", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  rateMocks.checkRateLimit.mockResolvedValue(true);
  authMocks.currentStudent.mockResolvedValue(arif);
  attDb.listDayForStudentDuty.mockResolvedValue([
    { id: "s1", name: "طالب أ", status: null, locked: false },
    { id: "s2", name: "طالب ب", status: "excused", locked: true },
  ]);
  attDb.setAttendanceAsStudent.mockResolvedValue({ ok: true, previous: null });
});

describe("GET /api/student/arif/attendance", () => {
  it("بلا جلسة طالب 401 ولا قراءة", async () => {
    authMocks.currentStudent.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(attDb.listDayForStudentDuty).not.toHaveBeenCalled();
  });

  it("بلا الصلاحية 403 PERMISSION_DENIED ولا قراءة", async () => {
    mockAuthz({ deny: ["attendance.record"] });
    const res = await GET();
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "PERMISSION_DENIED" });
    expect(attDb.listDayForStudentDuty).not.toHaveBeenCalled();
    expect(authz.requireStudentPermission).toHaveBeenCalledWith(arif, "attendance.record");
  });

  it("يرجع تاريخ الرياض من الخادم وأسماء الحلقة وحالاتها وlocked فقط", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      date: "2026-12-14",
      students: [
        { id: "s1", name: "طالب أ", status: null, locked: false },
        { id: "s2", name: "طالب ب", status: "excused", locked: true },
      ],
    });
    expect(attDb.listDayForStudentDuty).toHaveBeenCalledWith(5, "2026-12-14");
  });
});

describe("PUT /api/student/arif/attendance", () => {
  it("بلا جلسة 401، وبلا صلاحية 403، قبل أي كتابة أو استهلاك للحد", async () => {
    authMocks.currentStudent.mockResolvedValue(null);
    expect((await put({ studentId: "s1", status: "present" })).status).toBe(401);
    authMocks.currentStudent.mockResolvedValue(arif);
    mockAuthz({ deny: ["attendance.record"] });
    expect((await put({ studentId: "s1", status: "present" })).status).toBe(403);
    expect(attDb.setAttendanceAsStudent).not.toHaveBeenCalled();
    expect(rateMocks.checkRateLimit).not.toHaveBeenCalled();
  });

  it("حدّ المعدّل arif:<studentId> 300/ساعة ⇒ 429 بلا كتابة", async () => {
    rateMocks.checkRateLimit.mockResolvedValueOnce(false);
    expect((await put({ studentId: "s1", status: "present" })).status).toBe(429);
    expect(rateMocks.checkRateLimit).toHaveBeenCalledWith("arif:arif1", 300, 3600);
    expect(attDb.setAttendanceAsStudent).not.toHaveBeenCalled();
  });

  it("تقبل الحالات الأربع: الحلقة والعريف من الجلسة واليوم من الخادم", async () => {
    for (const status of ["present", "late", "excused", "absent"]) {
      const res = await put({ studentId: "s1", status });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      expect(attDb.setAttendanceAsStudent).toHaveBeenLastCalledWith(5, "arif1", "s1", "2026-12-14", status);
    }
  });

  it("لا تقبل تاريخاً من العميل (يُتجاهل) ولا حلقة ولا عريفاً من الجسم", async () => {
    await put({ studentId: "s1", status: "late", date: "2020-01-01", halaqahId: 99, arifId: "other" });
    expect(attDb.setAttendanceAsStudent).toHaveBeenCalledWith(5, "arif1", "s1", "2026-12-14", "late");
  });

  it("حالة غير صالحة أو طالب مفقود أو جسم تالف ⇒ 400 بلا كتابة", async () => {
    expect((await put({ studentId: "s1", status: "sick" })).status).toBe(400);
    expect((await put({ studentId: "s1" })).status).toBe(400);
    expect((await put({ status: "present" })).status).toBe(400);
    expect((await put({ studentId: "  ", status: "present" })).status).toBe(400);
    expect((await put({ studentId: 12, status: "present" })).status).toBe(400);
    const broken = await PUT(new Request("http://localhost/x", { method: "PUT", body: "not-json" }));
    expect(broken.status).toBe(400);
    expect(attDb.setAttendanceAsStudent).not.toHaveBeenCalled();
  });

  it("طالب خارج الحلقة/موقوف/محذوف ⇒ 404", async () => {
    attDb.setAttendanceAsStudent.mockResolvedValue({ ok: false, reason: "not_found" });
    expect((await put({ studentId: "x", status: "present" })).status).toBe(404);
    expect(hookMocks.emitHalaqahEvent).not.toHaveBeenCalled();
  });

  it("صفّ سجّله معلّم أو QR ⇒ 409 LOCKED بلا حدث", async () => {
    attDb.setAttendanceAsStudent.mockResolvedValue({ ok: false, reason: "locked" });
    const res = await put({ studentId: "s2", status: "absent" });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "LOCKED" });
    expect(hookMocks.emitHalaqahEvent).not.toHaveBeenCalled();
  });

  it("النجاح يطلق attendance.recorded فقط، وغياب العريف لا يُشعر الولي ولا يشغّل سُلّم الغياب", async () => {
    await put({ studentId: "s1", status: "absent" });
    expect(hookMocks.emitHalaqahEvent).toHaveBeenCalledTimes(1);
    expect(hookMocks.emitHalaqahEvent).toHaveBeenCalledWith(5, "attendance.recorded", {
      halaqah_id: 5,
      date: "2026-12-14",
      records: [{ student_id: "s1", status: "absent" }],
    });
    expect(pushMocks.sendPushToParentsOfAbsence).not.toHaveBeenCalled();
    expect(disciplineMocks.runAbsenceLadder).not.toHaveBeenCalled();
  });

  it("خطأ قاعدة بيانات يُسجَّل ويُعاد رميه", async () => {
    attDb.setAttendanceAsStudent.mockRejectedValue(new Error("db down"));
    await expect(put({ studentId: "s1", status: "present" })).rejects.toThrow("db down");
    expect(logMocks.logServerError).toHaveBeenCalledWith("arif-attendance:put", expect.any(Error));
  });
});
