import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US8 — PATCH /api/team/students/[studentId]/permissions (contracts/team-api.md، FR-057، FR-083، SC-022).
  يستعمل setGrant الحقيقي فوق عميل pg وهمي يحاكي قفل صف الحلقة (FOR UPDATE حتى COMMIT) وحالة المنح،
  فيثبت أن السقف ٣ لا يُتجاوز تحت طلبات متزامنة. بيانات وهمية بالكامل.
*/

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const impMocks = vi.hoisted(() => ({ guardImpersonation: vi.fn(async (): Promise<Response | null> => null) }));
vi.mock("@/lib/dev-impersonation", () => impMocks);
const rateMocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "limit" }, { status: 429 })),
}));
vi.mock("@/lib/rate-limit", () => rateMocks);
const eventMocks = vi.hoisted(() => ({ logTeamEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/team/events-db", () => eventMocks);
const auditMocks = vi.hoisted(() => ({ logSecurityEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/audit-log", () => auditMocks);

type World = {
  students: Map<string, { active: boolean; hasLogin: boolean }>;
  granted: Set<string>;
  lockQueue: Promise<void>;
};
const world = vi.hoisted(() => ({ current: null as unknown as World }));

/** pool وهمي: القفل يُسلسل كل ترانزاكشن على الحلقة من FOR UPDATE حتى COMMIT/ROLLBACK مثل Postgres */
function makePool() {
  return {
    connect: async () => {
      let release: (() => void) | null = null;
      return {
        release: () => undefined,
        query: async (rawText: string, params: unknown[] = []) => {
          const t = rawText.replace(/\s+/g, " ").trim();
          const tick = () => new Promise<void>((r) => setTimeout(r, 0));
          if (t === "BEGIN") return { rows: [] };
          if (t === "COMMIT" || t === "ROLLBACK") {
            release?.();
            release = null;
            return { rows: [] };
          }
          if (t.startsWith("SELECT id FROM halaqahs")) {
            const previous = world.current.lockQueue;
            let unlock!: () => void;
            world.current.lockQueue = new Promise<void>((r) => (unlock = r));
            release = unlock;
            await previous;
            return { rows: [{ id: params[0] }] };
          }
          if (t.includes("FROM students s")) {
            await tick();
            const s = world.current.students.get(String(params[1]));
            return { rows: s ? [{ active: s.active, has_login: s.hasLogin }] : [] };
          }
          if (t.includes("count(DISTINCT")) {
            await tick();
            return { rows: [{ n: world.current.granted.size }] };
          }
          if (t.startsWith("SELECT 1 FROM halaqah_permission_grants")) {
            await tick();
            return { rows: world.current.granted.has(String(params[1])) ? [{ one: 1 }] : [] };
          }
          if (t.startsWith("INSERT INTO halaqah_permission_grants")) {
            await tick();
            if (params[4] === true) world.current.granted.add(String(params[2]));
            return { rows: [] };
          }
          if (t.startsWith("DELETE FROM halaqah_permission_grants")) {
            world.current.granted.delete(String(params[1]));
            return { rows: [] };
          }
          return { rows: [] };
        },
      };
    },
  };
}
vi.mock("@/lib/db", () => ({ db: () => ({ pool: makePool(), sql: vi.fn() }) }));

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { PATCH } = await import("./route");

const me = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ" };
const call = (studentId: string, body: unknown) =>
  PATCH(
    new Request(`http://localhost/api/team/students/${studentId}/permissions`, { method: "PATCH", body: JSON.stringify(body) }),
    { params: Promise.resolve({ studentId }) },
  );
const grant = (studentId: string, granted = true) => call(studentId, { key: "attendance.record", granted });

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(me);
  rateMocks.checkRateLimit.mockResolvedValue(true);
  impMocks.guardImpersonation.mockResolvedValue(null);
  world.current = {
    students: new Map([
      ["s1", { active: true, hasLogin: true }],
      ["s2", { active: true, hasLogin: true }],
      ["s3", { active: true, hasLogin: true }],
      ["s4", { active: true, hasLogin: true }],
      ["s5", { active: true, hasLogin: true }],
      ["nologin", { active: true, hasLogin: false }],
      ["paused", { active: false, hasLogin: true }],
    ]),
    granted: new Set(),
    lockQueue: Promise.resolve(),
  };
});

describe("PATCH /api/team/students/[studentId]/permissions — الحرس", () => {
  it("بلا جلسة 401، ومعلّم غير مشرف 403، بلا أي كتابة", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await grant("s1")).status).toBe(401);
    authMocks.currentTeacher.mockResolvedValue({ ...me, role: "assistant" });
    expect((await grant("s1")).status).toBe(403);
    expect(world.current.granted.size).toBe(0);
    expect(eventMocks.logTeamEvent).not.toHaveBeenCalled();
  });

  it("حلقة جامع أصلية ⇒ 404", async () => {
    vi.mocked(authz.loadTeacherAccess).mockResolvedValueOnce({ scoped: false, isSupervisor: true, permissions: {}, features: {} });
    expect((await grant("s1")).status).toBe(404);
    expect(world.current.granted.size).toBe(0);
  });

  it("«عرض كـ» محظور وحدّ المعدّل team:<id> 429 قبل أي كتابة", async () => {
    impMocks.guardImpersonation.mockResolvedValueOnce(Response.json({ error: "x" }, { status: 403 }));
    expect((await grant("s1")).status).toBe(403);
    rateMocks.checkRateLimit.mockResolvedValueOnce(false);
    expect((await grant("s1")).status).toBe(429);
    expect(rateMocks.checkRateLimit).toHaveBeenCalledWith("team:1", 120, 3600);
    expect(world.current.granted.size).toBe(0);
  });

  it("جسم غير صالح ⇒ 400 ومعرّف فارغ/طويل ⇒ 404", async () => {
    expect((await call("s1", { key: "attendance.record", granted: "yes" })).status).toBe(400);
    expect((await call("s1", { granted: true })).status).toBe(400);
    const broken = await PATCH(new Request("http://localhost/x", { method: "PATCH", body: "nope" }), {
      params: Promise.resolve({ studentId: "s1" }),
    });
    expect(broken.status).toBe(400);
    expect((await grant("x".repeat(200))).status).toBe(404);
    expect(world.current.granted.size).toBe(0);
  });
});

describe("منح وسحب العريف", () => {
  it("منح الحضور لطالب له دخول ⇒ 200 وحدث الفريق والأمان بلا اسم الطالب", async () => {
    const res = await grant("s1");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, granted: true });
    expect(world.current.granted.has("s1")).toBe(true);
    expect(eventMocks.logTeamEvent).toHaveBeenCalledWith({
      halaqahId: 7,
      actorTeacherId: 1,
      kind: "permission.grant",
      subjectKind: "student",
      subjectId: "s1",
      detail: { permission: "attendance.record" },
    });
    expect(JSON.stringify(auditMocks.logSecurityEvent.mock.calls)).not.toContain("طالب");
  });

  it("سحب ⇒ يحذف الصف وحدث permission.revoke", async () => {
    await grant("s1");
    const res = await grant("s1", false);
    expect(res.status).toBe(200);
    expect(world.current.granted.has("s1")).toBe(false);
    expect(eventMocks.logTeamEvent).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "permission.revoke", subjectKind: "student" }));
  });

  it("بلا دخول ⇒ 409 NO_LOGIN، وموقوف ⇒ 409 STUDENT_INACTIVE، وغير موجود ⇒ 404، بلا أحداث", async () => {
    const noLogin = await grant("nologin");
    expect(noLogin.status).toBe(409);
    expect(await noLogin.json()).toMatchObject({ code: "NO_LOGIN", error: "يحتاج حساب دخول" });
    const paused = await grant("paused");
    expect(paused.status).toBe(409);
    expect(await paused.json()).toMatchObject({ code: "STUDENT_INACTIVE" });
    expect((await grant("ghost")).status).toBe(404);
    expect(world.current.granted.size).toBe(0);
    expect(eventMocks.logTeamEvent).not.toHaveBeenCalled();
  });

  it("مفتاح لا ينطبق على الطالب (اعتماد الأوراد/رؤيتها) أو مجهول ⇒ 400 INVALID_PERMISSION (FR-061/062)", async () => {
    for (const key of ["wards.review", "wards.record", "students.manage", "exams.manage", "team.manage", "no.such"]) {
      const res = await call("s1", { key, granted: true });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ code: "INVALID_PERMISSION" });
    }
    expect(world.current.granted.size).toBe(0);
    expect(eventMocks.logTeamEvent).not.toHaveBeenCalled();
  });
});

describe("سقف العرفاء ٣ (FR-057، FR-083، SC-022)", () => {
  it("الرابع ⇒ 409 ARIF_CAP بالرسالة المعتمدة، والمعاد منحه لعريف قائم لا يستهلك سقفاً", async () => {
    for (const id of ["s1", "s2", "s3"]) expect((await grant(id)).status).toBe(200);
    const fourth = await grant("s4");
    expect(fourth.status).toBe(409);
    expect(await fourth.json()).toMatchObject({ code: "ARIF_CAP", error: "وصلت الحلقة للحد الأقصى من العرفاء" });
    expect((await grant("s1")).status).toBe(200);
    expect(world.current.granted.size).toBe(3);
  });

  it("خمسة طلبات متزامنة لخمسة طلاب ⇒ ثلاثة تنجح بالضبط واثنان 409 ARIF_CAP", async () => {
    const results = await Promise.all(["s1", "s2", "s3", "s4", "s5"].map((id) => grant(id)));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 200, 200, 409, 409]);
    expect(world.current.granted.size).toBe(3);
    for (const r of results.filter((x) => x.status === 409)) expect(await r.json()).toMatchObject({ code: "ARIF_CAP" });
  });

  it("سحب ثم منح متزامنان: العدد لا يتجاوز ٣ أبداً", async () => {
    for (const id of ["s1", "s2", "s3"]) await grant(id);
    const results = await Promise.all([grant("s1", false), grant("s4"), grant("s5")]);
    expect(world.current.granted.size).toBeLessThanOrEqual(3);
    expect(results.filter((r) => r.status === 200).length).toBeGreaterThanOrEqual(2);
  });
});
