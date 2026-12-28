import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  currentStudent: vi.fn(),
  requireStudentPermission: vi.fn(),
  checkRateLimit: vi.fn(),
  list: vi.fn(),
  record: vi.fn(),
  emit: vi.fn(),
  notify: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ currentStudent: m.currentStudent, studentUnauthorized: () => Response.json({}, { status: 401 }) }));
vi.mock("@/lib/team/authz", () => ({ requireStudentPermission: m.requireStudentPermission }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.checkRateLimit, rateLimited: () => Response.json({}, { status: 429 }) }));
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2026-12-28" }));
vi.mock("@/lib/ward-officer-db", () => ({ listStudentsForWardDuty: m.list, recordWardAsOfficer: m.record }));
vi.mock("@/lib/ward-notify", () => ({ emitApprovedWardEvents: m.emit, notifyWardDecision: m.notify }));

const { GET, POST } = await import("./route");
const post = (body: unknown) => POST(new Request("http://localhost/api/student/arif/wards", { method: "POST", body: JSON.stringify(body) }));
const get = (q = "") => GET(new Request(`http://localhost/api/student/arif/wards${q}`));

describe("/api/student/arif/wards — مسؤول الأوراد", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.currentStudent.mockResolvedValue({ id: "off1", name: "مسؤول", teacherId: 7 });
    m.requireStudentPermission.mockResolvedValue(null);
    m.checkRateLimit.mockResolvedValue(true);
    m.record.mockResolvedValue({ ok: true, wardId: 50 });
    m.list.mockResolvedValue([]);
  });

  it("بلا جلسة 401، وبلا صلاحية wards.record يُرفض قبل أي عمل", async () => {
    m.currentStudent.mockResolvedValueOnce(null);
    expect((await post({ studentId: "s2", wholeSurah: 112 })).status).toBe(401);
    m.requireStudentPermission.mockResolvedValue(Response.json({}, { status: 403 }));
    expect((await post({ studentId: "s2", wholeSurah: 112 })).status).toBe(403);
    expect((await get()).status).toBe(403);
    expect(m.requireStudentPermission).toHaveBeenCalledWith(expect.anything(), "wards.record");
    expect(m.record).not.toHaveBeenCalled();
    expect(m.list).not.toHaveBeenCalled();
  });

  it("يسجّل لزميله في حلقة الجلسة، والملاحظة والحلقة من الجسم تُهملان، والإشعار باسم المسؤول", async () => {
    const res = await post({ studentId: "s2", wholeSurah: 112, date: "2026-12-27", note: "نص حر", halaqahId: 99 });
    expect(await res.json()).toEqual({ ok: true, id: 50 });
    const [halaqahId, officer, studentId, log] = m.record.mock.calls[0];
    expect([halaqahId, officer, studentId]).toEqual([7, { id: "off1", name: "مسؤول" }, "s2"]);
    expect(log).toMatchObject({ date: "2026-12-27", note: "", hifzAyah: { fromSurah: 112, toSurah: 112 } });
    expect(m.notify).toHaveBeenCalledWith(expect.objectContaining({ wardId: 50, status: "approved", byOfficer: true }));
  });

  it("لا يسجّل لنفسه", async () => {
    const res = await post({ studentId: "off1", wholeSurah: 112 });
    expect(res.status).toBe(403);
    expect(m.record).not.toHaveBeenCalled();
  });

  it("تاريخ مستقبلي أو أقدم من ٣ أيام أو بلا محتوى ⇒ 400", async () => {
    for (const body of [
      { studentId: "s2", wholeSurah: 112, date: "2026-12-29" },
      { studentId: "s2", wholeSurah: 112, date: "2026-12-24" },
      { studentId: "s2" },
    ]) {
      expect((await post(body)).status).toBe(400);
    }
    expect((await get("?date=2026-12-01")).status).toBe(400);
    expect(m.record).not.toHaveBeenCalled();
  });

  it("ورد قائم أو مطلوب إعادته ⇒ 409 بلا إشعار ولا أحداث", async () => {
    for (const [reason, code] of [["duplicate", "DUPLICATE"], ["redo", "REDO"]]) {
      m.record.mockResolvedValueOnce({ ok: false, reason });
      const res = await post({ studentId: "s2", wholeSurah: 112 });
      expect(res.status).toBe(409);
      expect((await res.json()).code).toBe(code);
    }
    expect(m.emit).not.toHaveBeenCalled();
    expect(m.notify).not.toHaveBeenCalled();
  });
});
