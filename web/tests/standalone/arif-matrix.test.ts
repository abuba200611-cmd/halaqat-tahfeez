import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US8 (T087، SC-013–015، SC-017، FR-061–066): مصفوفة العريف بلا قاعدة بيانات حقيقية.
  الحارس الحقيقي requireStudentPermission + studentHasGrant (lib/team) فوق pool وهمي يحاكي شروط الاستعلام الفعلية
  (فعّال، غير محذوف، له دخول، ممنوح) في مسارات /api/student/arif/attendance الحقيقية. الجلسة ثابتة عمداً
  (قديمة) فيثبت أن الرفض يأتي من فحص الصلاحية الحيّ عند كل طلب لا من الجلسة. أسماء وهمية فقط.
*/

type StudentState = { active: boolean; deleted: boolean; hasLogin: boolean };
const world = vi.hoisted(() => ({
  halaqahId: 7,
  scope: { mosqueId: null as number | null, standaloneOrigin: false },
  students: new Map<string, { active: boolean; deleted: boolean; hasLogin: boolean; halaqahId: number }>(),
  /** "halaqahId:studentId:key" ⇒ granted */
  grants: new Map<string, boolean>(),
}));

vi.mock("@/lib/db", () => ({
  sessionSecret: async () => "test-secret",
  db: () => ({
    sql: vi.fn(async () => []),
    pool: {
      connect: vi.fn(async () => {
        throw new Error("لا ترانزاكشن في هذا الاختبار");
      }),
      // يحاكي استعلام studentHasGrant حرفياً: JOIN الطالب + active + deleted_at IS NULL + له دخول + granted
      query: vi.fn(async (_text: string, params: unknown[] = []) => {
        const [halaqahId, studentId, key] = params as [number, string, string];
        const s = world.students.get(studentId);
        const granted = world.grants.get(`${halaqahId}:${studentId}:${key}`);
        if (!s || s.halaqahId !== halaqahId || granted === undefined || !s.active || s.deleted || !s.hasLogin) return { rows: [] };
        return { rows: [{ granted }] };
      }),
    },
  }),
}));

const access = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(),
  getHalaqahFeatureStates: vi.fn(async () => ({})),
  resolveHalaqahFeature: vi.fn(async () => true),
}));
vi.mock("@/lib/halaqah-access-db", () => access);

const authMocks = vi.hoisted(() => ({
  currentStudent: vi.fn(),
  currentTeacher: vi.fn(),
  studentUnauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
  unauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
const attDb = vi.hoisted(() => ({
  listDayForStudentDuty: vi.fn(async () => [{ id: "s2", name: "طالب ب", status: null, locked: false }]),
  setAttendanceAsStudent: vi.fn(async () => ({ ok: true, previous: null })),
}));
vi.mock("@/lib/attendance-db", () => attDb);
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => true), rateLimited: vi.fn(() => Response.json({}, { status: 429 })) }));
const hooks = vi.hoisted(() => ({ emitHalaqahEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/webhooks-db", () => hooks);
vi.mock("@/lib/dev-error-log", () => ({ logServerError: vi.fn(async () => undefined) }));
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2026-12-14" }));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/team/events-db", () => ({ logTeamEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: vi.fn(async () => undefined) }));

const arifRoute = await import("@/app/api/student/arif/attendance/route");
const teamStudentRoute = await import("@/app/api/team/students/[studentId]/permissions/route");
const { setGrant } = await import("@/lib/team/grants-db");
const { permissionsFor } = await import("@/lib/team/permissions");
const { ROUTE_POLICY, policyFor } = await import("@/lib/team/route-policy");

const KEY = "attendance.record";
const arifSession = () => ({ teacherId: 7, id: "arif1", name: "طالب عريف", halaqahName: "ح" });
const get = () => arifRoute.GET();
const put = () =>
  arifRoute.PUT(new Request("http://localhost/api/student/arif/attendance", { method: "PUT", body: JSON.stringify({ studentId: "s2", status: "late" }) }));

function setArif(overrides: Partial<StudentState & { grant: boolean | null }> = {}) {
  const { grant = true, ...state } = overrides;
  world.students.set("arif1", { active: true, deleted: false, hasLogin: true, halaqahId: 7, ...state });
  if (grant === null) world.grants.delete(`7:arif1:${KEY}`);
  else world.grants.set(`7:arif1:${KEY}`, grant);
}

beforeEach(() => {
  vi.clearAllMocks();
  world.students.clear();
  world.grants.clear();
  world.scope = { mosqueId: null, standaloneOrigin: false };
  access.loadHalaqahScope.mockImplementation(async () => world.scope);
  // جلسة قديمة ثابتة: الحارس وحده يقرّر
  authMocks.currentStudent.mockImplementation(async () => arifSession());
  authMocks.currentTeacher.mockResolvedValue(null);
  setArif();
});

const denied = async (res: Response) => {
  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ code: "PERMISSION_DENIED" });
};

describe("العريف الممنوح يعمل (القراءة والكتابة)", () => {
  it("GET و PUT ⇒ 200 والتسجيل بحلقة الجلسة وعريفها", async () => {
    expect((await get()).status).toBe(200);
    expect((await put()).status).toBe(200);
    expect(attDb.setAttendanceAsStudent).toHaveBeenCalledWith(7, "arif1", "s2", "2026-12-14", "late");
  });
});

describe("بلا صلاحية سارية ⇒ 403 في الطلب التالي مباشرة (FR-063–066)", () => {
  const cases: [string, () => void][] = [
    ["لم تُمنح أصلاً", () => setArif({ grant: null })],
    ["صفّ بحالة غير ممنوحة", () => setArif({ grant: false })],
    ["الطالب موقوف", () => setArif({ active: false })],
    ["الطالب محذوف (حذف ناعم)", () => setArif({ deleted: true })],
    ["فُكّ دخوله وبقي صفّ الصلاحية", () => setArif({ hasLogin: false })],
    ["فُكّ دخوله ومُسحت صلاحياته", () => setArif({ hasLogin: false, grant: null })],
  ];
  for (const [name, arrange] of cases) {
    it(`${name}: GET و PUT ⇒ 403 بلا قراءة ولا كتابة ولا حدث`, async () => {
      arrange();
      await denied(await get());
      await denied(await put());
      expect(attDb.listDayForStudentDuty).not.toHaveBeenCalled();
      expect(attDb.setAttendanceAsStudent).not.toHaveBeenCalled();
      expect(hooks.emitHalaqahEvent).not.toHaveBeenCalled();
    });
  }

  it("السحب يسري فوراً: 200 ثم بعد السحب 403 بلا إعادة دخول", async () => {
    expect((await put()).status).toBe(200);
    world.grants.delete(`7:arif1:${KEY}`);
    await denied(await put());
    expect(attDb.setAttendanceAsStudent).toHaveBeenCalledTimes(1);
  });

  it("الإيقاف ثم إعادة التفعيل: تُرفض أثناء الإيقاف وتعود بالتفعيل (الصفّ باقٍ)", async () => {
    world.students.get("arif1")!.active = false;
    await denied(await put());
    world.students.get("arif1")!.active = true;
    expect((await put()).status).toBe(200);
  });

  it("حلقة جامع أصلية ⇒ 403 حتى لو وُجد صفّ صلاحية (الصلاحيات الفردية للمستقلة فقط)", async () => {
    world.scope = { mosqueId: 5, standaloneOrigin: false };
    await denied(await put());
    expect(attDb.setAttendanceAsStudent).not.toHaveBeenCalled();
  });

  it("صلاحية في حلقة أخرى لا تنفع: الحلقة من الجلسة فقط", async () => {
    world.grants.clear();
    world.grants.set(`9:arif1:${KEY}`, true);
    await denied(await put());
  });

  it("بلا جلسة طالب ⇒ 401", async () => {
    authMocks.currentStudent.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect((await put()).status).toBe(401);
  });
});

describe("لا اعتماد لأوراد الغير ولا رؤية محتواها للطالب (SC-017، FR-061–062، قرار 33)", () => {
  it("سجل صلاحيات الطالب مهمتان فقط: تسجيل الأوراد (قرار 33) والحضور", () => {
    expect(permissionsFor("student").map((p) => p.key)).toEqual(["wards.record", KEY]);
  });

  it("منح اعتماد الأوراد/أي صلاحية معلّم لطالب ⇒ 400 INVALID_PERMISSION قبل أي اتصال", async () => {
    for (const key of ["wards.review", "students.manage", "exams.manage", "team.permissions", "team.manage", "no.such"]) {
      expect(await setGrant(7, 1, "student", "arif1", key, true)).toMatchObject({ ok: false, status: 400, code: "INVALID_PERMISSION" });
    }
  });

  it("مسار حضور العريف لا يمرّ بأي كود أوراد: لا وحدة ولا جدول ولا مسار أوراد في ملفاته", () => {
    const dir = join(process.cwd(), "app", "api", "student", "arif", "attendance");
    const files: string[] = [];
    const walk = (d: string) =>
      readdirSync(d).forEach((n) => {
        const full = join(d, n);
        if (statSync(full).isDirectory()) walk(full);
        else if (n.endsWith(".ts") && !n.endsWith(".test.ts")) files.push(full);
      });
    walk(dir);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(readFileSync(file, "utf8").toLowerCase()).not.toMatch(/ward|recitation/);
  });

  it("مسار مسؤول الأوراد لا يقرأ محتوى أوراد الزملاء ولا يغيّر حالة ورد قائم", () => {
    const source = readFileSync(join(process.cwd(), "app", "api", "student", "arif", "wards", "route.ts"), "utf8");
    expect(source).not.toMatch(/listWardLogs|listAllWardLogs|setWardLogStatus|reopenApprovedWard|listStudentsWithTodayWard|markOfficerWardChecked/);
    const duty = readFileSync(join(process.cwd(), "lib", "ward-officer-db.ts"), "utf8").split("export type OfficerRecordResult")[0];
    expect(duty).not.toMatch(/hifz|review_from|w\.note/);
    expect(policyFor("POST", "/api/student/arif/wards")?.kind).toBe("student");
  });

  it("منح الحضور لا يفتح مسار الأوراد، والعكس", async () => {
    world.grants.set(`7:arif1:${KEY}`, true);
    const { requireStudentPermission } = await import("@/lib/team/authz");
    expect((await requireStudentPermission(arifSession() as never, "wards.record"))?.status).toBe(403);
  });

  it("مسارات الاعتماد والتقييم (wards.review) للمعلّم فقط ولا مسار للطالب العريف يشاركها", () => {
    for (const [route, rule] of Object.entries(ROUTE_POLICY)) {
      if (rule.kind === "perm" && rule.key === "wards.review") expect(route.includes("/api/student/")).toBe(false);
    }
    expect(policyFor("PUT", "/api/student/arif/attendance")?.kind).toBe("student");
  });
});

describe("المنح للمشرف وحده (FR-057، SC-015)", () => {
  const grantReq = (studentId = "arif1") =>
    teamStudentRoute.PATCH(
      new Request(`http://localhost/api/team/students/${studentId}/permissions`, { method: "PATCH", body: JSON.stringify({ key: KEY, granted: true }) }),
      { params: Promise.resolve({ studentId }) },
    );

  it("جلسة طالب (حتى العريف) بلا جلسة معلّم ⇒ 401 ولا منح", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await grantReq("s2")).status).toBe(401);
    expect(world.grants.has(`7:s2:${KEY}`)).toBe(false);
  });

  it("معلّم عادي (assistant) ⇒ 403 SUPERVISOR_ONLY ولا منح", async () => {
    authMocks.currentTeacher.mockResolvedValue({ id: 2, halaqahId: 7, role: "assistant", teacherName: "معلّم أ" });
    const res = await grantReq("s2");
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "SUPERVISOR_ONLY" });
  });

  it("الأدوار: المسار مصنَّف للمشرف فقط (team.permissions)", () => {
    expect(ROUTE_POLICY["PATCH /api/team/students/[studentId]/permissions"]).toEqual({ kind: "supervisor", action: "team.permissions" });
  });
});
