import { vi } from "vitest";

/*
  أداة اختبار مشتركة (T024): تحاكي lib/team/authz في اختبارات المسارات القائمة التي تحاكي @/lib/auth و@/lib/db.
  الاستعمال (أعلى ملف الاختبار):
    vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
  ثم `mockAuthz({ allow: ["wards.record"] })` أو `mockAuthz({ deny: ["wards.review"] })` أو الافتراضي: كل شيء مسموح.
*/

type AuthzState = { allowAll: boolean; allow: Set<string>; deny: Set<string> };
const state: AuthzState = { allowAll: true, allow: new Set(), deny: new Set() };

export function mockAuthz(options: { allow?: string[]; deny?: string[] } = {}): void {
  state.allowAll = options.allow === undefined;
  state.allow = new Set(options.allow ?? []);
  state.deny = new Set(options.deny ?? []);
}

function decide(key: string): boolean {
  if (state.deny.has(key)) return false;
  return state.allowAll || state.allow.has(key);
}

const denied = (code: string, message = "غير مسموح") => Response.json({ error: message, code }, { status: 403 });

export function authzModuleMock() {
  return {
    loadTeacherAccess: vi.fn(async () => ({ scoped: true, isSupervisor: false, permissions: {}, features: {} })),
    requirePermission: vi.fn(async (_teacher: unknown, key: string) => (decide(key) ? null : denied("PERMISSION_DENIED"))),
    // يحفظ رسالة المسار؛ وإن كان للمعلّم role غير "supervisor" يُرفض (يحاكي «للمشرف فقط» حتى لو مُنحت كل الصلاحيات)
    requireSupervisorAction: vi.fn(async (teacher: { role?: string } | null, key: string, message?: string) => {
      const notSupervisor = teacher?.role !== undefined && teacher.role !== "supervisor";
      return decide(key) && !notSupervisor ? null : denied("SUPERVISOR_ONLY", message);
    }),
    requireFeature: vi.fn(async (_halaqahId: number, key: string) => (decide(key) ? null : denied("FEATURE_DISABLED"))),
    requireStudentPermission: vi.fn(async (_student: unknown, key: string) => (decide(key) ? null : denied("PERMISSION_DENIED"))),
  };
}
