import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool } from "@/lib/team/tx-test-utils";
import { PERMISSIONS as REGISTRY, type PermissionDef } from "@/lib/team/permissions";

/*
  009 US2 (T069، FR-102، SC-018): معلّم ينضم برمز دعوة المعلّمين لحلقة مستقلة يعمل فوراً بمجموعة التدريس
  الافتراضية بلا أي صف تجاوزات. joinHalaqahAsAssistant الحقيقية فوق عميل pg وهمي، ثم authz الحقيقية
  (قاعدة الصلاحيات مُحاكاة). أسماء وهمية فقط.
*/

const state = vi.hoisted(() => ({ pool: null as unknown, halaqahRows: [{ id: 7 }] as unknown[] }));
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    pool: state.pool,
    sql: async () => state.halaqahRows,
  }),
}));

const access = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(),
  getHalaqahFeatureStates: vi.fn(),
  resolveHalaqahFeature: vi.fn(),
}));
vi.mock("@/lib/halaqah-access-db", () => access);
const grants = vi.hoisted(() => ({ listGrants: vi.fn(), studentHasGrant: vi.fn() }));
vi.mock("@/lib/team/grants-db", () => grants);

const { joinHalaqahAsAssistant } = await import("@/lib/db");
const { requirePermission, requireSupervisorAction } = await import("@/lib/team/authz");
type Teacher = Parameters<typeof requirePermission>[0];

const PERMISSIONS: readonly PermissionDef[] = REGISTRY;
const TEACHING_SET = PERMISSIONS.filter((p) => p.appliesTo.includes("teacher") && p.defaultForTeacher);

beforeEach(() => {
  vi.clearAllMocks();
  state.halaqahRows = [{ id: 7 }];
  access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
  access.getHalaqahFeatureStates.mockResolvedValue(Object.fromEntries(TEACHING_SET.flatMap((p) => (p.requiresFeature ? [[p.requiresFeature, true]] : []))));
  grants.listGrants.mockResolvedValue([]);
});

describe("الانضمام برمز الدعوة: مجموعة التدريس الافتراضية فوراً (FR-102، SC-018)", () => {
  it("الانضمام يُنشئ معلّماً (assistant) وهويته بلا أي صف في halaqah_permission_grants", async () => {
    const fake = fakePool((text) => {
      if (text.startsWith("INSERT INTO teachers")) return { rows: [{ id: 21 }] };
      if (text.startsWith("INSERT INTO users")) return { rows: [{ id: 5 }] };
      return undefined;
    });
    state.pool = fake.pool;

    const id = await joinHalaqahAsAssistant("invite-abc", "teacher-a@example.com", "hash", true, "معلّم أ");

    expect(id).toBe(21);
    const insert = fake.calls.find((c) => c.text.startsWith("INSERT INTO teachers"));
    expect(insert?.params.slice(0, 4)).toEqual(["teacher-a@example.com", "hash", 7, "معلّم أ"]);
    expect(insert?.text).toContain("'assistant'");
    expect(fake.calls.some((c) => c.text.includes("halaqah_permission_grants"))).toBe(false);
    expect(fake.calls.at(-1)?.text).toBe("COMMIT");
  });

  it("رمز دعوة خاطئ ⇒ null بلا ترانزاكشن", async () => {
    state.halaqahRows = [];
    const fake = fakePool(() => undefined);
    state.pool = fake.pool;
    expect(await joinHalaqahAsAssistant("bad", "t@example.com", "hash")).toBeNull();
    expect(fake.pool.connect).not.toHaveBeenCalled();
  });

  it("المعلّم الجديد (بلا صفوف) يجتاز كل صلاحيات مجموعة التدريس فوراً", async () => {
    expect(TEACHING_SET.length).toBeGreaterThan(0);
    for (const permission of TEACHING_SET) {
      const teacher = { id: 21, halaqahId: 7, role: "assistant" } as unknown as Teacher;
      expect(await requirePermission(teacher, permission.key), permission.key).toBeNull();
    }
    expect(grants.listGrants).toHaveBeenCalledWith(7, "teacher", "21");
  });

  it("وما خارج مجموعة التدريس مرفوض له، وإجراءات المشرف لا تُفوَّض", async () => {
    const outside = PERMISSIONS.filter((p) => p.appliesTo.includes("teacher") && !p.defaultForTeacher);
    for (const permission of outside) {
      const teacher = { id: 21, halaqahId: 7, role: "assistant" } as unknown as Teacher;
      const res = await requirePermission(teacher, permission.key);
      expect(res?.status, permission.key).toBe(403);
    }
    const res = await requireSupervisorAction({ id: 21, halaqahId: 7, role: "assistant" } as unknown as Teacher, "team.manage");
    expect(res?.status).toBe(403);
  });
});
