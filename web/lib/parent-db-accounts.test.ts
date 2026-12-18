import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool, sqlText } from "./team/tx-test-utils";

/* 009 US9 — إنشاء/بحث/ربط/إعادة تعيين حسابات الأولياء بعميل وهمي. كل القيم وهمية. */

const dbState = vi.hoisted(() => ({ pool: null as unknown, sql: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: dbState.pool, sql: dbState.sql }) }));

const {
  createParentWithUsername,
  findParentByIdentifier,
  isValidParentEmail,
  linkExistingParent,
  listHalaqahStudentParents,
  needsConsent,
  resetParentPassword,
} = await import("./parent-db");
const { UserError } = await import("./user-error");

const BASE = {
  halaqahId: 7,
  teacherId: 3,
  studentId: "s1",
  name: "أبو طالب أ",
  username: "abu.talib",
  email: null as string | null,
  passwordHash: "salt:hash",
};

function createWorld(opts: { student?: boolean; conflict?: "username" | "email"; missingColumn?: boolean } = {}) {
  const fake = fakePool((t) => {
    if (opts.missingColumn && t.startsWith("INSERT INTO parents")) {
      throw Object.assign(new Error("no column"), { code: "42703" });
    }
    if (t.startsWith("SELECT 1 FROM students")) return { rows: opts.student === false ? [] : [{ "?column?": 1 }] };
    if (t.startsWith("INSERT INTO parents")) {
      return opts.conflict ? { rows: [], rowCount: 0 } : { rows: [{ id: 41 }], rowCount: 1 };
    }
    if (t.startsWith("SELECT 1 FROM parents WHERE lower(username)")) {
      return { rows: opts.conflict === "username" ? [{ "?column?": 1 }] : [] };
    }
    if (t.startsWith("SELECT id FROM memberships")) return { rows: [], rowCount: 0 };
    if (t.startsWith("INSERT INTO users")) return { rows: [{ id: 90 }], rowCount: 1 };
    return undefined;
  });
  dbState.pool = fake.pool;
  return fake;
}

beforeEach(() => {
  dbState.sql.mockReset();
});

describe("createParentWithUsername", () => {
  it("بلا بريد: بريد وهمي + email_is_placeholder + هوية بلا بريد + ربط بالابن + COMMIT", async () => {
    const { calls, release } = createWorld();
    expect(await createParentWithUsername(BASE)).toEqual({ ok: true, parentId: 41 });

    const insert = calls.find((c) => c.text.startsWith("INSERT INTO parents"));
    expect(insert?.params).toEqual(["abu.talib@parent.invalid", "أبو طالب أ", "salt:hash", "abu.talib", true, 3]);
    const usersInsert = calls.find((c) => c.text.startsWith("INSERT INTO users"));
    expect(usersInsert?.params).toEqual(["أبو طالب أ", null, "parent:41"]);
    expect(calls.find((c) => c.text.startsWith("INSERT INTO parent_children"))?.params).toEqual([41, 7, "s1"]);
    expect(calls.at(-1)?.text).toBe("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("ببريد حقيقي: يُخزَّن موحَّداً وبلا علامة وهمي، والهوية تحمله", async () => {
    const { calls } = createWorld();
    await createParentWithUsername({ ...BASE, email: "Abu@Example.com" });
    const insert = calls.find((c) => c.text.startsWith("INSERT INTO parents"));
    expect(insert?.params).toEqual(["abu@example.com", "أبو طالب أ", "salt:hash", "abu.talib", false, 3]);
    const usersInsert = calls.find((c) => c.text.startsWith("INSERT INTO users"));
    expect(usersInsert?.params[1]).toBe("abu@example.com");
  });

  it("طالب غير موجود/محذوف/خارج الحلقة ⇒ STUDENT_NOT_FOUND بلا إدراج", async () => {
    const { calls } = createWorld({ student: false });
    expect(await createParentWithUsername(BASE)).toEqual({ ok: false, code: "STUDENT_NOT_FOUND" });
    expect(calls.some((c) => c.text.startsWith("INSERT"))).toBe(false);
    expect(calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("اسم دخول مكرّر ⇒ USERNAME_TAKEN وROLLBACK", async () => {
    const { calls } = createWorld({ conflict: "username" });
    expect(await createParentWithUsername(BASE)).toEqual({ ok: false, code: "USERNAME_TAKEN" });
    expect(calls.some((c) => c.text.startsWith("INSERT INTO parent_children"))).toBe(false);
    expect(calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("بريد مكرّر ⇒ EMAIL_EXISTS بلا أي بيان عن الحساب", async () => {
    createWorld({ conflict: "email" });
    const result = await createParentWithUsername({ ...BASE, email: "abu@example.com" });
    expect(result).toEqual({ ok: false, code: "EMAIL_EXISTS" });
  });

  it("عمود غير موجود (قبل المايقريشن) ⇒ UserError «يلزم تحديث قاعدة البيانات»", async () => {
    const { calls } = createWorld({ missingColumn: true });
    await expect(createParentWithUsername(BASE)).rejects.toThrow(UserError);
    await expect(createParentWithUsername(BASE)).rejects.toThrow("يلزم تحديث قاعدة البيانات");
    expect(calls.some((c) => c.text === "ROLLBACK")).toBe(true);
  });

  it("لا تُمرَّر كلمة المرور الخام لأي استعلام (البصمة فقط)", async () => {
    const { calls } = createWorld();
    await createParentWithUsername({ ...BASE, passwordHash: "salt:hash" });
    expect(JSON.stringify(calls)).not.toContain("plain");
  });
});

describe("isValidParentEmail", () => {
  it("يرفض البريد الوهمي؛ البريد الحقيقي يُقبل", () => {
    expect(isValidParentEmail("abu@parent.invalid")).toBe(false);
    expect(isValidParentEmail("abu@example.com")).toBe(true);
  });
});

describe("findParentByIdentifier", () => {
  const ROW = { id: 5, email: "x@parent.invalid", name: "أبو طالب أ", session_version: 2, password_hash: "s:h" };

  it("اسم دخول ⇒ استعلام lower(username)", async () => {
    dbState.sql.mockResolvedValue([ROW]);
    const parent = await findParentByIdentifier({ kind: "username", value: "abu.talib" });
    expect(parent).toMatchObject({ id: 5, name: "أبو طالب أ", sessionVersion: 2, passwordHash: "s:h" });
    expect(sqlText(dbState.sql.mock.calls[0])).toContain("lower(username)");
    expect(dbState.sql.mock.calls[0].slice(1)).toEqual(["abu.talib"]);
  });

  it("بريد ⇒ الاستعلام القديم بالبريد (سلوك قائم)", async () => {
    dbState.sql.mockResolvedValue([ROW]);
    await findParentByIdentifier({ kind: "email", value: "a@b.com" });
    const text = sqlText(dbState.sql.mock.calls[0]);
    expect(text).toContain("WHERE email =");
    expect(text).not.toContain("username");
  });

  it("غير موجود ⇒ null", async () => {
    dbState.sql.mockResolvedValue([]);
    expect(await findParentByIdentifier({ kind: "username", value: "nobody" })).toBeNull();
  });

  it("عمود username غير موجود ⇒ null (السلوك القديم) لا رمي", async () => {
    dbState.sql.mockRejectedValue(Object.assign(new Error("x"), { code: "42703" }));
    expect(await findParentByIdentifier({ kind: "username", value: "abu.talib" })).toBeNull();
  });

  it("42703 ملفوف في cause ⇒ null", async () => {
    dbState.sql.mockRejectedValue(Object.assign(new Error("Failed query: SELECT"), { cause: { code: "42703" } }));
    expect(await findParentByIdentifier({ kind: "username", value: "abu.talib" })).toBeNull();
  });

  it("خطأ آخر يُرمى", async () => {
    dbState.sql.mockRejectedValue(new Error("boom"));
    await expect(findParentByIdentifier({ kind: "username", value: "abu.talib" })).rejects.toThrow("boom");
  });
});

describe("linkExistingParent", () => {
  it("يربط ولياً مرتبطاً أصلاً بالحلقة", async () => {
    dbState.sql
      .mockResolvedValueOnce([{ x: 1 }])
      .mockResolvedValueOnce([{ parent_id: 12 }])
      .mockResolvedValueOnce([]);
    expect(await linkExistingParent({ halaqahId: 7, studentId: "s1", parentId: 12 })).toEqual({
      ok: true,
      parentId: 12,
    });
    expect(sqlText(dbState.sql.mock.calls[2])).toContain("ON CONFLICT DO NOTHING");
  });

  it("طالب خارج الحلقة ⇒ student_not_found", async () => {
    dbState.sql.mockResolvedValueOnce([]);
    expect(await linkExistingParent({ halaqahId: 7, studentId: "zz", parentId: 1 })).toEqual({
      ok: false,
      code: "student_not_found",
    });
  });

  it("بالمعرّف: لا يقبل إلا ولياً مربوطاً أصلاً بحلقتك", async () => {
    dbState.sql.mockResolvedValueOnce([{ x: 1 }]).mockResolvedValueOnce([]);
    expect(await linkExistingParent({ halaqahId: 7, studentId: "s1", parentId: 99 })).toEqual({
      ok: false,
      code: "parent_not_found",
    });
    expect(sqlText(dbState.sql.mock.calls[1])).toContain("FROM parent_children");
  });
});

describe("resetParentPassword", () => {
  it("ينجح: الشرط يحصر بولي أنشأته حلقتك ومربوط بها، ويرفع نسخة الجلسة", async () => {
    dbState.sql.mockResolvedValue([{ id: 5 }]);
    expect(await resetParentPassword({ halaqahId: 7, parentId: 5, passwordHash: "s:h" })).toEqual({ ok: true });
    const text = sqlText(dbState.sql.mock.calls[0]);
    expect(text).toContain("session_version = session_version + 1");
    expect(text).toContain("created_by_teacher_id IN");
    expect(text).toContain("FROM parent_children");
    expect(dbState.sql.mock.calls[0].slice(1)).toContain(7);
  });

  it("ولي غير مرتبط بحلقتك ⇒ not_found", async () => {
    dbState.sql.mockResolvedValue([]);
    expect(await resetParentPassword({ halaqahId: 7, parentId: 5, passwordHash: "s:h" })).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("مع اسم دخول جديد: يُحدَّث في نفس الجملة", async () => {
    dbState.sql.mockResolvedValue([{ id: 5 }]);
    await resetParentPassword({ halaqahId: 7, parentId: 5, passwordHash: "s:h", username: "new.name" });
    expect(sqlText(dbState.sql.mock.calls[0])).toContain("username =");
    expect(dbState.sql.mock.calls[0].slice(1)).toContain("new.name");
  });

  it("اسم دخول مأخوذ (23505) ⇒ username_taken", async () => {
    dbState.sql.mockRejectedValue(Object.assign(new Error("dup"), { cause: { code: "23505" } }));
    expect(await resetParentPassword({ halaqahId: 7, parentId: 5, passwordHash: "s:h", username: "taken" })).toEqual({
      ok: false,
      code: "username_taken",
    });
  });

  it("عمود غير موجود ⇒ UserError", async () => {
    dbState.sql.mockRejectedValue(Object.assign(new Error("x"), { code: "42703" }));
    await expect(resetParentPassword({ halaqahId: 7, parentId: 5, passwordHash: "s:h" })).rejects.toThrow(
      "يلزم تحديث قاعدة البيانات",
    );
  });
});

describe("needsConsent", () => {
  it("ولي أنشأه مشرف بلا إقرار ⇒ true", async () => {
    dbState.sql.mockResolvedValue([{ needs: true }]);
    expect(await needsConsent(5)).toBe(true);
    const text = sqlText(dbState.sql.mock.calls[0]);
    expect(text).toContain("created_by_teacher_id IS NOT NULL");
    expect(text).toContain("privacy_consents");
  });

  it("له إقرار أو سجّل بنفسه ⇒ false", async () => {
    dbState.sql.mockResolvedValue([{ needs: false }]);
    expect(await needsConsent(5)).toBe(false);
  });

  it("ولي غير موجود ⇒ false", async () => {
    dbState.sql.mockResolvedValue([]);
    expect(await needsConsent(5)).toBe(false);
  });

  it("عمود غير موجود ⇒ false (السلوك القديم: لا اشتراط)", async () => {
    dbState.sql.mockRejectedValue(Object.assign(new Error("x"), { code: "42703" }));
    expect(await needsConsent(5)).toBe(false);
  });
});

describe("listHalaqahStudentParents: يُعرض اسم الدخول لا البريد الوهمي", () => {
  it("حساب بلا بريد ⇒ login = اسم الدخول (نوع username)، وحساب ببريد حقيقي ⇒ البريد", async () => {
    dbState.sql.mockResolvedValue([
      { student_id: "s1", parent_id: 5, name: "أب أ", email: "abu.talib@parent.invalid", username: "abu.talib" },
      { student_id: "s1", parent_id: 6, name: "أب ب", email: "ab@example.com", username: null },
    ]);
    const grouped = await listHalaqahStudentParents(7);
    expect(grouped.s1).toEqual([
      { parentId: 5, name: "أب أ", login: "abu.talib", loginKind: "username" },
      { parentId: 6, name: "أب ب", login: "ab@example.com", loginKind: "email" },
    ]);
    expect(JSON.stringify(grouped)).not.toContain("parent.invalid");
  });

  it("قبل المايقريشن (لا عمود username) ⇒ يرجع للاستعلام بلا العمود", async () => {
    dbState.sql
      .mockRejectedValueOnce(Object.assign(new Error("x"), { code: "42703" }))
      .mockResolvedValueOnce([{ student_id: "s1", parent_id: 6, name: "أب ب", email: "ab@example.com" }]);
    const grouped = await listHalaqahStudentParents(7);
    expect(grouped.s1[0]).toMatchObject({ login: "ab@example.com", loginKind: "email" });
  });
});
