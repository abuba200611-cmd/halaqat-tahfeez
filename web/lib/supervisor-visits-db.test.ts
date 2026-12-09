import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  B4 — نحاكي @netlify/database ونلتقط نصّ SQL وقيمه، فنثبت: انتقالات حالة
  الزيارة (الملغاة نهائية، الإنهاء يستلزم اكتمال المعايير، الإلغاء من
  المجدولة فقط، إعادة الفتح من المنجزة)، والدرجة الكلية تُحسب هنا خادمياً
  وتُمرَّر للتحديث — لا تُقبل من الجسم، وكل استعلام قراءة محصور بنطاقه
  (جامع/حلقة).
*/

type Call = { text: string; values: unknown[] };
const calls: Call[] = [];
const results: Record<string, unknown>[][] = [];

const nextResult = () => (results.length > 0 ? (results.shift() as Record<string, unknown>[]) : []);
let failOnInsert = false;
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    pool: {
      connect: async () => ({
        query: async (text: string, values: unknown[] = []) => {
          calls.push({ text, values });
          if (failOnInsert && text.includes("INSERT INTO visit_criteria_scores")) throw new Error("boom");
          if (/^(BEGIN|COMMIT|ROLLBACK)/.test(text)) return { rows: [] };
          return { rows: nextResult() };
        },
        release: () => undefined,
      }),
    },
    sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      calls.push({ text: strings.join("?"), values });
      return results.length > 0 ? (results.shift() as Record<string, unknown>[]) : [];
    },
  }),
}));

const { DEFAULT_VISIT_CRITERIA } = await import("./supervisor-visits");
const { applyVisitAction, createVisit, listDoneVisitsForHalaqah, listVisitsForMosque } = await import(
  "./supervisor-visits-db"
);

beforeEach(() => {
  calls.length = 0;
  results.length = 0;
  failOnInsert = false;
});

const visit = (patch: Partial<Parameters<typeof applyVisitAction>[0]["visit"]> = {}) => ({
  id: 12,
  mosqueId: 5,
  halaqahId: 9,
  halaqahName: "حلقة",
  visitorKind: "mosque_admin" as const,
  visitorName: "مدير",
  scheduledFor: "2026-11-20",
  visitedAt: null,
  status: "scheduled" as const,
  overallScore: null,
  notes: "",
  recommendations: "",
  createdAt: "2026-11-01T00:00:00.000Z",
  ...patch,
});

const scoreRows = (keys: { key: string }[], score = 5) => keys.map((c) => ({ criterion_key: c.key, score }));

const updates = () => calls.filter((c) => c.text.includes("UPDATE supervisor_visits"));
const inserts = () => calls.filter((c) => c.text.includes("INSERT INTO visit_criteria_scores"));

describe("applyVisitAction — انتقالات الحالة والدرجة الكلية", () => {
  it("زيارة ملغاة نهائية: أي إجراء = 400 بلا أي استعلام", async () => {
    const result = await applyVisitAction({ visit: visit({ status: "cancelled" }), body: { action: "save" } });
    expect(result).toEqual({ ok: false, status: 400, error: "زيارة ملغاة لا تُعدَّل" });
    expect(calls).toHaveLength(0);
  });

  it("إجراء غير معروف = 400", async () => {
    const result = await applyVisitAction({ visit: visit(), body: { action: "delete" } });
    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("إنهاء بتقييم ناقص = 400 ولا كتابة", async () => {
    results.push([], scoreRows(DEFAULT_VISIT_CRITERIA.slice(0, 5))); // إعدادات ثم ٥ من ٧ معايير
    const result = await applyVisitAction({
      visit: visit(),
      body: { action: "done", scores: {} }, // بلا درجات جديدة — المخزّنة ناقصة
    });
    expect(result).toEqual({ ok: false, status: 400, error: "إنهاء الزيارة يتطلب تقييم كل المعايير" });
    expect(updates()).toHaveLength(0);
    expect(inserts()).toHaveLength(0);
  });

  it("إنهاء بتقييم كامل = درجة كلية محسوبة خادمياً وتاريخ إنجاز", async () => {
    results.push([], scoreRows(DEFAULT_VISIT_CRITERIA), [], ...DEFAULT_VISIT_CRITERIA.map(() => []), []);
    const result = await applyVisitAction({
      visit: visit(),
      body: { action: "done", notes: "جيدة", recommendations: "استمرار" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.visit.status).toBe("done");
    expect(result.visit.overallScore).toBe(100); // كل الدرجات ٥ من ٥
    expect(result.visit.visitedAt).not.toBeNull();
    const update = updates()[0];
    expect(update.values).toContain("done");
    expect(update.values).toContain(100);
    expect(update.values).toContain("جيدة");
  });

  it("الإنهاء يدمج المخزّن مع الجديد: مسوّدة ٥ معايير + جسم يكمل الباقي", async () => {
    const remaining = DEFAULT_VISIT_CRITERIA.slice(5);
    const bodyScores = Object.fromEntries(remaining.map((c) => [c.key, { score: 4 }]));
    results.push([], scoreRows(DEFAULT_VISIT_CRITERIA.slice(0, 5)), [], ...DEFAULT_VISIT_CRITERIA.map(() => []), []);
    const result = await applyVisitAction({ visit: visit(), body: { action: "done", scores: bodyScores } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // (٥×٥ + ٢×٤) ÷ (٧×٥) × ١٠٠ = ٩٤.٣ → ٩٤
    expect(result.visit.overallScore).toBe(94);
    expect(inserts()).toHaveLength(7);
  });

  it("إلغاء زيارة منجزة = 400 (لا تراجع بالإلغاء بعد التقرير)", async () => {
    results.push([], []);
    const result = await applyVisitAction({ visit: visit({ status: "done" }), body: { action: "cancel" } });
    expect(result.ok).toBe(false);
    expect(updates()).toHaveLength(0);
  });

  it("إلغاء زيارة مجدولة = مسموح", async () => {
    results.push([], []);
    const result = await applyVisitAction({ visit: visit(), body: { action: "cancel" } });
    expect(result.ok && result.visit.status).toBe("cancelled");
    expect(updates()[0].values).toContain("cancelled");
  });

  it("إعادة فتح زيارة منجزة = scheduled ودرجة وتاريخ إنجاز مصفّران", async () => {
    results.push([], []);
    const result = await applyVisitAction({
      visit: visit({ status: "done", overallScore: 88, visitedAt: "2026-11-18T10:00:00.000Z" }),
      body: { action: "reopen" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.visit.status).toBe("scheduled");
    expect(result.visit.overallScore).toBeNull();
    expect(result.visit.visitedAt).toBeNull();
    expect(updates()[0].values).toContain("scheduled");
  });
});

describe("تحصين الاستعلامات بالنطاق", () => {
  it("قائمة زيارات الجامع مقيدة بمعرّف الجامع", async () => {
    await listVisitsForMosque(5);
    expect(calls[0].text).toContain("v.mosque_id");
    expect(calls[0].values).toContain(5);
  });

  it("الإنشاء بزائر مدير الجامع دائماً ولا يكتب association_id", async () => {
    results.push([
      { id: 1, mosque_id: 5, halaqah_id: 9, visitor_kind: "mosque_admin", visitor_name: "مدير", scheduled_for: "2026-11-20", status: "scheduled", created_at: "2026-11-01T00:00:00.000Z" },
    ]);
    await createVisit({ mosqueId: 5, halaqahId: 9, visitorId: 4, visitorName: "مدير", scheduledFor: "2026-11-20" });
    expect(calls[0].text).toContain("INSERT INTO supervisor_visits");
    expect(calls[0].text).toContain("'mosque_admin'");
    expect(calls[0].text).not.toContain("association_id");
  });

  it("قائمة المعلّم: المنجزة فقط وبلمعرّف الحلقة المعطى", async () => {
    await listDoneVisitsForHalaqah(9);
    expect(calls[0].text).toContain("v.status = 'done'");
    expect(calls[0].values).toContain(9);
  });

  it("قائمة المعلّم تقيّد أيضاً بجامع الحلقة الحالي (حلقة نُقلت لجامع آخر لا تكشف زيارات القديم)", async () => {
    await listDoneVisitsForHalaqah(9);
    expect(calls[0].text).toContain("v.mosque_id = h.mosque_id");
  });
});

describe("saveVisitScores عبر applyVisitAction — معاملة واحدة", () => {
  it("حذف+إدراج بين BEGIN وCOMMIT", async () => {
    await applyVisitAction({
      visit: visit(),
      body: { action: "save", scores: { [DEFAULT_VISIT_CRITERIA[0].key]: { score: 3 } } },
    });
    const texts = calls.map((c) => c.text.trim());
    const begin = texts.indexOf("BEGIN");
    const del = texts.findIndex((t) => t.startsWith("DELETE FROM visit_criteria_scores"));
    const ins = texts.findIndex((t) => t.startsWith("INSERT INTO visit_criteria_scores"));
    const commit = texts.indexOf("COMMIT");
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(del).toBeGreaterThan(begin);
    expect(ins).toBeGreaterThan(del);
    expect(commit).toBeGreaterThan(ins);
  });

  it("فشل الإدراج: ROLLBACK ولا COMMIT", async () => {
    failOnInsert = true;
    await expect(
      applyVisitAction({
        visit: visit(),
        body: { action: "save", scores: { [DEFAULT_VISIT_CRITERIA[0].key]: { score: 3 } } },
      }),
    ).rejects.toThrow("boom");
    const texts = calls.map((c) => c.text.trim());
    expect(texts).toContain("ROLLBACK");
    expect(texts).not.toContain("COMMIT");
  });
});

describe("مسح درجة معيار (score: null)", () => {
  const [first, second] = DEFAULT_VISIT_CRITERIA;

  it("زيارة مجدولة: المعيار الممسوح لا يُعاد إدراجه والباقي يبقى", async () => {
    // إعدادات ثم درجات مخزّنة لمعيارين
    results.push([], [
      { criterion_key: first.key, score: 4 },
      { criterion_key: second.key, score: 3 },
    ]);
    const result = await applyVisitAction({
      visit: visit(),
      body: { action: "save", scores: { [first.key]: { score: null } } },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.scores[first.key]).toBeUndefined();
    expect(result.scores[second.key]).toEqual({ score: 3 });
    expect(inserts()).toHaveLength(1);
    expect(inserts()[0].values).toContain(second.key);
  });

  it("زيارة منجزة: المسح يُتجاهل (تبقى مكتملة)", async () => {
    results.push([], scoreRows(DEFAULT_VISIT_CRITERIA));
    const result = await applyVisitAction({
      visit: visit({ status: "done", overallScore: 100 }),
      body: { action: "save", scores: { [first.key]: { score: null } } },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.scores[first.key]).toEqual({ score: 5 });
    expect(inserts()).toHaveLength(DEFAULT_VISIT_CRITERIA.length);
  });
});
