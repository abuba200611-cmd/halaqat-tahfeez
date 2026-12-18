import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US6 (T171، T172): توضيح أثر الانضمام قبل التأكيد، وسلوك /features و/team بعد الانضمام:
  الميزات يتولاها الجامع (المسار يردّ 404 فتعرض الشاشة رسالة الجامع)، والفريق باقٍ (المسار 200 للمشرف، 403 لغيره).
  قاعدة وهمية بالذاكرة؛ حلقة 7 «بدأت مستقلة ثم انضمّت لجامع». أسماء وهمية فقط.
*/

const world = vi.hoisted(() => ({
  teacher: null as { id: number; halaqahId: number; role: "supervisor" | "assistant"; teacherName: string } | null,
}));

vi.mock("@/lib/db", () => ({
  sessionSecret: async () => "test-secret",
  db: () => ({
    sql: async (strings: TemplateStringsArray) => {
      const text = strings.join("?").replace(/\s+/g, " ").trim();
      if (text.includes("FROM halaqahs h LEFT JOIN halaqah_features f")) {
        // حلقة 7: انضمّت للجامع 5 (بدأت مستقلة) وتحمل صفاً قديماً لميزة معطّلة
        return [{ mosque_id: 5, standalone_origin: true, feature_key: "discipline", enabled: false }];
      }
      if (text.startsWith("SELECT feature_key, enabled FROM mosque_features")) return [];
      return [];
    },
  }),
}));
vi.mock("@/lib/auth", () => ({
  currentTeacher: async () => (world.teacher ? { ...world.teacher } : null),
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: async () => null }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => true,
  rateLimited: () => Response.json({ error: "محاولات كثيرة" }, { status: 429 }),
}));
vi.mock("@/lib/webhooks-db", () => ({ emitMosqueEvent: async () => {} }));
vi.mock("@/lib/identity", () => ({ ensureStudentIdentity: async () => {} }));
vi.mock("@/lib/team/team-db", () => ({
  listTeam: async () => [
    { id: 1, name: "مشرف أ", role: "supervisor", active: true },
    { id: 2, name: "معلّم أ", role: "assistant", active: true },
  ],
}));
vi.mock("@/lib/team/grants-db", () => ({ listGrants: async () => [] }));
vi.mock("@/lib/team/arif-db", () => ({ listArifs: async () => [], listArifCandidates: async () => [] }));
vi.mock("@/lib/halaqah-registration-db", () => ({ countPendingRegistrationRequests: async () => 0 }));

const { JoinEffectNotes, JOIN_EFFECT_NOTES } = await import("@/components/join-mosque-box");
const features = await import("@/app/api/halaqah/features/route");
const team = await import("@/app/api/team/route");
const { MORE_GROUPS } = await import("@/lib/teacher-nav");

const SUPERVISOR = { id: 1, halaqahId: 7, role: "supervisor" as const, teacherName: "مشرف أ" };

beforeEach(() => {
  world.teacher = { ...SUPERVISOR };
});

describe("توضيح الأثر قبل الانضمام (T171)", () => {
  it("يذكر ما يتغيّر وما يبقى وأن حلقات الجامع الأخرى لا تتغير", () => {
    const html = renderToStaticMarkup(<JoinEffectNotes />);
    expect(html).toContain("ماذا يتغيّر بعد الانضمام؟");
    expect(JOIN_EFFECT_NOTES.length).toBeGreaterThanOrEqual(5);
    expect(html).toContain("مميزات حلقتي");
    expect(html).toContain("لا يُحذف شيء");
    expect(html).toContain("حلقات الجامع الأخرى");
    expect(html).toContain("الصلاحيات");
    // التسمية: «معلّمون» لا «مساعدون» في حلقة بصلاحيات فردية
    expect(html).not.toContain("مساعد");
  });
});

describe("بعد الانضمام (T172)", () => {
  it("/api/halaqah/features ⇒ 404 برسالة الجامع، فتعرض الشاشة «يتحكّم بها الجامع»", async () => {
    const res = await features.GET();
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("إعدادات الميزات تتولاها إعدادات الجامع");
  });

  it("/api/team يبقى متاحاً للمشرف (200) ويُرفض لغيره (403)", async () => {
    const ok = await team.GET();
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.teachers.map((t: { name: string }) => t.name)).toEqual(["معلّم أ"]);

    world.teacher = { id: 2, halaqahId: 7, role: "assistant", teacherName: "معلّم أ" };
    expect((await team.GET()).status).toBe(403);
  });

  it("قائمة المزيد للمشرف: لا «مميزات حلقتي» و«فريق الحلقة» باقٍ", () => {
    const access = { permissionScoped: true, role: "supervisor" as const, features: {}, permissions: {} };
    const hrefs = MORE_GROUPS({ stage: null, hasMosque: true, queueReady: false, access }).flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs).not.toContain("/features");
    expect(hrefs).toContain("/team");
  });
});
