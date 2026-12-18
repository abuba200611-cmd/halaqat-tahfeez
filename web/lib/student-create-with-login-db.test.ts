import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool } from "./team/tx-test-utils";

/* 009 US10 (FR-096–100، D13) — طالب جديد + دخوله في معاملة واحدة. قيم وهمية، عميل pg وهمي. */

const mocks = vi.hoisted(() => ({
  pool: null as unknown,
  upsertStudent: vi.fn(),
  setStudentCredentials: vi.fn(),
  usernameTakenByOther: vi.fn(),
  recordLoginSource: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: () => ({ pool: mocks.pool }),
  upsertStudent: mocks.upsertStudent,
  setStudentCredentials: mocks.setStudentCredentials,
}));
vi.mock("@/lib/student-login-state-db", () => ({ usernameTakenByOther: mocks.usernameTakenByOther }));
vi.mock("@/lib/login-source-db", () => ({ recordLoginSource: mocks.recordLoginSource }));

const { createStudentWithLogin } = await import("./student-create-with-login-db");
const { UserError } = await import("./user-error");

const INPUT = { halaqahId: 7, name: "طالب أ", group: "المجموعة أ", username: "talib.a", passwordHash: "salt:hash" };

let fake: ReturnType<typeof fakePool>;
beforeEach(() => {
  vi.clearAllMocks();
  fake = fakePool(() => undefined);
  mocks.pool = fake.pool;
  mocks.upsertStudent.mockResolvedValue(true);
  mocks.setStudentCredentials.mockResolvedValue(undefined);
  mocks.usernameTakenByOther.mockResolvedValue(false);
  mocks.recordLoginSource.mockResolvedValue(undefined);
});

describe("createStudentWithLogin", () => {
  it("ينشئ الطالب وبياناته بنفس العميل داخل BEGIN…COMMIT", async () => {
    const result = await createStudentWithLogin(INPUT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.studentId).toMatch(/^[0-9a-f]{16}$/);

    const [teacherId, student, sortOrder, upsertClient] = mocks.upsertStudent.mock.calls[0];
    expect(teacherId).toBe(7);
    expect(student).toMatchObject({ id: result.studentId, name: "طالب أ", group: "المجموعة أ", active: true, ranges: [] });
    expect(sortOrder).toBe(0);
    const credArgs = mocks.setStudentCredentials.mock.calls[0];
    expect(credArgs.slice(0, 4)).toEqual([7, result.studentId, "talib.a", "salt:hash"]);
    // العميل نفسه في الدالتين = معاملة واحدة
    expect(upsertClient).toBe(credArgs[4]);
    expect(fake.calls.map((c) => c.text)).toEqual(["BEGIN", "COMMIT"]);
    expect(fake.release).toHaveBeenCalledTimes(1);
  });

  it("المصدر «teacher» بعد COMMIT فقط", async () => {
    const result = await createStudentWithLogin(INPUT);
    if (!result.ok) throw new Error("unexpected");
    expect(mocks.recordLoginSource).toHaveBeenCalledWith(7, result.studentId, "teacher");
    expect(mocks.recordLoginSource.mock.invocationCallOrder[0]).toBeGreaterThan(
      fake.client.query.mock.invocationCallOrder.at(-1) ?? 0,
    );
  });

  it("فشل تسجيل المصدر متسامح: النجاح يبقى", async () => {
    mocks.recordLoginSource.mockRejectedValue(new Error("boom"));
    expect((await createStudentWithLogin(INPUT)).ok).toBe(true);
  });

  it("اسم مستخدم مأخوذ (فحص مسبق 007، يشمل student_links) ⇒ USERNAME_TAKEN بلا معاملة", async () => {
    mocks.usernameTakenByOther.mockResolvedValue(true);
    expect(await createStudentWithLogin(INPUT)).toEqual({ ok: false, code: "USERNAME_TAKEN" });
    expect(mocks.pool && fake.pool.connect).not.toHaveBeenCalled();
    expect(mocks.upsertStudent).not.toHaveBeenCalled();
    expect(mocks.recordLoginSource).not.toHaveBeenCalled();
  });

  it("سباق: الاسم يؤخذ داخل المعاملة ⇒ ROLLBACK و USERNAME_TAKEN ولا مصدر", async () => {
    mocks.setStudentCredentials.mockRejectedValue(new UserError("اسم المستخدم مستخدم من قبل"));
    expect(await createStudentWithLogin(INPUT)).toEqual({ ok: false, code: "USERNAME_TAKEN" });
    expect(fake.calls.map((c) => c.text)).toEqual(["BEGIN", "ROLLBACK"]);
    expect(mocks.recordLoginSource).not.toHaveBeenCalled();
    expect(fake.release).toHaveBeenCalledTimes(1);
  });

  it("23505 من قيد الفرادة ⇒ USERNAME_TAKEN أيضاً", async () => {
    mocks.setStudentCredentials.mockRejectedValue(Object.assign(new Error("dup"), { cause: { code: "23505" } }));
    expect(await createStudentWithLogin(INPUT)).toEqual({ ok: false, code: "USERNAME_TAKEN" });
    expect(fake.calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("فشل منح الدخول لأي سبب آخر: ROLLBACK ويُرمى (لا طالب بلا دخول)", async () => {
    mocks.setStudentCredentials.mockRejectedValue(new Error("db down"));
    await expect(createStudentWithLogin(INPUT)).rejects.toThrow("db down");
    expect(fake.calls.map((c) => c.text)).toEqual(["BEGIN", "ROLLBACK"]);
    expect(mocks.recordLoginSource).not.toHaveBeenCalled();
  });

  it("فشل إدراج الطالب: ROLLBACK ولا منح دخول", async () => {
    mocks.upsertStudent.mockRejectedValue(new Error("insert failed"));
    await expect(createStudentWithLogin(INPUT)).rejects.toThrow("insert failed");
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
    expect(fake.calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("المعرّف موجود مسبقاً (لم يُدرَج جديداً) ⇒ خطأ وROLLBACK", async () => {
    mocks.upsertStudent.mockResolvedValue(false);
    await expect(createStudentWithLogin(INPUT)).rejects.toThrow();
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
    expect(fake.calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("معرّفان متتاليان مختلفان", async () => {
    const a = await createStudentWithLogin(INPUT);
    const b = await createStudentWithLogin(INPUT);
    if (!a.ok || !b.ok) throw new Error("unexpected");
    expect(a.studentId).not.toBe(b.studentId);
  });
});
