import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
const impMocks = vi.hoisted(() => ({ guardImpersonation: vi.fn() }));
vi.mock("@/lib/dev-impersonation", () => impMocks);
const authzMocks = vi.hoisted(() => ({ requireSupervisorAction: vi.fn() }));
vi.mock("@/lib/team/authz", () => authzMocks);
const dbMocks = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(),
  getHalaqahFeatureStates: vi.fn(),
  setHalaqahFeature: vi.fn(),
}));
vi.mock("@/lib/halaqah-access-db", () => dbMocks);
const rateMocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  rateLimited: vi.fn(() => Response.json({ error: "محاولات كثيرة، حاول لاحقاً" }, { status: 429 })),
}));
vi.mock("@/lib/rate-limit", () => rateMocks);
const auditMocks = vi.hoisted(() => ({ logSecurityEvent: vi.fn() }));
vi.mock("@/lib/audit-log", () => auditMocks);
const eventMocks = vi.hoisted(() => ({ logTeamEvent: vi.fn() }));
vi.mock("@/lib/team/events-db", () => eventMocks);
vi.mock("@/lib/error-response", () => ({
  errorResponse: async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 }),
}));

const { GET, PATCH } = await import("./route");

const SUPERVISOR = { id: 3, halaqahId: 7, role: "supervisor" as const, teacherName: "مشرف تجريبي" };
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/halaqah/features", { method: "PATCH", body: JSON.stringify(body) }));
const denied403 = () => Response.json({ error: "للمشرف فقط", code: "SUPERVISOR_ONLY" }, { status: 403 });

describe("/api/halaqah/features", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.currentTeacher.mockResolvedValue(SUPERVISOR);
    impMocks.guardImpersonation.mockResolvedValue(null);
    authzMocks.requireSupervisorAction.mockResolvedValue(null);
    dbMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
    dbMocks.getHalaqahFeatureStates.mockResolvedValue({});
    dbMocks.setHalaqahFeature.mockResolvedValue(undefined);
    rateMocks.checkRateLimit.mockResolvedValue(true);
  });

  describe("GET", () => {
    it("بلا جلسة ⇒ 401", async () => {
      authMocks.currentTeacher.mockResolvedValue(null);
      expect((await GET()).status).toBe(401);
    });

    it("غير المشرف ⇒ 403 بلا قراءة الميزات", async () => {
      authzMocks.requireSupervisorAction.mockResolvedValue(denied403());
      expect((await GET()).status).toBe(403);
      expect(authzMocks.requireSupervisorAction).toHaveBeenCalledWith(SUPERVISOR, "halaqah.features");
      expect(dbMocks.getHalaqahFeatureStates).not.toHaveBeenCalled();
    });

    it("حلقة بجامع ⇒ 404 برسالة الجامع", async () => {
      dbMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: 5, standaloneOrigin: false });
      const res = await GET();
      expect(res.status).toBe(404);
      expect((await res.json()).error).toBe("إعدادات الميزات تتولاها إعدادات الجامع");
    });

    it("بلا صفوف محفوظة: الجاهزة مفعّلة والقادمة معطّلة غير قابلة للتبديل، ولا تظهر للجامع فقط", async () => {
      const body = await (await GET()).json();
      const byKey = new Map(body.cards.map((c: { key: string }) => [c.key, c]));
      expect(byKey.get("discipline")).toMatchObject({ status: "ready", enabled: true, toggleable: true });
      expect(byKey.get("badges")).toMatchObject({ status: "soon", enabled: false, toggleable: false });
      expect(byKey.has("fees")).toBe(false); // للجامع فقط
      for (const card of body.cards) expect(["ready", "soon"]).toContain(card.status);
    });

    it("ميزة عطّلها المشرف تظهر مطفأة", async () => {
      dbMocks.getHalaqahFeatureStates.mockResolvedValue({ discipline: false });
      const body = await (await GET()).json();
      expect(body.cards.find((c: { key: string }) => c.key === "discipline")).toMatchObject({ enabled: false });
    });
  });

  describe("PATCH", () => {
    it("بلا جلسة ⇒ 401", async () => {
      authMocks.currentTeacher.mockResolvedValue(null);
      expect((await patch({ key: "discipline", enabled: false })).status).toBe(401);
    });

    it("أثناء «عرض كـ» ⇒ 403 بلا كتابة", async () => {
      impMocks.guardImpersonation.mockResolvedValue(Response.json({ error: "x" }, { status: 403 }));
      expect((await patch({ key: "discipline", enabled: false })).status).toBe(403);
      expect(dbMocks.setHalaqahFeature).not.toHaveBeenCalled();
    });

    it("غير المشرف ⇒ 403 بلا كتابة", async () => {
      authzMocks.requireSupervisorAction.mockResolvedValue(denied403());
      expect((await patch({ key: "discipline", enabled: false })).status).toBe(403);
      expect(dbMocks.setHalaqahFeature).not.toHaveBeenCalled();
    });

    it("حلقة بجامع ⇒ 404 بلا كتابة", async () => {
      dbMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: 5, standaloneOrigin: true });
      expect((await patch({ key: "discipline", enabled: false })).status).toBe(404);
      expect(dbMocks.setHalaqahFeature).not.toHaveBeenCalled();
    });

    it("تجاوز حدّ المعدّل ⇒ 429 بمفتاح المعلّم", async () => {
      rateMocks.checkRateLimit.mockResolvedValue(false);
      expect((await patch({ key: "discipline", enabled: false })).status).toBe(429);
      expect(rateMocks.checkRateLimit).toHaveBeenCalledWith("halaqah-features:3", 60, 3600);
      expect(dbMocks.setHalaqahFeature).not.toHaveBeenCalled();
    });

    it("مفتاح مجهول أو ناقص ⇒ 400", async () => {
      expect((await patch({ key: "nope", enabled: true })).status).toBe(400);
      expect((await patch({ enabled: true })).status).toBe(400);
    });

    it("ميزة قادمة ⇒ 409 FEATURE_SOON", async () => {
      const res = await patch({ key: "badges", enabled: true });
      expect(res.status).toBe(409);
      expect((await res.json()).code).toBe("FEATURE_SOON");
      expect(dbMocks.setHalaqahFeature).not.toHaveBeenCalled();
    });

    it("ميزة للجامع فقط ⇒ 404", async () => {
      expect((await patch({ key: "fees", enabled: true })).status).toBe(404);
      expect(dbMocks.setHalaqahFeature).not.toHaveBeenCalled();
    });

    it("enabled غير منطقية ⇒ 400", async () => {
      expect((await patch({ key: "discipline", enabled: "yes" })).status).toBe(400);
    });

    it("التعطيل: يكتب بحلقة الجلسة، ويسجّل حدث الأمان وحدث الفريق بمعرّفات فقط", async () => {
      const res = await patch({ key: "discipline", enabled: false });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, enabled: false });
      expect(dbMocks.setHalaqahFeature).toHaveBeenCalledWith(7, "discipline", false, 3);
      expect(auditMocks.logSecurityEvent).toHaveBeenCalledWith({
        event: "halaqah.feature_change",
        actorKind: "teacher",
        actorId: 3,
        details: { halaqahId: 7, featureKey: "discipline", enabled: false },
      });
      expect(eventMocks.logTeamEvent).toHaveBeenCalledWith(
        expect.objectContaining({ halaqahId: 7, actorTeacherId: 3, kind: "feature.disable", subjectKind: "feature", subjectId: "discipline" }),
      );
    });

    it("التفعيل: حدث feature.enable", async () => {
      expect((await patch({ key: "qr_attendance", enabled: true })).status).toBe(200);
      expect(dbMocks.setHalaqahFeature).toHaveBeenCalledWith(7, "qr_attendance", true, 3);
      expect(eventMocks.logTeamEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: "feature.enable" }));
    });

    it("الحلقة لا تُقبل من الجسم (تؤخذ من الجلسة فقط)", async () => {
      await patch({ key: "discipline", enabled: false, halaqahId: 99 });
      expect(dbMocks.setHalaqahFeature).toHaveBeenCalledWith(7, "discipline", false, 3);
    });
  });
});
