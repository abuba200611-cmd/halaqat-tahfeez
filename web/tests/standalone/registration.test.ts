import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEATURE_REGISTRY } from "@/lib/mosque/features";

/*
  T136 (FR-106، FR-107، SC-029): التسجيل العام من الطرف إلى الطرف على authz الحقيقية وطبقة التسجيل الحقيقية،
  وقاعدة بيانات محاكاة في الذاكرة (لا اتصال حقيقي). أسماء وهمية فقط.
  - إغلاق بضغطة واحدة يوقف الرابط فوراً وتبقى الطلبات محفوظة، والتجديد يُبطل القديم.
  - التكرار خلال 24 ساعة لا يُنشئ طلباً ثانياً. لا طالب بلا قبول صريح.
  - معلّم بلا «إدارة الطلاب» مرفوض. قراران متزامنان على طلب واحد ⇒ طالب واحد فقط.
*/

const CODE = "TESTCODE1234567890";
const world = vi.hoisted(() => ({
  featureOn: true,
  grants: [] as { key: string; granted: boolean }[],
  teacher: null as Record<string, unknown> | null,
  requests: [] as { id: number; halaqah_id: number; student_name: string; phone: string; status: string; student_id: string | null }[],
  students: [] as { id: string; name: string }[],
  code: "TESTCODE1234567890",
  nextId: 1,
  mosqueId: null as number | null,
  capacity: null as number | null,
}));

const access = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(async () => ({ mosqueId: null, standaloneOrigin: false })),
  getHalaqahFeatureStates: vi.fn(async () => ({})),
  resolveHalaqahFeature: vi.fn(async () => world.featureOn),
  setHalaqahFeature: vi.fn(async (_h: number, _k: string, enabled: boolean) => {
    world.featureOn = enabled;
  }),
}));
vi.mock("@/lib/halaqah-access-db", () => access);
vi.mock("@/lib/team/grants-db", () => ({ listGrants: vi.fn(async () => world.grants), studentHasGrant: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  currentTeacher: vi.fn(async () => (world.teacher ? { ...world.teacher } : null)),
  unauthorized: () => Response.json({ error: "x" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => true), rateLimited: vi.fn(() => Response.json({ error: "x" }, { status: 429 })) }));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: vi.fn() }));
vi.mock("@/lib/team/events-db", () => ({ logTeamEvent: vi.fn() }));
vi.mock("@/lib/webhooks-db", () => ({ emitHalaqahEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/error-response", () => ({
  errorResponse: async (_s: string, e: unknown) => Response.json({ error: String((e as Error)?.message ?? e) }, { status: 500 }),
}));

type Row = Record<string, unknown>;

/** سلسلة تنفيذ بسيطة تحاكي قفل صف الحلقة: من يبدأ معاملة ينتظر حتى تنتهي السابقة */
function makePool() {
  let tail: Promise<void> = Promise.resolve();
  return {
    connect: async () => {
      let release: () => void = () => {};
      let started = false;
      const myTurn = new Promise<void>((resolve) => (release = resolve));
      const prev = tail;
      tail = prev.then(() => myTurn);
      const finish = () => release();
      return {
        query: async (raw: string, params: unknown[] = []): Promise<{ rows: Row[]; rowCount?: number }> => {
          const t = raw.replace(/\s+/g, " ").trim();
          if (t === "BEGIN") {
            await prev; // لا تبدأ قبل انتهاء المعاملة السابقة
            started = true;
            return { rows: [] };
          }
          if (t === "COMMIT" || t === "ROLLBACK") {
            finish();
            return { rows: [] };
          }
          if (!started) throw new Error("query before BEGIN");
          if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 7 }] };
          if (t.startsWith("SELECT capacity FROM halaqahs")) return { rows: [{ capacity: world.capacity }] };
          if (t.includes("AS n FROM students")) return { rows: [{ n: world.students.length }] };
          if (t.includes("mosque_id FROM halaqahs")) return { rows: [{ mosque_id: world.mosqueId }] };
          if (t.includes("student_name = $2")) {
            const [, name, phone] = params as [number, string, string];
            return { rows: world.requests.filter((r) => r.student_name === name && r.phone === phone && ["pending", "accepted"].includes(r.status)).map((r) => ({ id: r.id })) };
          }
          if (t.includes("count(*)")) return { rows: [{ n: world.requests.filter((r) => r.status === "pending").length }] };
          if (t.startsWith("INSERT INTO halaqah_registration_requests")) {
            const [halaqahId, name, phone] = params as [number, string, string];
            const id = world.nextId++;
            world.requests.push({ id, halaqah_id: halaqahId, student_name: name, phone, status: "pending", student_id: null });
            return { rows: [{ id }] };
          }
          if (t.startsWith("SELECT id, student_name, status")) {
            const r = world.requests.find((x) => x.id === params[0] && x.halaqah_id === params[1]);
            return { rows: r ? [{ id: r.id, student_name: r.student_name, status: r.status }] : [] };
          }
          if (t.startsWith("UPDATE halaqah_registration_requests")) {
            const r = world.requests.find((x) => x.id === params[3]);
            if (r) {
              r.status = params[0] as string;
              r.student_id = params[2] as string | null;
            }
            return { rows: [] };
          }
          throw new Error(`unexpected query: ${t}`);
        },
        release: () => finish(),
      };
    },
    query: async (raw: string, params: unknown[] = []) => {
      const t = raw.replace(/\s+/g, " ");
      if (t.includes("FROM halaqah_registration_requests") && t.includes("status = $2")) {
        return {
          rows: world.requests
            .filter((r) => r.halaqah_id === params[0] && r.status === params[1])
            .map((r) => ({ id: r.id, student_name: r.student_name, phone: r.phone, birth_year: null, level: null, created_at: "2026-12-15T00:00:00Z" })),
        };
      }
      throw new Error(`unexpected pool query: ${t}`);
    },
  };
}

const sharedPool = makePool();
vi.mock("@/lib/db", () => ({
  db: () => ({
    pool: sharedPool,
    sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const t = strings.join("?").replace(/\s+/g, " ");
      if (t.includes("SELECT id, name FROM halaqahs WHERE public_registration_code")) {
        return values[0] === world.code ? [{ id: 7, name: "حلقة أ" }] : [];
      }
      if (t.includes("SELECT h.capacity, h.mosque_id")) {
        return [{ capacity: world.capacity, mosque_id: world.mosqueId, cnt: world.students.length }];
      }
      if (t.includes("SELECT public_registration_code FROM halaqahs")) return [{ public_registration_code: world.code }];
      if (t.includes("UPDATE halaqahs SET public_registration_code")) {
        world.code = values[0] as string;
        return [{ public_registration_code: world.code }];
      }
      if (t.includes("count(*)::int AS n FROM halaqah_registration_requests")) {
        return [{ n: world.requests.filter((r) => r.status === "pending").length }];
      }
      throw new Error(`unexpected sql: ${t}`);
    },
  }),
  upsertStudent: async (_h: number, student: { id: string; name: string }) => {
    world.students.push({ id: student.id, name: student.name });
    return true;
  },
}));

const publicRoute = await import("@/app/api/public/halaqah-registration/route");
const requestsRoute = await import("@/app/api/teacher/registration-requests/route");
const linkRoute = await import("@/app/api/halaqah/registration-link/route");
const featuresRoute = await import("@/app/api/halaqah/features/route");

const supervisor = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ", halaqahName: "حلقة أ" };
const assistant = { id: 2, halaqahId: 7, role: "assistant", teacherName: "معلّم أ", halaqahName: "حلقة أ" };
const ALL = Object.fromEntries(FEATURE_REGISTRY.map((f) => [f.key, true]));

const submit = (name: string, phone = "0500000000") =>
  publicRoute.POST(
    new Request("http://localhost/api/public/halaqah-registration", {
      method: "POST",
      headers: { "x-real-ip": "9.9.9.9" },
      body: JSON.stringify({ code: world.code, name, phone, privacyConsent: true }),
    }),
  );
const view = (code = world.code) => publicRoute.GET(new Request(`http://localhost/api/public/halaqah-registration?code=${code}`));
const decide = (id: number, decision: "accept" | "reject") =>
  requestsRoute.PATCH(new Request("http://localhost/api/teacher/registration-requests", { method: "PATCH", body: JSON.stringify({ id, decision }) }));
const closeRegistration = () =>
  featuresRoute.PATCH(new Request("http://localhost/api/halaqah/features", { method: "PATCH", body: JSON.stringify({ key: "registration", enabled: false }) }));

beforeEach(() => {
  vi.clearAllMocks();
  world.featureOn = true;
  world.grants = [];
  world.teacher = { ...supervisor };
  world.requests = [];
  world.students = [];
  world.code = CODE;
  world.nextId = 1;
  world.mosqueId = null;
  access.getHalaqahFeatureStates.mockResolvedValue(ALL);
});

describe("التسجيل العام (US5)", () => {
  it("الزائر لا يصير طالباً: الإرسال يُنشئ طلباً «بانتظار» فقط", async () => {
    expect((await submit("طالب أ")).status).toBe(200);
    expect(world.requests).toHaveLength(1);
    expect(world.requests[0].status).toBe("pending");
    expect(world.students).toHaveLength(0);
  });

  it("القبول وحده ينشئ الطالب ويربطه بالطلب؛ الرفض لا ينشئ شيئاً", async () => {
    await submit("طالب أ");
    await submit("طالب ب");
    const accepted = await decide(1, "accept");
    expect(accepted.status).toBe(200);
    expect(world.students).toEqual([expect.objectContaining({ name: "طالب أ" })]);
    expect(world.requests[0]).toMatchObject({ status: "accepted", student_id: world.students[0].id });
    expect((await decide(2, "reject")).status).toBe(200);
    expect(world.students).toHaveLength(1);
    expect(world.requests[1].status).toBe("rejected");
  });

  it("التكرار بنفس الاسم+الجوال خلال 24 ساعة لا ينشئ طلباً ثانياً، وجوال مختلف (أخ) يُقبل", async () => {
    expect((await submit("طالب أ")).status).toBe(200);
    expect((await submit("طالب أ")).status).toBe(200);
    expect(world.requests).toHaveLength(1);
    await submit("طالب أ", "0511111111");
    expect(world.requests).toHaveLength(2);
  });

  it("إغلاق بضغطة واحدة: الرابط يرد «التسجيل مغلق» فوراً والطلبات تبقى محفوظة", async () => {
    await submit("طالب أ");
    expect((await view()).status).toBe(200);
    expect((await closeRegistration()).status).toBe(200); // ضغطة واحدة
    const closed = await view();
    expect(closed.status).toBe(404);
    expect(await closed.json()).toEqual({ error: "التسجيل مغلق" });
    expect((await submit("طالب ب")).status).toBe(404);
    expect(world.requests).toHaveLength(1); // محفوظ، لا جديد
    expect(world.requests[0].status).toBe("pending");
    // التسجيل مغلق لكن المعلّقة تبقى ظاهرة وقابلة للقبول (FR-106)
    expect((await requestsRoute.GET()).status).toBe(200);
    expect((await decide(1, "accept")).status).toBe(200);
    expect(world.students).toHaveLength(1);
  });

  it("تجديد الرابط يُبطل القديم فوراً", async () => {
    const oldCode = world.code;
    const res = await linkRoute.POST(new Request("http://localhost/api/halaqah/registration-link", { method: "POST", body: JSON.stringify({ rotate: true }) }));
    expect(res.status).toBe(200);
    expect(world.code).not.toBe(oldCode);
    expect((await view(oldCode)).status).toBe(404);
    expect((await view(world.code)).status).toBe(200);
  });

  it("معلّم بلا «إدارة الطلاب» مرفوض (قراءة وقرار)، ومعها يعمل", async () => {
    await submit("طالب أ");
    world.teacher = { ...assistant };
    world.grants = [{ key: "students.manage", granted: false }];
    expect((await requestsRoute.GET()).status).toBe(403);
    const denied = await decide(1, "accept");
    expect(denied.status).toBe(403);
    expect(world.students).toHaveLength(0);
    expect(world.requests[0].status).toBe("pending");

    world.grants = [{ key: "students.manage", granted: true }];
    expect((await requestsRoute.GET()).status).toBe(200);
    expect((await decide(1, "accept")).status).toBe(200);
    expect(world.students).toHaveLength(1);
  });

  it("المعلّم لا يغلق الرابط ولا يجدّده (للمشرف فقط)", async () => {
    world.teacher = { ...assistant };
    world.grants = [{ key: "students.manage", granted: true }];
    expect((await closeRegistration()).status).toBe(403);
    expect((await linkRoute.GET(new Request("http://localhost/api/halaqah/registration-link"))).status).toBe(403);
    expect(world.featureOn).toBe(true);
  });

  it("قراران متزامنان على طلب واحد ⇒ طالب واحد، والثاني 409 ALREADY_DECIDED", async () => {
    await submit("طالب أ");
    const [a, b] = await Promise.all([decide(1, "accept"), decide(1, "accept")]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(world.students).toHaveLength(1);
  });

  it("قبول ورفض متزامنان ⇒ قرار واحد فقط", async () => {
    await submit("طالب أ");
    const results = await Promise.all([decide(1, "accept"), decide(1, "reject")]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(world.students.length).toBeLessThanOrEqual(1);
    expect(world.requests[0].status === "accepted").toBe(world.students.length === 1);
  });

  it("اكتمل العدد الذي حدده المشرف ⇒ 409 برسالة التواصل معه وبلا طلب؛ والقبول بيد المشرف يبقى متاحاً", async () => {
    await submit("طالب أ");
    world.capacity = 1;
    world.students.push({ id: "s0", name: "طالب سابق" });
    try {
      const res = await submit("طالب ب");
      expect(res.status).toBe(409);
      expect((await res.json()).error).toContain("تواصل مع مشرف الحلقة");
      expect(world.requests).toHaveLength(1);
      expect(await (await view()).json()).toEqual({ halaqahName: "حلقة أ", full: true });
      expect((await decide(1, "accept")).status).toBe(200);
    } finally {
      world.capacity = null;
    }
  });

  it("الصفحة العامة لا تكشف بيانات طلاب: الرد اسم الحلقة فقط", async () => {
    await submit("طالب أ");
    expect(await (await view()).json()).toEqual({ halaqahName: "حلقة أ" });
  });

  it("بعد انضمام الحلقة لجامع لا يُقبل طلبٌ معلَّق عبر مسار الحلقة المستقلة", async () => {
    await submit("طالب أ");
    world.mosqueId = 5;
    const denied = await decide(1, "accept");
    expect(denied.status).toBe(404);
    expect(world.students).toHaveLength(0);
    expect(world.requests[0].status).toBe("pending");
    expect(world.requests[0].student_id).toBeNull();
  });
});
