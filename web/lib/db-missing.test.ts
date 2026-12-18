import { describe, expect, it } from "vitest";
import { getPostgresErrorCode, isMissingSchemaError } from "./db-missing";

/** شكل الخطأ كما يرميه db().sql من @netlify/database */
function netlifySqlWrap(pgCode: string): Error {
  return Object.assign(new Error("Failed query: SELECT ..."), { cause: { code: pgCode } });
}

describe("isMissingSchemaError", () => {
  it("42P01 و42703 فقط", () => {
    expect(isMissingSchemaError({ code: "42P01" })).toBe(true);
    expect(isMissingSchemaError(Object.assign(new Error("x"), { code: "42703" }))).toBe(true);
    expect(isMissingSchemaError({ code: "23505" })).toBe(false);
    expect(isMissingSchemaError(new Error("boom"))).toBe(false);
  });

  it("يلتقط الرمز من cause كما في @netlify/database", () => {
    expect(isMissingSchemaError(netlifySqlWrap("42703"))).toBe(true);
    expect(isMissingSchemaError(netlifySqlWrap("42P01"))).toBe(true);
    expect(isMissingSchemaError(netlifySqlWrap("23505"))).toBe(false);
  });

  it("حلقة cause لا تعلق", () => {
    const inner: { code: string; cause?: unknown } = { code: "99999" };
    const outer = Object.assign(new Error("wrap"), { cause: inner });
    inner.cause = outer;
    expect(isMissingSchemaError(outer)).toBe(false);
  });

  it("قيم غير كائنات ⇒ false", () => {
    expect(isMissingSchemaError(null)).toBe(false);
    expect(isMissingSchemaError(undefined)).toBe(false);
    expect(isMissingSchemaError("42P01")).toBe(false);
  });
});

describe("getPostgresErrorCode", () => {
  it("من الخطأ المباشر أو من cause", () => {
    expect(getPostgresErrorCode({ code: "23503" })).toBe("23503");
    expect(getPostgresErrorCode(netlifySqlWrap("23505"))).toBe("23505");
  });
});