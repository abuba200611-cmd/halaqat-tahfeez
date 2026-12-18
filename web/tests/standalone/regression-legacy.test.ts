import { beforeEach, describe, expect, it, vi } from "vitest";
import { PERMISSIONS as REGISTRY, type PermissionDef } from "@/lib/team/permissions";
import { SUPERVISOR_ACTIONS } from "@/lib/team/supervisor-actions";

/*
  009 US3 (T076، SC-005، FR-032–033، FR-080): الإطلاق لا يغيّر شيئاً لمن كان قائماً.
  authz الحقيقية فوق نطاق وميزات وتجاوزات مُحاكاة (بلا قاعدة بيانات). أسماء وهمية فقط.
   1) معلّم قائم في حلقة مستقلة بلا أي صف تجاوزات يقدر على كل قدراته السابقة (legacy)، عدا ربط ولي الأمر (C-1، قرار 18).
   2) معلّم/مشرف حلقة جامع أصلية: لا يمرّ على صلاحيات فردية إطلاقاً، ويبقى «للمشرف فقط» على ما كان كذلك قبل الإطلاق.
*/

const access = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(),
  getHalaqahFeatureStates: vi.fn(),
  resolveHalaqahFeature: vi.fn(),
}));
vi.mock("@/lib/halaqah-access-db", () => access);
const grants = vi.hoisted(() => ({ listGrants: vi.fn(), studentHasGrant: vi.fn() }));
vi.mock("@/lib/team/grants-db", () => grants);

const { requirePermission, requireSupervisorAction } = await import("@/lib/team/authz");
type Teacher = Parameters<typeof requirePermission>[0];

const PERMISSIONS: readonly PermissionDef[] = REGISTRY;
const LEGACY = PERMISSIONS.filter((p) => p.appliesTo.includes("teacher") && p.legacy);
const ALL_TEACHER_KEYS = PERMISSIONS.filter((p) => p.appliesTo.includes("teacher")).map((p) => p.key);

const teacher = (role: "supervisor" | "assistant"): Teacher => ({ id: 31, halaqahId: 9, role }) as unknown as Teacher;

beforeEach(() => {
  vi.clearAllMocks();
  access.getHalaqahFeatureStates.mockResolvedValue(
    Object.fromEntries(PERMISSIONS.flatMap((p) => (p.requiresFeature ? [[p.requiresFeature, true]] : []))),
  );
  grants.listGrants.mockResolvedValue([]);
});

describe("حلقة مستقلة قائمة: المعلّم القائم يحتفظ بقدراته (SC-005، FR-032)", () => {
  beforeEach(() => access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false }));

  it("سجل الصلاحيات يعرّف قدرات قائمة", () => {
    expect(LEGACY.length).toBeGreaterThan(0);
  });

  it("بلا أي صف تجاوزات: كل قدرة قديمة ما زالت تمرّ", async () => {
    for (const permission of LEGACY) {
      expect(await requirePermission(teacher("assistant"), permission.key), permission.key).toBeNull();
    }
    expect(grants.listGrants).toHaveBeenCalled();
  });

  it("الاستثناء الوحيد: ربط ولي الأمر صار للمشرف وحده (C-1، قرار 18)", async () => {
    expect((await requireSupervisorAction(teacher("assistant"), "accounts.parent_link"))?.status).toBe(403);
    expect(await requireSupervisorAction(teacher("supervisor"), "accounts.parent_link")).toBeNull();
  });

  it("إجراءات «للمشرف فقط» التي كانت كذلك قبل الإطلاق بقيت كذلك", async () => {
    for (const action of SUPERVISOR_ACTIONS.filter((a) => a.legacySupervisorOnly)) {
      expect((await requireSupervisorAction(teacher("assistant"), action.key))?.status, action.key).toBe(403);
      expect(await requireSupervisorAction(teacher("supervisor"), action.key), action.key).toBeNull();
    }
  });

  it("المشرف يمرّ في كل صلاحية بلا استعلام تجاوزات", async () => {
    for (const key of ALL_TEACHER_KEYS) {
      expect(await requirePermission(teacher("supervisor"), key), key).toBeNull();
    }
    expect(grants.listGrants).not.toHaveBeenCalled();
  });
});

describe("حلقة جامع أصلية: بلا تغيير (FR-033، FR-080)", () => {
  beforeEach(() => access.loadHalaqahScope.mockResolvedValue({ mosqueId: 4, standaloneOrigin: false }));

  it("معلّم الجامع يمرّ في كل صلاحية حتى لو سُحبت كل التجاوزات، بلا قراءة سجل الصلاحيات", async () => {
    grants.listGrants.mockResolvedValue(ALL_TEACHER_KEYS.map((key) => ({ key, granted: false })));
    for (const key of ALL_TEACHER_KEYS) {
      expect(await requirePermission(teacher("assistant"), key), key).toBeNull();
    }
    expect(grants.listGrants).not.toHaveBeenCalled();
    expect(access.getHalaqahFeatureStates).not.toHaveBeenCalled();
  });

  it("«للمشرف فقط»: يُفرض ما كان محصوراً بالمشرف قبل الإطلاق وحده", async () => {
    for (const action of SUPERVISOR_ACTIONS) {
      const res = await requireSupervisorAction(teacher("assistant"), action.key);
      if (action.legacySupervisorOnly) expect(res?.status, action.key).toBe(403);
      else expect(res, action.key).toBeNull();
    }
  });

  it("ربط ولي الأمر يبقى متاحاً لمعلّم الجامع كما كان (قرار 18: للمستقلة فقط)", async () => {
    expect(await requireSupervisorAction(teacher("assistant"), "accounts.parent_link")).toBeNull();
  });

  it("مشرف/مدير الجامع يمرّ في كل إجراء", async () => {
    for (const action of SUPERVISOR_ACTIONS) {
      expect(await requireSupervisorAction(teacher("supervisor"), action.key), action.key).toBeNull();
    }
  });
});
