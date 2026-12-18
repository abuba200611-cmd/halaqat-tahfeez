import { beforeEach, describe, expect, it, vi } from "vitest";

const dbState = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: { query: dbState.query }, sql: vi.fn() }) }));

import { listArifCandidates, listArifs } from "./arif-db";

const norm = (t: string) => t.replace(/\s+/g, " ").trim();
const missing = () => Object.assign(new Error("missing"), { code: "42P01" });

beforeEach(() => {
  dbState.query.mockReset();
});

describe("listArifs", () => {
  it("عرفاء الحلقة (غير المحذوفين، الموقوف يُحسب) بأسمائهم ومفاتيح صلاحياتهم فقط", async () => {
    dbState.query.mockResolvedValue({
      rows: [
        { student_id: "s1", name: "طالب أ", active: true, keys: ["attendance.record"] },
        { student_id: "s2", name: "طالب ب", active: false, keys: ["attendance.record"] },
      ],
    });
    expect(await listArifs(7)).toEqual([
      { studentId: "s1", name: "طالب أ", active: true, permissions: ["attendance.record"] },
      { studentId: "s2", name: "طالب ب", active: false, permissions: ["attendance.record"] },
    ]);
    const [text, params] = dbState.query.mock.calls[0];
    expect(params).toEqual([7]);
    const sql = norm(text);
    expect(sql).toContain("g.subject_kind = 'student' AND g.granted");
    expect(sql).toContain("s.deleted_at IS NULL");
    // بلا جوال/اسم مستخدم/ولي أمر
    for (const forbidden of ["phone", "username", "password", "parent"]) expect(sql).not.toContain(forbidden);
  });

  it("غياب المخطط ⇒ قائمة فارغة", async () => {
    dbState.query.mockRejectedValue(missing());
    expect(await listArifs(7)).toEqual([]);
  });

  it("خطأ آخر يُرمى", async () => {
    dbState.query.mockRejectedValue(new Error("boom"));
    await expect(listArifs(7)).rejects.toThrow("boom");
  });
});

describe("listArifCandidates", () => {
  it("الفعّالون غير العرفاء: مؤهَّل لمن له دخول، وسبب «يحتاج حساب دخول» لمن بلا دخول", async () => {
    dbState.query.mockResolvedValue({
      rows: [
        { id: "s3", name: "طالب ج", has_login: true },
        { id: "s4", name: "طالب د", has_login: false },
      ],
    });
    expect(await listArifCandidates(7)).toEqual([
      { studentId: "s3", name: "طالب ج", eligible: true, reason: null },
      { studentId: "s4", name: "طالب د", eligible: false, reason: "يحتاج حساب دخول" },
    ]);
    const [text, params] = dbState.query.mock.calls[0];
    expect(params).toEqual([7]);
    const sql = norm(text);
    expect(sql).toContain("s.active AND s.deleted_at IS NULL");
    expect(sql).toContain("NOT EXISTS");
    expect(sql).toContain("student_accounts");
  });

  it("غياب المخطط ⇒ فارغة", async () => {
    dbState.query.mockRejectedValue(missing());
    expect(await listArifCandidates(7)).toEqual([]);
  });
});
