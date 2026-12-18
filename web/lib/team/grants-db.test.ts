import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool } from "./tx-test-utils";

const dbState = vi.hoisted(() => ({ pool: null as unknown, sql: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: dbState.pool, sql: dbState.sql }) }));

import { clearStudentGrants, countArifs, listGrants, setGrant, studentHasGrant } from "./grants-db";

const missing = () => Object.assign(new Error("missing"), { code: "42P01" });
const WITH_LOGIN = { rows: [{ active: true, has_login: true }] };

beforeEach(() => dbState.sql.mockReset());

describe("setGrant — معلّم", () => {
  it("يرفض مفتاحاً مجهولاً أو لا ينطبق على المعلّم", async () => {
    const { pool } = fakePool(() => undefined);
    dbState.pool = pool;
    expect(await setGrant(1, 9, "teacher", "5", "no.such", true)).toMatchObject({ ok: false, status: 400 });
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("المعلّم يجب أن يكون «معلّماً» بالحلقة ⇒ وإلا 404 مع ROLLBACK", async () => {
    const { pool, calls, release } = fakePool((t) => (t.startsWith("SELECT id FROM halaqahs") ? { rows: [{ id: 1 }] } : undefined));
    dbState.pool = pool;
    expect(await setGrant(1, 9, "teacher", "5", "wards.review", false)).toMatchObject({ ok: false, status: 404 });
    expect(calls[0].text).toBe("BEGIN");
    expect(calls[1].text).toContain("FOR UPDATE");
    expect(calls.at(-1)?.text).toBe("COMMIT");
    expect(release).toHaveBeenCalled();
  });

  it("تجاوز صريح (upsert) بقفل الحلقة وبمن منح", async () => {
    const { pool, calls } = fakePool((t) => {
      if (t.startsWith("SELECT id FROM halaqahs") || t.includes("FROM teachers")) return { rows: [{ id: 1 }] };
      return undefined;
    });
    dbState.pool = pool;
    expect(await setGrant(1, 9, "teacher", "5", "wards.review", false)).toEqual({ ok: true });
    const insert = calls.find((c) => c.text.startsWith("INSERT INTO halaqah_permission_grants"))!;
    expect(insert.params).toEqual([1, "teacher", "5", "wards.review", false, 9]);
    expect(insert.text).toContain("ON CONFLICT (halaqah_id, subject_kind, subject_id, permission_key) DO UPDATE");
  });
});

describe("setGrant — طالب (عريف)", () => {
  const replyFor = (student: Record<string, unknown> | null, existing: boolean, count: number) => (t: string) => {
    if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 1 }] };
    if (t.includes("FROM students s")) return { rows: student ? [student] : [] };
    if (t.includes("count(DISTINCT")) return { rows: [{ n: count }] };
    if (t.includes("AND granted") && t.startsWith("SELECT 1")) return { rows: existing ? [{ one: 1 }] : [] };
    return undefined;
  };

  it("غير موجود ⇒ 404", async () => {
    dbState.pool = fakePool(replyFor(null, false, 0)).pool;
    expect(await setGrant(1, 9, "student", "s1", "attendance.record", true)).toMatchObject({ status: 404 });
  });

  it("موقوف ⇒ 409 STUDENT_INACTIVE، وبلا دخول ⇒ 409 NO_LOGIN", async () => {
    dbState.pool = fakePool(replyFor({ active: false, has_login: true }, false, 0)).pool;
    expect(await setGrant(1, 9, "student", "s1", "attendance.record", true)).toMatchObject({ status: 409, code: "STUDENT_INACTIVE" });
    dbState.pool = fakePool(replyFor({ active: true, has_login: false }, false, 0)).pool;
    expect(await setGrant(1, 9, "student", "s1", "attendance.record", true)).toMatchObject({ status: 409, code: "NO_LOGIN" });
  });

  it("السقف: العريف الرابع ⇒ 409 ARIF_CAP ولا INSERT", async () => {
    const { pool, calls } = fakePool(replyFor(WITH_LOGIN.rows[0], false, 3));
    dbState.pool = pool;
    expect(await setGrant(1, 9, "student", "s4", "attendance.record", true)).toMatchObject({
      ok: false,
      status: 409,
      code: "ARIF_CAP",
      error: "وصلت الحلقة للحد الأقصى من العرفاء",
    });
    expect(calls.some((c) => c.text.startsWith("INSERT"))).toBe(false);
    expect(calls.at(-1)?.text).toBe("COMMIT");
  });

  it("عريف قائم يزداد صلاحياته لا يُحسب مرتين تحت السقف", async () => {
    const { pool, calls } = fakePool(replyFor(WITH_LOGIN.rows[0], true, 3));
    dbState.pool = pool;
    expect(await setGrant(1, 9, "student", "s1", "attendance.record", true)).toEqual({ ok: true });
    expect(calls.some((c) => c.text.includes("count(DISTINCT"))).toBe(false);
  });

  it("المنح تحت السقف يُدرج", async () => {
    const { pool, calls } = fakePool(replyFor(WITH_LOGIN.rows[0], false, 2));
    dbState.pool = pool;
    expect(await setGrant(1, 9, "student", "s2", "attendance.record", true)).toEqual({ ok: true });
    expect(calls.find((c) => c.text.startsWith("INSERT INTO halaqah_permission_grants"))?.params).toEqual([
      1, "student", "s2", "attendance.record", true, 9,
    ]);
  });

  it("السحب يحذف الصف (الأساس false) حتى لموقوف", async () => {
    const { pool, calls } = fakePool(replyFor({ active: false, has_login: false }, false, 0));
    dbState.pool = pool;
    expect(await setGrant(1, 9, "student", "s1", "attendance.record", false)).toEqual({ ok: true });
    expect(calls.some((c) => c.text.startsWith("DELETE FROM halaqah_permission_grants"))).toBe(true);
  });

  it("مفتاح لا ينطبق على الطالب ⇒ 400", async () => {
    dbState.pool = fakePool(() => undefined).pool;
    expect(await setGrant(1, 9, "student", "s1", "wards.review", true)).toMatchObject({ status: 400 });
  });

  it("غياب المخطط ⇒ UserError مع ROLLBACK", async () => {
    const { pool, calls } = fakePool((t) => {
      if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 1 }] };
      if (t.includes("FROM teachers")) return { rows: [{ one: 1 }] };
      if (t.startsWith("INSERT")) throw missing();
      return undefined;
    });
    dbState.pool = pool;
    await expect(setGrant(1, 9, "teacher", "5", "wards.review", true)).rejects.toThrow("يلزم تحديث قاعدة البيانات");
    expect(calls.at(-1)?.text).toBe("ROLLBACK");
  });
});

describe("القراءات المتسامحة", () => {
  it("listGrants يحوّل الصفوف و[] عند غياب الجدول", async () => {
    dbState.sql.mockResolvedValueOnce([{ permission_key: "wards.review", granted: false }]);
    expect(await listGrants(1, "teacher", "5")).toEqual([{ key: "wards.review", granted: false }]);
    dbState.sql.mockRejectedValueOnce(missing());
    expect(await listGrants(1, "teacher", "5")).toEqual([]);
  });

  it("countArifs: العدد، و0 عند غياب الجدول", async () => {
    dbState.pool = fakePool(() => ({ rows: [{ n: 2 }] })).pool;
    expect(await countArifs(1)).toBe(2);
    dbState.pool = { query: async () => Promise.reject(missing()) };
    expect(await countArifs(1)).toBe(0);
  });

  it("studentHasGrant يفحص فعّال/غير محذوف/له دخول، وfalse عند غياب الجدول", async () => {
    const { pool, calls } = fakePool(() => ({ rows: [{ granted: true }] }));
    dbState.pool = pool;
    expect(await studentHasGrant(1, "s1", "attendance.record")).toBe(true);
    expect(calls[0].text).toContain("s.active AND s.deleted_at IS NULL");
    expect(calls[0].text).toContain("student_accounts");
    dbState.pool = { query: async () => Promise.reject(missing()) };
    expect(await studentHasGrant(1, "s1", "attendance.record")).toBe(false);
  });

  it("clearStudentGrants يحذف بنطاق الحلقة والطالب ويبتلع غياب الجدول", async () => {
    dbState.sql.mockResolvedValueOnce([]);
    await clearStudentGrants(1, "s1");
    const call = dbState.sql.mock.calls[0];
    expect((call[0] as string[]).join("?")).toContain("subject_kind = 'student'");
    expect(call.slice(1)).toEqual([1, "s1"]);
    dbState.sql.mockRejectedValueOnce(missing());
    await expect(clearStudentGrants(1, "s1")).resolves.toBeUndefined();
  });
});
