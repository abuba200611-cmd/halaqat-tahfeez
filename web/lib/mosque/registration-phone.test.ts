import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], queries: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: () => ({
    sql: async (strings: TemplateStringsArray) => {
      state.queries.push(strings.join("?"));
      return state.rows;
    },
    pool: {
      connect: async () => ({
        query: async (text: string) => {
          state.queries.push(text);
          if (text.includes("FROM mosque_registrations")) return { rows: state.rows };
          if (text.startsWith("INSERT")) return { rows: [{ id: 77 }] };
          return { rows: [] };
        },
        release: () => {},
      }),
    },
  }),
}));
vi.mock("@/lib/identity", () => ({ ensureMosqueAdminIdentity: async () => {}, syncMosqueAdminUserHandle: async () => {} }));

const { findRecentDuplicateRegistration, normalizeRegistrationPhone, registerMosqueRegistration } = await import("./db");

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
    expect(state.queries[0]).toContain("'pending', 'waitlisted', 'assigned'");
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

describe("findRecentDuplicateRegistration مع التوزيع التلقائي", () => {
  it("تسجيل موزَّع (assigned) يُعدّ تكراراً", async () => {
    state.rows = [{ id: 8, name: "أحمد", phone: "0501234567", status: "assigned" }];
    expect(await findRecentDuplicateRegistration(5, "0501234567", "أحمد")).toEqual({ id: 8, status: "assigned" });
  });
});

describe("registerMosqueRegistration", () => {
  it("يأخذ قفل pg_advisory_xact_lock ثم يعيد التكرار دون إدراج", async () => {
    state.rows = [{ id: 8, name: "أحمد", phone: "0501234567", status: "assigned" }];
    const r = await registerMosqueRegistration(5, "أحمد", "050 123 4567");
    expect(r).toEqual({ duplicate: { id: 8, status: "assigned" } });
    expect(state.queries.some((q) => q.includes("pg_advisory_xact_lock"))).toBe(true);
    expect(state.queries.some((q) => q.startsWith("INSERT"))).toBe(false);
    expect(state.queries.at(-1)).toBe("COMMIT");
  });
  it("بلا تكرار: يُدرج ويعيد المعرّف", async () => {
    expect(await registerMosqueRegistration(5, "أحمد", "0501234567")).toEqual({ id: 77 });
    expect(state.queries.some((q) => q.startsWith("INSERT"))).toBe(true);
  });
  it("بلا هاتف: يُدرج بلا قفل", async () => {
    expect(await registerMosqueRegistration(5, "أحمد", "")).toEqual({ id: 77 });
    expect(state.queries.some((q) => q.includes("pg_advisory_xact_lock"))).toBe(false);
  });
});
