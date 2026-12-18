import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool } from "@/lib/team/tx-test-utils";

vi.mock("server-only", () => ({}));
const dbState = vi.hoisted(() => ({ pool: null as unknown, sql: vi.fn(), upsertStudent: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: () => ({ pool: dbState.pool, sql: dbState.sql }),
  upsertStudent: dbState.upsertStudent,
}));

import {
  MAX_PENDING_PER_HALAQAH,
  countPendingRegistrationRequests,
  createRegistrationRequest,
  decideRegistrationRequest,
  findRegistrationHalaqah,
  getOrCreateRegistrationCode,
  isRegistrationCode,
  newRegistrationCode,
  rotateRegistrationCode,
} from "./halaqah-registration-db";

const missing = () => Object.assign(new Error("missing"), { code: "42P01" });
const sqlText = (call: unknown[]) => (call[0] as readonly string[]).join("?").replace(/\s+/g, " ").trim();

beforeEach(() => {
  vi.clearAllMocks();
  dbState.sql.mockReset();
  dbState.upsertStudent.mockReset();
});

describe("الرمز العام", () => {
  it("الرمز المولَّد غير قابل للتخمين ويطابق شكله، والمجهول/القصير مرفوض", () => {
    const a = newRegistrationCode();
    expect(isRegistrationCode(a)).toBe(true);
    expect(a.length).toBeGreaterThanOrEqual(16);
    expect(a).not.toBe(newRegistrationCode());
    for (const bad of ["", "abc", "12 34", "../etc/passwd", "x".repeat(41), 5, null]) expect(isRegistrationCode(bad)).toBe(false);
  });

  it("يعيد الرمز القائم بلا توليد", async () => {
    dbState.sql.mockResolvedValueOnce([{ public_registration_code: "EXISTINGCODE123456" }]);
    expect(await getOrCreateRegistrationCode(7)).toBe("EXISTINGCODE123456");
    expect(dbState.sql).toHaveBeenCalledTimes(1);
  });

  it("يولّد الرمز كسولاً لحلقة مستقلة بلا رمز", async () => {
    dbState.sql.mockResolvedValueOnce([{ public_registration_code: null }]);
    dbState.sql.mockResolvedValueOnce([{ public_registration_code: "NEWCODEXXXXXXXXXXXX" }]);
    expect(await getOrCreateRegistrationCode(7)).toBe("NEWCODEXXXXXXXXXXXX");
    const update = sqlText(dbState.sql.mock.calls[1]);
    expect(update).toContain("public_registration_code IS NULL");
    expect(update).toContain("mosque_id IS NULL");
  });

  it("حلقة بجامع أو غير موجودة ⇒ null بلا كتابة، وقبل المايقريشن ⇒ null", async () => {
    dbState.sql.mockResolvedValueOnce([]);
    expect(await getOrCreateRegistrationCode(7)).toBeNull();
    expect(dbState.sql).toHaveBeenCalledTimes(1);
    dbState.sql.mockRejectedValueOnce(missing());
    expect(await getOrCreateRegistrationCode(7)).toBeNull();
  });

  it("التجديد يكتب رمزاً جديداً لحلقة مستقلة فقط (يبطل القديم)", async () => {
    dbState.sql.mockResolvedValueOnce([{ public_registration_code: "x" }]);
    const code = await rotateRegistrationCode(7);
    expect(isRegistrationCode(code)).toBe(true);
    expect(sqlText(dbState.sql.mock.calls[0])).toContain("mosque_id IS NULL");
    dbState.sql.mockResolvedValueOnce([]);
    expect(await rotateRegistrationCode(8)).toBeNull();
  });

  it("البحث بالرمز: يعيد المعرّف والاسم لحلقة مستقلة فقط، وشكل غير صالح لا يستعلم", async () => {
    expect(await findRegistrationHalaqah("short")).toBeNull();
    expect(dbState.sql).not.toHaveBeenCalled();
    dbState.sql.mockResolvedValueOnce([{ id: 7, name: "حلقة أ" }]);
    expect(await findRegistrationHalaqah("ABCDEFGHIJKLMNOP")).toEqual({ id: 7, name: "حلقة أ" });
    expect(sqlText(dbState.sql.mock.calls[0])).toContain("mosque_id IS NULL");
    dbState.sql.mockResolvedValueOnce([]);
    expect(await findRegistrationHalaqah("ABCDEFGHIJKLMNOP")).toBeNull();
  });
});

describe("إنشاء الطلب (FR-107: بانتظار فقط)", () => {
  const input = { name: "طالب أ", phone: "0500000000", birthYear: 2014, level: "beginner" as const };

  it("يُدرج طلباً pending بإقرار الخصوصية ولا يلمس جدول الطلاب", async () => {
    const fake = fakePool((t) => {
      if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 7 }] };
      if (t.includes("count(*)")) return { rows: [{ n: 2 }] };
      if (t.startsWith("INSERT INTO halaqah_registration_requests")) return { rows: [{ id: 41 }] };
      return undefined;
    });
    dbState.pool = fake.pool;
    expect(await createRegistrationRequest(7, input)).toEqual({ ok: true, id: 41, duplicate: false });
    const insert = fake.calls.find((c) => c.text.startsWith("INSERT INTO halaqah_registration_requests"))!;
    expect(insert.text).toContain("'pending'");
    expect(insert.text).toContain("consent_at");
    expect(fake.calls.some((c) => /students/i.test(c.text) && !/halaqah_registration_requests/.test(c.text))).toBe(false);
    expect(dbState.upsertStudent).not.toHaveBeenCalled();
    expect(fake.calls.at(-1)?.text).toBe("COMMIT");
  });

  it("نفس الاسم والجوال خلال 24 ساعة ⇒ نجاح بلا إدراج (مكرَّر)", async () => {
    const fake = fakePool((t) => {
      if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 7 }] };
      if (t.includes("student_name = $2")) return { rows: [{ id: 40 }] };
      return undefined;
    });
    dbState.pool = fake.pool;
    expect(await createRegistrationRequest(7, input)).toEqual({ ok: true, id: null, duplicate: true });
    expect(fake.calls.some((c) => c.text.startsWith("INSERT"))).toBe(false);
  });

  it("بلغ سقف «بانتظار» ⇒ full بلا إدراج", async () => {
    const fake = fakePool((t) => {
      if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 7 }] };
      if (t.includes("count(*)")) return { rows: [{ n: MAX_PENDING_PER_HALAQAH }] };
      return undefined;
    });
    dbState.pool = fake.pool;
    expect(await createRegistrationRequest(7, input)).toEqual({ ok: false, code: "full" });
    expect(fake.calls.some((c) => c.text.startsWith("INSERT"))).toBe(false);
  });

  it("قبل المايقريشن ⇒ رسالة تحديث قاعدة البيانات", async () => {
    const fake = fakePool((t) => {
      if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 7 }] };
      throw missing();
    });
    dbState.pool = fake.pool;
    await expect(createRegistrationRequest(7, input)).rejects.toThrow("يلزم تحديث قاعدة البيانات");
  });
});

describe("القبول والرفض (ذرّي)", () => {
  /** حالة طلب واحد حيّة تحاكي قفل FOR UPDATE: الطلبان المتزامنان يُسلسلان */
  function world(initial: { status: string; halaqahId?: number; mosqueId?: number | null }) {
    const state = { status: initial.status, studentId: null as string | null };
    const fake = fakePool((t, params) => {
      if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 7 }] };
      if (t.includes("mosque_id FROM halaqahs")) return { rows: [{ mosque_id: initial.mosqueId ?? null }] };
      if (t.startsWith("SELECT id, student_name, status")) {
        if (params[1] !== (initial.halaqahId ?? 7)) return { rows: [] };
        return { rows: [{ id: 5, student_name: "طالب أ", status: state.status }] };
      }
      if (t.startsWith("UPDATE halaqah_registration_requests")) {
        state.status = params[0] as string;
        state.studentId = params[2] as string | null;
        return { rows: [] };
      }
      return undefined;
    });
    dbState.pool = fake.pool;
    return { state, fake };
  }

  it("قبول: ينشئ الطالب بمسار الإضافة نفسه داخل معاملة الطلب، ثم يحدّث الطلب accepted", async () => {
    const { state, fake } = world({ status: "pending" });
    dbState.upsertStudent.mockResolvedValue(true);
    const res = await decideRegistrationRequest({ halaqahId: 7, requestId: 5, decision: "accept", teacherId: 3 });
    expect(res.ok && res.studentId).toBeTruthy();
    expect(dbState.upsertStudent).toHaveBeenCalledTimes(1);
    const [halaqahId, student, , outer] = dbState.upsertStudent.mock.calls[0];
    expect(halaqahId).toBe(7);
    expect(student).toMatchObject({ name: "طالب أ", active: true, group: "", ranges: [] });
    expect(outer).toBeDefined(); // نفس العميل = نفس المعاملة
    expect(state.status).toBe("accepted");
    expect(state.studentId).toBe(student.id);
    expect(fake.calls.some((c) => c.text === "COMMIT")).toBe(true);
    expect(fake.calls.some((c) => c.text.includes("FOR UPDATE") && c.text.includes("halaqah_id = $2"))).toBe(true);
  });

  it("رفض: لا طالب، والحالة rejected", async () => {
    const { state } = world({ status: "pending" });
    const res = await decideRegistrationRequest({ halaqahId: 7, requestId: 5, decision: "reject", teacherId: 3 });
    expect(res).toEqual({ ok: true, studentId: null, name: "طالب أ" });
    expect(dbState.upsertStudent).not.toHaveBeenCalled();
    expect(state.status).toBe("rejected");
  });

  it("معالَج سابقاً ⇒ already_decided ولا طالب جديد", async () => {
    world({ status: "accepted" });
    const res = await decideRegistrationRequest({ halaqahId: 7, requestId: 5, decision: "accept", teacherId: 3 });
    expect(res).toEqual({ ok: false, code: "already_decided" });
    expect(dbState.upsertStudent).not.toHaveBeenCalled();
  });

  it("طلب حلقة أخرى ⇒ not_found (لا تسرّب عبر الحلقات)", async () => {
    world({ status: "pending", halaqahId: 9 });
    const res = await decideRegistrationRequest({ halaqahId: 7, requestId: 5, decision: "accept", teacherId: 3 });
    expect(res).toEqual({ ok: false, code: "not_found" });
    expect(dbState.upsertStudent).not.toHaveBeenCalled();
  });

  it("حلقة انضمت لجامع ⇒ not_found، لا طالب ويبقى الطلب pending", async () => {
    const { state } = world({ status: "pending", mosqueId: 3 });
    const res = await decideRegistrationRequest({ halaqahId: 7, requestId: 5, decision: "accept", teacherId: 3 });
    expect(res).toEqual({ ok: false, code: "not_found" });
    expect(dbState.upsertStudent).not.toHaveBeenCalled();
    expect(state.status).toBe("pending");
    expect(state.studentId).toBeNull();
  });

  it("حلقة مستقلة (mosque_id null) ⇒ القبول يعمل", async () => {
    const { state } = world({ status: "pending", mosqueId: null });
    dbState.upsertStudent.mockResolvedValue(true);
    const res = await decideRegistrationRequest({ halaqahId: 7, requestId: 5, decision: "accept", teacherId: 3 });
    expect(res.ok).toBe(true);
    expect(state.status).toBe("accepted");
  });

  it("فشل إنشاء الطالب ⇒ ROLLBACK ولا يُقبل الطلب (لا قبول بلا طالب)", async () => {
    const { state, fake } = world({ status: "pending" });
    dbState.upsertStudent.mockRejectedValue(new Error("boom"));
    await expect(decideRegistrationRequest({ halaqahId: 7, requestId: 5, decision: "accept", teacherId: 3 })).rejects.toThrow("boom");
    expect(state.status).toBe("pending");
    expect(fake.calls.some((c) => c.text === "ROLLBACK")).toBe(true);
    expect(fake.calls.some((c) => c.text === "COMMIT")).toBe(false);
  });
});

describe("العدّاد", () => {
  it("يعدّ بانتظار الحلقة فقط، وقبل المايقريشن صفر", async () => {
    dbState.sql.mockResolvedValueOnce([{ n: 4 }]);
    expect(await countPendingRegistrationRequests(7)).toBe(4);
    expect(sqlText(dbState.sql.mock.calls[0])).toContain("status = 'pending'");
    dbState.sql.mockRejectedValueOnce(missing());
    expect(await countPendingRegistrationRequests(7)).toBe(0);
  });
});
