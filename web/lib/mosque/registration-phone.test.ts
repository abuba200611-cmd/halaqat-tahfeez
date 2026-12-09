import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], queries: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: () => ({
    sql: async (strings: TemplateStringsArray) => {
      state.queries.push(strings.join("?"));
      return state.rows;
    },
  }),
}));
vi.mock("@/lib/identity", () => ({ ensureMosqueAdminIdentity: async () => {}, syncMosqueAdminUserHandle: async () => {} }));

const { findRecentDuplicateRegistration, normalizeRegistrationPhone } = await import("./db");

beforeEach(() => {
  state.rows = [];
  state.queries = [];
});

describe("تطبيع هاتف التسجيل", () => {
  it("يحوّل الأرقام العربية ويزيل الرموز", () => {
    expect(normalizeRegistrationPhone("٠٥٠-١٢٣ ٤٥٦٧")).toBe("0501234567");
    expect(normalizeRegistrationPhone("+966 50 123 4567")).toBe("966501234567");
  });
});

describe("findRecentDuplicateRegistration", () => {
  it("يطابق بعد التطبيع (هاتف عربي مقابل لاتيني، والاسم بفروق همزة/مسافات)", async () => {
    state.rows = [{ id: 4, name: "أحمد  علي", phone: "٠٥٠١٢٣٤٥٦٧", status: "pending" }];
    expect(await findRecentDuplicateRegistration(5, "050 123 4567", "احمد علي")).toEqual({ id: 4, status: "pending" });
    expect(state.queries[0]).toContain("24 hours");
    expect(state.queries[0]).toContain("'pending', 'waitlisted'");
  });
  it("أخ بنفس رقم ولي الأمر واسم مختلف: ليس تكراراً", async () => {
    state.rows = [{ id: 4, name: "أحمد", phone: "0501234567", status: "pending" }];
    expect(await findRecentDuplicateRegistration(5, "0501234567", "محمد")).toBeNull();
  });
  it("هاتف مختلف أو فارغ: لا تكرار", async () => {
    state.rows = [{ id: 4, name: "أحمد", phone: "0509999999", status: "waitlisted" }];
    expect(await findRecentDuplicateRegistration(5, "0501234567", "أحمد")).toBeNull();
    expect(await findRecentDuplicateRegistration(5, "", "أحمد")).toBeNull();
  });
});
