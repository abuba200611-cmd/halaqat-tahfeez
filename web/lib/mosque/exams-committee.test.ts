import { beforeEach, describe, expect, it, vi } from "vitest";

/* setSessionCommittee: الحذف والإدراج بترانزاكشن واحدة، وفشل إدراج يتراجع كله. */

const calls: { text: string; params: unknown[] }[] = [];
const state = vi.hoisted(() => ({ failOnInsert: false, released: 0 }));

vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: async (strings: TemplateStringsArray) => {
      const text = strings.join("?");
      if (text.includes("FROM exam_sessions")) return [{ id: 3, mosque_id: 5, exam_type_id: 1, type_name: "ت", juz_count: 1, session_date: "2026-11-01", location: "", notes: "", status: "scheduled", scheduled_count: 0, recorded_count: 0, published_count: 0 }];
      return [];
    },
    pool: {
      connect: async () => ({
        query: async (text: string, params: unknown[] = []) => {
          calls.push({ text: text.replace(/\s+/g, " ").trim(), params });
          if (state.failOnInsert && text.includes("INSERT INTO exam_session_members")) throw new Error("fk");
          return { rows: [] };
        },
        release: () => {
          state.released += 1;
        },
      }),
    },
  }),
}));

const examsDb = await import("./exams-db");

beforeEach(() => {
  calls.length = 0;
  state.failOnInsert = false;
  state.released = 0;
});

describe("setSessionCommittee", () => {
  it("BEGIN → DELETE → INSERTs → COMMIT على عميل واحد", async () => {
    const ok = await examsDb.setSessionCommittee(5, 3, [
      { kind: "teacher", id: 1 },
      { kind: "member", id: 2 },
    ]);
    expect(ok).toBe(true);
    const verbs = calls.map((c) => c.text.split(" ")[0]);
    expect(verbs[0]).toBe("BEGIN");
    expect(verbs[1]).toBe("DELETE");
    expect(verbs.filter((v) => v === "INSERT")).toHaveLength(2);
    expect(verbs.at(-1)).toBe("COMMIT");
    expect(state.released).toBe(1);
  });

  it("فشل الإدراج: ROLLBACK بلا COMMIT ويُحرَّر العميل", async () => {
    state.failOnInsert = true;
    await expect(examsDb.setSessionCommittee(5, 3, [{ kind: "teacher", id: 1 }])).rejects.toThrow("fk");
    const verbs = calls.map((c) => c.text.split(" ")[0]);
    expect(verbs).toContain("ROLLBACK");
    expect(verbs).not.toContain("COMMIT");
    expect(state.released).toBe(1);
  });
});
