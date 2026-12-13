import { beforeEach, describe, expect, it, vi } from "vitest";

const logMocks = vi.hoisted(() => ({ logServerError: vi.fn(async () => undefined) }));
vi.mock("@/lib/dev-error-log", () => logMocks);

const { errorResponse, GENERIC_ERROR_MESSAGE } = await import("./error-response");
const { UserError } = await import("./user-error");

beforeEach(() => vi.clearAllMocks());

describe("errorResponse", () => {
  it("UserError: رسالته بـ400 بلا تسجيل", async () => {
    const res = await errorResponse("x", new UserError("اسم الطالب مطلوب"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "اسم الطالب مطلوب" });
    expect(logMocks.logServerError).not.toHaveBeenCalled();
  });
  it("خطأ عادي (مثل قيد قاعدة): رسالة عامة بـ500 ويُسجَّل", async () => {
    const err = new Error('duplicate key value violates unique constraint "students_pkey"');
    const res = await errorResponse("x", err);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: GENERIC_ERROR_MESSAGE });
    expect(JSON.stringify(body)).not.toContain("students_pkey");
    expect(logMocks.logServerError).toHaveBeenCalledWith("x", err);
  });
  it("JSON تالف: 400 عام بلا تسجيل", async () => {
    const res = await errorResponse("x", new SyntaxError("Unexpected token"));
    expect(res.status).toBe(400);
    expect(logMocks.logServerError).not.toHaveBeenCalled();
  });
});
