import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  GET /api/teacher/stats و/api/teacher/honor (009، T140/T141/T143): معلّم/مشرف، حلقة بصلاحيات فردية، ميزة مفعّلة،
  الحلقة من الجلسة، وأرقام الحلقة وحدها. الورد الشخصي للمعلّم لا يمرّ بأي من الدوال المستعملة.
*/

vi.mock("server-only", () => ({}));
const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
const scopeMocks = vi.hoisted(() => ({ loadHalaqahScope: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => scopeMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const dataMocks = vi.hoisted(() => ({ getHalaqahStats: vi.fn(), getMetricsForHalaqah: vi.fn() }));
vi.mock("@/lib/mosque/halaqat", () => dataMocks);
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2099-01-01" }));
vi.mock("@/lib/error-response", () => ({
  errorResponse: vi.fn(async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 })),
}));

const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const authz = await import("@/lib/team/authz");
const stats = await import("./stats/route");
const honor = await import("./honor/route");

const metrics = {
  halaqah: { name: "حلقة أ", teacherName: "معلّم أ", activeStudents: 2 },
  totals: { wardsSubmitted: 0, wardsApproved: 0, attendanceRate: null, planOnTrackRatio: null, recitations: { count: 0, avgScore: null }, hifzPagesInRange: 0 },
  students: [
    { id: "s1", name: "طالب أ", wards: 0, approved: 0, attendanceRate: 90, streak: 2, hifzPagesInRange: 0, reviewPagesInRange: 0, plan: null, recitations: { count: 0, avgScore: null }, engagementScore: 80 },
  ],
};

const honorReq = (query = "") => new Request(`http://localhost/api/teacher/honor${query}`);

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "assistant", halaqahName: "حلقة أ", teacherName: "معلّم أ" });
  scopeMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: true });
  dataMocks.getHalaqahStats.mockResolvedValue({ activeStudents: 2, totalPages: 40, avgPages: 20, avgMastery: 75 });
  dataMocks.getMetricsForHalaqah.mockResolvedValue(metrics);
});

describe("GET /api/teacher/stats", () => {
  it("بلا جلسة معلّم ⇒ 401 بلا قراءة", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await stats.GET()).status).toBe(401);
    expect(dataMocks.getHalaqahStats).not.toHaveBeenCalled();
  });

  it("حلقة جامع أصلية ⇒ 404 بلا قراءة", async () => {
    scopeMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: 5, standaloneOrigin: false });
    expect((await stats.GET()).status).toBe(404);
    expect(dataMocks.getHalaqahStats).not.toHaveBeenCalled();
  });

  it("الميزة معطّلة ⇒ 403 FEATURE_DISABLED بلا قراءة", async () => {
    mockAuthz({ deny: ["stats"] });
    const res = await stats.GET();
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("FEATURE_DISABLED");
    expect(authz.requireFeature).toHaveBeenCalledWith(7, "stats");
    expect(dataMocks.getHalaqahStats).not.toHaveBeenCalled();
  });

  it("أرقام حلقة الجلسة وحدها (لا معرّف من الطلب)", async () => {
    const res = await stats.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      halaqahName: "حلقة أ",
      stats: { activeStudents: 2, totalPages: 40, avgPages: 20, avgMastery: 75 },
    });
    expect(dataMocks.getHalaqahStats).toHaveBeenCalledTimes(1);
    expect(dataMocks.getHalaqahStats).toHaveBeenCalledWith(7);
  });

  it("خطأ قاعدة ⇒ 500 عام بلا تسريب", async () => {
    dataMocks.getHalaqahStats.mockRejectedValue(new Error("relation does not exist"));
    const res = await stats.GET();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("relation");
  });
});

describe("GET /api/teacher/honor", () => {
  it("بلا جلسة ⇒ 401، وحلقة جامع ⇒ 404، والميزة معطّلة ⇒ 403 بلا قراءة", async () => {
    authMocks.currentTeacher.mockResolvedValueOnce(null);
    expect((await honor.GET(honorReq())).status).toBe(401);
    scopeMocks.loadHalaqahScope.mockResolvedValueOnce({ mosqueId: 5, standaloneOrigin: false });
    expect((await honor.GET(honorReq())).status).toBe(404);
    mockAuthz({ deny: ["honor_board"] });
    const res = await honor.GET(honorReq());
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("FEATURE_DISABLED");
    expect(authz.requireFeature).toHaveBeenCalledWith(7, "honor_board");
    expect(dataMocks.getMetricsForHalaqah).not.toHaveBeenCalled();
  });

  it("فترة غير مدعومة (custom/مجهولة) ⇒ 400", async () => {
    expect((await honor.GET(honorReq("?period=custom"))).status).toBe(400);
    expect((await honor.GET(honorReq("?period=x"))).status).toBe(400);
    expect(dataMocks.getMetricsForHalaqah).not.toHaveBeenCalled();
  });

  it("ترتيب طلاب حلقة الجلسة فقط، بلا معلّم ولا حلقات أخرى", async () => {
    const res = await honor.GET(honorReq("?period=last_week"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.students).toEqual([{ rank: 1, name: "طالب أ", score: 80, attendanceRate: 90, streak: 2 }]);
    expect(dataMocks.getMetricsForHalaqah).toHaveBeenCalledTimes(1);
    expect(dataMocks.getMetricsForHalaqah.mock.calls[0][0]).toMatchObject({ id: 7 });
    expect(JSON.stringify(body)).not.toContain("معلّم أ");
  });

  it("خطأ قاعدة ⇒ 500 عام", async () => {
    dataMocks.getMetricsForHalaqah.mockRejectedValue(new Error("boom"));
    expect((await honor.GET(honorReq())).status).toBe(500);
  });
});

describe("عزل الورد الشخصي للمعلّم (T143)", () => {
  it("لا ملف من ملفات الإحصائيات/اللوحة يذكر teacher_ward_logs", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of [
      "lib/standalone-honor.ts",
      "lib/standalone-feature-guard.ts",
      "app/api/teacher/stats/route.ts",
      "app/api/teacher/honor/route.ts",
    ]) {
      expect(readFileSync(file, "utf8")).not.toContain("teacher_ward_logs");
    }
  });
});
