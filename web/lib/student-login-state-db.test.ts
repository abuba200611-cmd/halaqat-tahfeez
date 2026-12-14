import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 T049 — حالة دخول الطالب لحراسة «حساب واحد» (FR-030). محاكاة DB؛ القيم وهمية.
*/

const sqlMock = vi.fn();
vi.mock("./db", () => ({ db: vi.fn(() => ({ sql: sqlMock })) }));

import {
  canIssueLinkCode,
  canSetCredentials,
  getStudentLoginState,
  usernameTakenByOther,
  type StudentLoginState,
} from "./student-login-state-db";

function row(over: Record<string, unknown> = {}) {
  return { username: null, has_password: false, has_google: false, has_link: false, ...over };
}

beforeEach(() => sqlMock.mockReset());

describe("getStudentLoginState", () => {
  it("بلا أي دخول ⇒ none", async () => {
    sqlMock.mockResolvedValue([row()]);
    expect(await getStudentLoginState(7, "s1")).toEqual({ kind: "none", username: null });
  });

  it("username وكلمة مرور ⇒ password مع الاسم", async () => {
    sqlMock.mockResolvedValue([row({ username: "ali.1", has_password: true })]);
    expect(await getStudentLoginState(7, "s1")).toEqual({ kind: "password", username: "ali.1" });
  });

  it("صف student_accounts ⇒ google (حتى لو له username بلا كلمة مرور)", async () => {
    sqlMock.mockResolvedValue([row({ username: "ali.1", has_google: true })]);
    expect(await getStudentLoginState(7, "s1")).toEqual({ kind: "google", username: "ali.1" });
  });

  it("صف student_links ⇒ link", async () => {
    sqlMock.mockResolvedValue([row({ has_link: true })]);
    expect(await getStudentLoginState(7, "s1")).toEqual({ kind: "link", username: null });
  });

  it("الأسبقية عند التعدد: google ثم link ثم password", async () => {
    sqlMock.mockResolvedValue([row({ username: "u.1", has_password: true, has_google: true, has_link: true })]);
    expect((await getStudentLoginState(7, "s1")).kind).toBe("google");
    sqlMock.mockResolvedValue([row({ username: "u.1", has_password: true, has_link: true })]);
    expect((await getStudentLoginState(7, "s1")).kind).toBe("link");
  });

  it("username بلا كلمة مرور ولا حساب ⇒ ليس none (مقبض هوية Google يتيم) فلا يُسمح بإعادة تعيينه", async () => {
    sqlMock.mockResolvedValue([row({ username: "orphan.1" })]);
    const state = await getStudentLoginState(7, "s1");
    expect(state.kind).not.toBe("none");
    expect(canSetCredentials(state, "orphan.1")).toBe(false);
    expect(canIssueLinkCode(state)).toBe(false);
  });

  it("طالب محذوف/غير موجود (لا صفوف) ⇒ none", async () => {
    sqlMock.mockResolvedValue([]);
    expect(await getStudentLoginState(7, "ghost")).toEqual({ kind: "none", username: null });
  });

  it("قراءة فقط ومحصورة بالحلقة والمحذوف", async () => {
    sqlMock.mockResolvedValue([row()]);
    await getStudentLoginState(7, "s1");
    const text = (sqlMock.mock.calls[0][0] as readonly string[]).join("?").replace(/\s+/g, " ");
    expect(text).toMatch(/^\s*SELECT/);
    expect(text).not.toMatch(/INSERT|UPDATE|DELETE/);
    expect(text).toContain("deleted_at IS NULL");
    expect(text).toContain("student_accounts");
    expect(text).toContain("student_links");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7, "s1", 7, "s1", 7, "s1"].slice(0, sqlMock.mock.calls[0].length - 1));
  });
});

describe("canSetCredentials", () => {
  const none: StudentLoginState = { kind: "none", username: null };
  const password: StudentLoginState = { kind: "password", username: "Ali.One" };

  it("none ⇒ مسموح", () => expect(canSetCredentials(none, "any.name")).toBe(true));
  it("password ⇒ مسموح فقط عند تطابق الاسم بلا حساسية حالة", () => {
    expect(canSetCredentials(password, "ali.one")).toBe(true);
    expect(canSetCredentials(password, "ALI.ONE")).toBe(true);
    expect(canSetCredentials(password, "other.name")).toBe(false);
  });
  it("google وlink ⇒ ممنوع", () => {
    expect(canSetCredentials({ kind: "google", username: "x.1" }, "x.1")).toBe(false);
    expect(canSetCredentials({ kind: "link", username: null }, "x.1")).toBe(false);
  });
});

describe("canIssueLinkCode", () => {
  it("none فقط", () => {
    expect(canIssueLinkCode({ kind: "none", username: null })).toBe(true);
    expect(canIssueLinkCode({ kind: "password", username: "a.b" })).toBe(false);
    expect(canIssueLinkCode({ kind: "google", username: null })).toBe(false);
    expect(canIssueLinkCode({ kind: "link", username: null })).toBe(false);
  });
});

describe("usernameTakenByOther (FR-027)", () => {
  it("يفحص الجدولين بلا حساسية حالة ويستثني الطالب نفسه", async () => {
    sqlMock.mockResolvedValue([]);
    expect(await usernameTakenByOther(7, "s1", "ali.1")).toBe(false);
    const text = (sqlMock.mock.calls[0][0] as TemplateStringsArray).join("?");
    expect(text).toContain("FROM students");
    expect(text).toContain("FROM student_links");
    expect(text).toContain("lower(username)");
    expect(text).toContain("lower(link_username)");
    expect(text).toContain("NOT (teacher_id =");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(["ali.1", 7, "s1", "ali.1", 7, "s1"]);
  });

  it("صف موجود ⇒ مأخوذ", async () => {
    sqlMock.mockResolvedValue([{ "?column?": 1 }]);
    expect(await usernameTakenByOther(7, "s1", "ali.1")).toBe(true);
  });
});
