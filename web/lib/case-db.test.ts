import { describe, expect, it, vi } from "vitest";

const sqlCalls: string[] = [];
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: async (strings: TemplateStringsArray) => {
      sqlCalls.push(strings.join("?"));
      return [];
    },
    pool: { connect: vi.fn() },
  }),
}));

const { listCases } = await import("./case-db");

describe("listCases", () => {
  it("يستثني الطلاب المحذوفين ناعماً من القائمة", async () => {
    await listCases(9);
    expect(sqlCalls[0]).toContain("s.deleted_at IS NULL");
  });
});
