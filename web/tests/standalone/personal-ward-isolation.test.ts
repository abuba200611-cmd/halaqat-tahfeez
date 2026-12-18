import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 T127 (SC-008، FR-036، FR-039، FR-041، FR-053): عزل الورد الشخصي للمعلّم.
  1) مسح ساكن: الجدول teacher_ward_logs يُذكر في lib/personal-ward-db.ts وفي lib/mosque/db.ts فقط (تحقق نشاط الحلقة عند الانضمام لجامع)؛ ولا يستورد وحدة الورد الشخصي إلا مساران
     ومكوّنات واجهتها — فلا عدّاد طلاب ولا لوحة شرف ولا فرسان ولا تقارير ولا واجهة طالب/ولي ولا /api/v1 ولا webhooks تقرأه.
  2) تشغيل فعلي: تسجيل واعتماد وتعديل ورد شخصي لا يلمس إلا teacher_ward_logs وteachers، ولا يطلق webhook ولا إشعاراً ولا طلب شبكة.
  أسماء وهمية فقط ولا قاعدة بيانات.
*/

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage"]);
const SOURCE_EXT = /\.(ts|tsx|mjs|js|sql)$/;
const isTest = (file: string) => /\.test\.(ts|tsx)$/.test(file) || file.split(sep).includes("tests");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (SOURCE_EXT.test(name)) out.push(full);
  }
  return out;
}

/** يحذف التعليقات (الكتل والأسطر) فلا تُحتسب كلمات الشرح كاستعمال */
const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const rel = (file: string) => relative(ROOT, file).split(sep).join("/");
const sources = walk(ROOT)
  .map((file) => ({ path: rel(file), text: stripComments(readFileSync(file, "utf8")) }))
  .filter(({ path }) => !path.startsWith("netlify/database/migrations/") && !isTest(path));

describe("مسح ساكن (T127)", () => {
  it("الجدول teacher_ward_logs يُذكر في قاعدة الورد الشخصي وربط الجامع فقط (خارج المايقريشن والاختبارات)", () => {
    const hits = sources.filter(({ text }) => text.includes("teacher_ward_logs")).map(({ path }) => path);
    expect(hits.sort()).toEqual(["lib/mosque/db.ts", "lib/personal-ward-db.ts"]);
  });

  it("lib/mosque/db.ts يذكر teacher_ward_logs مرة واحدة في EXISTS فقط ولا يستورد الورد الشخصي", () => {
    const text = sources.find(({ path }) => path === "lib/mosque/db.ts")!.text;
    const sqlMentions = [...text.matchAll(/teacher_ward_logs/g)];
    expect(sqlMentions).toHaveLength(1);
    expect(text).toContain("EXISTS (SELECT 1 FROM teacher_ward_logs");
    for (const forbidden of ["personal-ward-db", "personal-ward", "personalWard", "PersonalWard"]) {
      expect(text, forbidden).not.toContain(forbidden);
    }
  });

  it("وحدة القاعدة تستوردها مساران فقط", () => {
    const importers = sources.filter(({ text }) => /["'](@\/lib|\.)\/personal-ward-db["']/.test(text)).map(({ path }) => path);
    expect(importers.sort()).toEqual(["app/api/team/personal-wards/route.ts", "app/api/teacher/my-wards/route.ts"].sort());
  });

  it("وحدة الورد الشخصي النقية لا يستوردها إلا مساراها وقاعدتها وواجهتها", () => {
    const allowed = new Set([
      "app/api/team/personal-wards/route.ts",
      "app/api/teacher/my-wards/route.ts",
      "lib/personal-ward-db.ts",
      "components/personal-ward/my-ward-panel.tsx",
      "components/personal-ward/status-badge.tsx",
      "components/team/personal-wards-follow.tsx",
    ]);
    const importers = sources.filter(({ text }) => /["'](@\/lib|\.)\/personal-ward["']/.test(text)).map(({ path }) => path);
    expect(importers.filter((p) => !allowed.has(p))).toEqual([]);
  });

  it("لا ملف في مناطق الطلاب/الأولياء/الخارج/الشرف/الفرسان/التقارير يذكر الورد الشخصي بأي شكل", () => {
    const protectedZone = (p: string) =>
      /^app\/api\/(student|student-auth|parent|parent-auth|v1|webhooks|link|reports|wards|mosques|mosque-admin)\//.test(p) ||
      /^app\/\((student|parent)\)\//.test(p) ||
      /^app\/(student|parent|verify|r|api\/public)\//.test(p) ||
      p.startsWith("lib/knights/") ||
      p.startsWith("lib/mosque/") ||
      /^lib\/(webhooks|webhooks-db|ward-notify|push|reports.*|honor.*|student-.*|parent-.*)\.ts$/.test(p);
    const attachOnly = "lib/mosque/db.ts";
    const offenders = sources
      .filter(({ path }) => protectedZone(path) && path !== attachOnly)
      .filter(({ text }) => /personal-ward|personalWard|teacher_ward_logs|PersonalWard/.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it("وحدة القاعدة تلمس جدولها وجدول المعلّمين فقط: لا ward_logs ولا students ولا ward_review_segments ولا webhooks", () => {
    const text = sources.find(({ path }) => path === "lib/personal-ward-db.ts")!.text;
    for (const forbidden of ["FROM ward_logs", "INTO ward_logs", "UPDATE ward_logs", "JOIN ward_logs", "students", "ward_review_segments", "webhook", "push_subscriptions", "parent"]) {
      expect(text, forbidden).not.toContain(forbidden);
    }
    const tables = [...text.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)/g)].map((m) => m[1]);
    expect([...new Set(tables)].sort()).toEqual(["teacher_ward_logs", "teachers"]);
  });

  it("وحدة القاعدة والمسارات لا تستورد أي وحدة إخطار أو أحداث خارجية", () => {
    const files = ["lib/personal-ward-db.ts", "lib/personal-ward.ts", "app/api/team/personal-wards/route.ts", "app/api/teacher/my-wards/route.ts"];
    for (const path of files) {
      const text = sources.find((s) => s.path === path)!.text;
      for (const forbidden of ["ward-notify", "webhooks", "/push", "messaging-notify", "discipline-notify", "lib/notify", "web-push"]) {
        expect(text, `${path} → ${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  it("الأعمدة والصفحات: صفحة «وردي» ومتابعة الفريق وحدهما تستعملان مساري الورد الشخصي", () => {
    const callers = sources
      .filter(({ text }) => /\/api\/(teacher\/my-wards|team\/personal-wards)/.test(text))
      .map(({ path }) => path)
      .filter((p) => !p.startsWith("app/api/"));
    expect(callers.sort()).toEqual(["components/personal-ward/my-ward-panel.tsx", "components/team/personal-wards-follow.tsx", "components/teacher-ward-form.tsx", "lib/team/route-policy.ts"].sort());
  });
});

/* ————— تشغيل فعلي ————— */

const queries = vi.hoisted(() => ({ calls: [] as { text: string; params: unknown[] }[] }));
vi.mock("@/lib/db", () => ({
  db: () => ({
    pool: {
      query: async (text: string, params: unknown[] = []) => {
        queries.calls.push({ text, params });
        if (/^\s*INSERT/i.test(text)) return { rows: [{ id: 21 }] };
        if (/^\s*UPDATE/i.test(text)) return { rows: [{ id: 21 }] };
        return { rows: [] };
      },
    },
    sql: () => {
      throw new Error("لا sql للورد الشخصي");
    },
  }),
}));
const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => true), rateLimited: vi.fn() }));
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2026-12-15" }));
// كل وحدة خارجية قد يتسرّب إليها حدث ترمي فوراً
for (const mod of ["@/lib/ward-notify", "@/lib/webhooks", "@/lib/push", "@/lib/messaging-notify"]) {
  vi.doMock(mod, () => new Proxy({}, { get: () => () => { throw new Error(`تسرّب إلى ${mod}`); } }));
}

const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const mine = await import("@/app/api/teacher/my-wards/route");
const follow = await import("@/app/api/team/personal-wards/route");

const assistant = { id: 3, halaqahId: 7, role: "assistant", teacherName: "معلّم أ" };
const supervisor = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ" };
const body = (method: string, payload: unknown, path = "teacher/my-wards") =>
  new Request(`http://localhost/api/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });

beforeEach(() => {
  queries.calls.length = 0;
  mockAuthz();
  vi.stubGlobal("fetch", vi.fn(() => {
    throw new Error("لا طلب شبكة للورد الشخصي");
  }));
});

describe("تشغيل فعلي: لا تسرّب (FR-036، FR-041)", () => {
  it("تسجيل المعلّم وتعديله واعتماد المشرف تلمس teacher_ward_logs وteachers فقط، بلا شبكة ولا إخطار", async () => {
    authMocks.currentTeacher.mockResolvedValue(assistant);
    const payload = { hifz: { from: { surah: 112, ayah: 1 }, to: { surah: 112, ayah: 4 } }, review: [{ from: { surah: 1, ayah: 1 }, to: { surah: 1, ayah: 7 } }], note: "ملاحظة" };
    expect((await mine.POST(body("POST", payload))).status).toBe(200);
    expect((await mine.PUT(body("PUT", { id: 21, ...payload }))).status).toBe(200);
    expect((await mine.GET()).status).toBe(200);

    authMocks.currentTeacher.mockResolvedValue(supervisor);
    expect((await follow.GET(new Request("http://localhost/api/team/personal-wards?status=new"))).status).toBe(200);
    expect((await follow.PATCH(body("PATCH", { id: 21, status: "approved" }, "team/personal-wards"))).status).toBe(200);

    expect(queries.calls.length).toBeGreaterThanOrEqual(5);
    const tables = new Set<string>();
    for (const { text } of queries.calls) {
      for (const m of text.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)/gi)) tables.add(m[1].toLowerCase());
    }
    expect([...tables].sort()).toEqual(["teacher_ward_logs", "teachers"]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("كل استعلام يقيّد الحلقة من الجلسة، وما يخص المعلّم يقيّد teacher_id أيضاً", async () => {
    authMocks.currentTeacher.mockResolvedValue(assistant);
    await mine.POST(body("POST", { wholeSurah: 112, halaqahId: 99, teacherId: 99 }));
    await mine.GET();
    await mine.PUT(body("PUT", { id: 21, wholeSurah: 112 }));
    for (const { text, params } of queries.calls) {
      expect(params).toContain(7);
      expect(params).not.toContain(99);
      if (!/INSERT/i.test(text)) expect(text).toMatch(/teacher_id/);
    }
  });

  it("المعلّم لا يقرأ متابعة الفريق ولا يعتمد، ولا يصل لقاعدة البيانات", async () => {
    authMocks.currentTeacher.mockResolvedValue(assistant);
    expect((await follow.GET(new Request("http://localhost/api/team/personal-wards"))).status).toBe(403);
    expect((await follow.PATCH(body("PATCH", { id: 21, status: "approved" }, "team/personal-wards"))).status).toBe(403);
    expect(queries.calls).toEqual([]);
  });
});
