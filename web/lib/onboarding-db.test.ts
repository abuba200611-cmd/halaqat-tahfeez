import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  حقائق البداية: نحاكي @netlify/database ونلتقط الاستعلامات. نثبت: الاستعلامات
  SELECT فقط، مقيّدة بالحلقة، وتعيد الشكل الصحيح بلا أسماء ولا معرّفات.
*/

const calls: { text: string; values: unknown[] }[] = [];
const answers = vi.hoisted(() => ({
  stage: "primary" as string | null,
  students: 3,
  attendance: true,
  ward: false,
  createdAt: "2026-12-02T08:00:00.000Z" as string | null,
}));

vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join("?");
      calls.push({ text, values });
      if (text.includes("FROM halaqahs")) return [{ stage: answers.stage }];
      if (text.includes("COUNT(*)")) return [{ n: answers.students }];
      if (text.includes("FROM attendance")) return [{ ok: answers.attendance }];
      if (text.includes("FROM ward_logs")) return [{ ok: answers.ward }];
      if (text.includes("FROM teachers")) return answers.createdAt === null ? [] : [{ created_at: answers.createdAt }];
      return [];
    },
  }),
}));

const { getOnboardingFacts } = await import("./onboarding-db");

beforeEach(() => {
  calls.length = 0;
  answers.stage = "primary";
  answers.students = 3;
  answers.attendance = true;
  answers.ward = false;
  answers.createdAt = "2026-12-02T08:00:00.000Z";
});

describe("getOnboardingFacts", () => {
  it("يعيد الحقائق بالشكل المطلوب", async () => {
    const facts = await getOnboardingFacts(7, 2, "supervisor");
    expect(facts).toEqual({
      stage: "primary",
      students: 3,
      hasAttendance: true,
      hasWard: false,
      createdAt: "2026-12-02T08:00:00.000Z",
      role: "supervisor",
    });
  });

  it("استعلامات SELECT فقط، ولا كتابة أبداً", async () => {
    await getOnboardingFacts(7, 2, "supervisor");
    expect(calls.length).toBe(5);
    for (const c of calls) {
      expect(c.text.trim().toUpperCase().startsWith("SELECT")).toBe(true);
      expect(c.text).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b/i);
    }
  });

  it("الطلاب والحضور والأوراد مقيّدة بمعرّف الحلقة، والمعلّم بمعرّفه", async () => {
    await getOnboardingFacts(7, 2, "supervisor");
    const byText = (frag: string) => calls.find((c) => c.text.includes(frag))!;
    expect(byText("COUNT(*)").values).toEqual([7]);
    expect(byText("FROM attendance").values).toEqual([7]);
    expect(byText("FROM ward_logs").values).toEqual([7]);
    expect(byText("FROM teachers").values).toEqual([2]);
    expect(byText("COUNT(*)").text).toContain("deleted_at IS NULL");
  });

  it("بلا صف للمعلّم وبلا مستوى: قيم آمنة", async () => {
    answers.createdAt = null;
    answers.stage = null;
    answers.students = 0;
    answers.attendance = false;
    const facts = await getOnboardingFacts(7, 2, "assistant");
    expect(facts).toMatchObject({ stage: null, students: 0, hasAttendance: false, createdAt: null, role: "assistant" });
  });
});
