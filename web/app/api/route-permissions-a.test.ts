import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockAuthz } from "@/lib/team/authz.test-utils";

/*
  B5 (T050–T057): كل مسار كتابة للمعلّم يطلب صلاحيته. مساعد بلا الصلاحية في حلقة مستقلة ⇒ 403 قبل أي منطق أو كتابة.
  محاكاة authz تعطي: كل شيء مرفوض إلا ما يُسمح به صراحةً (mockAuthz({ allow: [...] })).
  حلقة الجامع الأصلية (تمرير authz) مغطّاة باختبارات كل مسار الأصلية.
*/

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  currentStudent: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
  studentUnauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "limit" }, { status: 429 })),
}));

type Handler = (request: Request, ctx?: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Case = { path: string; method: string; load: () => Promise<Record<string, Handler>>; perm: string; feature?: string };

const params = { params: Promise.resolve({ id: "1", eventId: "1" }) };
const CASES: Case[] = [
  { path: "teacher/wards", method: "POST", load: () => import("./teacher/wards/route") as never, perm: "wards.record" },
  { path: "teacher/wards/roster", method: "GET", load: () => import("./teacher/wards/roster/route") as never, perm: "wards.record" },
  { path: "wards", method: "PATCH", load: () => import("./wards/route") as never, perm: "wards.review" },
  { path: "wards/grade", method: "GET", load: () => import("./wards/grade/route") as never, perm: "wards.review" },
  { path: "wards/grade", method: "PUT", load: () => import("./wards/grade/route") as never, perm: "wards.review", feature: "error_grading" },
  { path: "wards/track", method: "PATCH", load: () => import("./wards/track/route") as never, perm: "wards.review", feature: "review_tracks" },
  { path: "attendance", method: "PUT", load: () => import("./attendance/route") as never, perm: "attendance.record" },
  { path: "attendance", method: "POST", load: () => import("./attendance/route") as never, perm: "attendance.record" },
  { path: "attendance/qr", method: "GET", load: () => import("./attendance/qr/route") as never, perm: "attendance.record" },
  { path: "students", method: "POST", load: () => import("./students/route") as never, perm: "students.manage" },
  { path: "students/deleted", method: "POST", load: () => import("./students/deleted/route") as never, perm: "students.manage" },
  { path: "teacher/import", method: "GET", load: () => import("./teacher/import/route") as never, perm: "students.import" },
  { path: "teacher/import", method: "POST", load: () => import("./teacher/import/route") as never, perm: "students.import" },
  { path: "teacher/import/template", method: "GET", load: () => import("./teacher/import/template/route") as never, perm: "students.import" },
  { path: "cases", method: "POST", load: () => import("./cases/route") as never, perm: "followup.manage" },
  { path: "cases/1", method: "PATCH", load: () => import("./cases/[id]/route") as never, perm: "followup.manage" },
  { path: "cases/1/actions", method: "POST", load: () => import("./cases/[id]/actions/route") as never, perm: "followup.manage" },
  { path: "cases/1/status", method: "POST", load: () => import("./cases/[id]/status/route") as never, perm: "followup.manage" },
  { path: "plans", method: "PUT", load: () => import("./plans/route") as never, perm: "followup.manage" },
  { path: "plans/copy-previous", method: "POST", load: () => import("./plans/copy-previous/route") as never, perm: "followup.manage" },
  { path: "schedules", method: "POST", load: () => import("./schedules/route") as never, perm: "followup.manage" },
  { path: "schedules", method: "DELETE", load: () => import("./schedules/route") as never, perm: "followup.manage" },
  { path: "discipline/violation", method: "POST", load: () => import("./discipline/violation/route") as never, perm: "followup.manage", feature: "discipline" },
  { path: "discipline/sheet", method: "POST", load: () => import("./discipline/sheet/route") as never, perm: "followup.manage", feature: "discipline" },
  { path: "discipline/events/1", method: "PATCH", load: () => import("./discipline/events/[eventId]/route") as never, perm: "followup.manage", feature: "discipline" },
  { path: "recitations/1", method: "PATCH", load: () => import("./recitations/[id]/route") as never, perm: "wards.review" },
];

const send = (c: Case, handler: Handler) =>
  handler(
    new Request(`http://localhost/api/${c.path}`, {
      method: c.method,
      headers: { "Content-Type": "application/json" },
      body: c.method === "GET" ? undefined : "{}",
    }),
    params,
  );

describe("إنفاذ الصلاحيات على مسارات المعلّم (B5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.currentTeacher.mockResolvedValue({ id: 7, halaqahId: 3, role: "assistant" });
  });
  afterEach(() => mockAuthz());

  for (const c of CASES) {
    it(`${c.method} /api/${c.path}: بلا «${c.perm}» ⇒ 403 PERMISSION_DENIED`, async () => {
      mockAuthz({ allow: [] });
      const mod = await c.load();
      const res = await send(c, mod[c.method]);
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code: string }).code).toBe("PERMISSION_DENIED");
    });
  }

  for (const c of CASES.filter((x) => x.feature)) {
    it(`${c.method} /api/${c.path}: الصلاحية بلا ميزة «${c.feature}» ⇒ 403 FEATURE_DISABLED`, async () => {
      mockAuthz({ allow: [c.perm] });
      const mod = await c.load();
      const res = await send(c, mod[c.method]);
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code: string }).code).toBe("FEATURE_DISABLED");
    });
  }

  it("PUT /api/students (قائمة غير فارغة) بلا students.manage ⇒ 403؛ المسح الفارغ لا يمرّ عبر هذا الفحص", async () => {
    mockAuthz({ allow: [] });
    const { PUT } = await import("./students/route");
    const body = { students: [{ id: "s1", name: "طالب أ" }] };
    const res = await PUT(
      new Request("http://localhost/api/students", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    );
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code?: string }).code).toBe("PERMISSION_DENIED");
  });
});
