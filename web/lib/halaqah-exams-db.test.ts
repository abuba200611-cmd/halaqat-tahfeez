import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool } from "@/lib/team/tx-test-utils";

vi.mock("server-only", () => ({}));
const dbState = vi.hoisted(() => ({ pool: null as unknown }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: dbState.pool }) }));
const certs = vi.hoisted(() => ({ issueCertificateForResult: vi.fn() }));
vi.mock("@/lib/halaqah-certificates", () => certs);

import {
  createHalaqahNomination,
  getHalaqahExamType,
  halaqahDeductions,
  listActiveHalaqahExamTypes,
  listHalaqahNominations,
  listPublishedHalaqahResultsForStudent,
  recordHalaqahResult,
  toPublicResult,
} from "./halaqah-exams-db";

const missing = () => Object.assign(new Error("missing"), { code: "42P01" });
const typeRow = { id: 1, name: "اختبار جزء", juz_count: 1, max_score: 100, pass_mark: 60, error_rules: {}, active: true, sort_order: 1 };
const resultRow = {
  id: 9, nomination_id: 4, halaqah_id: 7, student_id: "s1", exam_date: "2026-12-15", juz_from: 30, juz_to: 30,
  max_score: 100, pass_mark: 60, errors: { jali: 1, khafi: 0, taraddud: 0, nisyan: 0 }, score: 95, passed: true,
  examiner_id: 3, notes: "ملاحظة خاصة", published_at: "2026-12-15T10:00:00Z", created_at: "2026-12-15T09:00:00Z",
  nominated_by: 3, type_id: 1, type_name: "اختبار جزء", halaqah_name: "حلقة أ", student_name: "طالب أ", examiner_name: "معلّم أ",
};
const input = { nominationId: 4, maxScore: 100, passMark: 60, errors: { jali: 1, khafi: 0, taraddud: 0, nisyan: 0 }, score: 95, passed: true, examinerId: 3, notes: "" };

beforeEach(() => {
  vi.clearAllMocks();
  certs.issueCertificateForResult.mockResolvedValue({ id: 1, code: "ATHAR-x" });
});

describe("الأنواع", () => {
  it("حلقة بلا أنواع: تُبذَر الأربعة الافتراضية مرة واحدة ثم تُقرأ", async () => {
    let seeded = false;
    const { pool, calls } = fakePool((text) => {
      if (text.startsWith("SELECT id FROM halaqah_exam_types")) return { rows: [] };
      if (text.startsWith("INSERT INTO halaqah_exam_types")) {
        seeded = true;
        return undefined;
      }
      if (text.includes("FROM halaqah_exam_types") && text.includes("AND active")) return { rows: seeded ? [typeRow] : [] };
      return undefined;
    });
    dbState.pool = pool;
    const types = await listActiveHalaqahExamTypes(7);
    expect(types).toHaveLength(1);
    expect(calls.filter((c) => c.text.startsWith("INSERT INTO halaqah_exam_types"))).toHaveLength(4);
    expect(calls.find((c) => c.text.startsWith("INSERT INTO halaqah_exam_types"))!.text).toContain("ON CONFLICT (halaqah_id, name) DO NOTHING");
  });

  it("أنواع قائمة: لا بذر، ومقيَّدة بالحلقة", async () => {
    const { pool, calls } = fakePool(() => ({ rows: [typeRow] }));
    dbState.pool = pool;
    await listActiveHalaqahExamTypes(7);
    expect(calls.some((c) => c.text.startsWith("INSERT"))).toBe(false);
    expect(calls[0].params).toEqual([7]);
  });

  it("نوع حلقة أخرى لا يُرى (الاستعلام بالحلقة)", async () => {
    const { pool, calls } = fakePool(() => ({ rows: [] }));
    dbState.pool = pool;
    expect(await getHalaqahExamType(7, 99)).toBeNull();
    expect(calls[0].text).toContain("halaqah_id = $1");
  });

  it("قواعد الخصم: افتراضيات النظام تحتها قواعد النوع", () => {
    expect(halaqahDeductions({ jali: 10 })).toEqual({ jali: 10, khafi: 2, taraddud: 1, nisyan: 3 });
    expect(halaqahDeductions(null).jali).toBe(5);
  });

  it("بذر الأنواع الافتراضية: جدول غائب ⇒ [] بلا رمي، وخطأ آخر يُعاد كما هو", async () => {
    const missingErr = missing();
    const otherErr = new Error("connection refused");
    const { pool: poolMissing } = fakePool((text) => {
      if (text.startsWith("SELECT id FROM halaqah_exam_types")) return { rows: [] };
      if (text.startsWith("INSERT INTO halaqah_exam_types")) throw missingErr;
      return undefined;
    });
    dbState.pool = poolMissing;
    await expect(listActiveHalaqahExamTypes(7)).resolves.toEqual([]);

    const { pool: poolOther } = fakePool((text) => {
      if (text.startsWith("SELECT id FROM halaqah_exam_types")) return { rows: [] };
      if (text.startsWith("INSERT INTO halaqah_exam_types")) throw otherErr;
      return undefined;
    });
    dbState.pool = poolOther;
    await expect(listActiveHalaqahExamTypes(7)).rejects.toThrow("connection refused");
  });
});

describe("الترشيح", () => {
  it("ينجح بشرط أن النوع والطالب من الحلقة نفسها", async () => {
    const { pool, calls } = fakePool((text) => {
      if (text.startsWith("INSERT INTO halaqah_exam_nominations")) return { rows: [{ id: 4 }] };
      if (text.includes("FROM halaqah_exam_nominations n")) return { rows: [{ id: 4, exam_type_id: 1, student_id: "s1", juz_from: 30, juz_to: 30, nominated_by: 3, status: "pending", note: "", created_at: "x", type_name: "اختبار جزء", student_name: "طالب أ" }] };
      return undefined;
    });
    dbState.pool = pool;
    const out = await createHalaqahNomination(7, { typeId: 1, studentId: "s1", juzFrom: 30, juzTo: 30, nominatedBy: 3, note: "" });
    expect(typeof out).toBe("object");
    const insert = calls[0].text;
    expect(insert).toContain("halaqah_exam_types WHERE id = $2 AND halaqah_id = $1");
    expect(insert).toContain("students WHERE teacher_id = $1 AND id = $3");
  });

  it("مكرر بانتظار ⇒ duplicate، وغير ذلك (نوع/طالب غريب) ⇒ invalid", async () => {
    dbState.pool = fakePool((text) => (text.startsWith("INSERT") ? { rows: [] } : { rows: [{ id: 4 }] })).pool;
    expect(await createHalaqahNomination(7, { typeId: 1, studentId: "s1", juzFrom: 30, juzTo: 30, nominatedBy: 3, note: "" })).toBe("duplicate");
    dbState.pool = fakePool(() => ({ rows: [] })).pool;
    expect(await createHalaqahNomination(7, { typeId: 1, studentId: "x", juzFrom: 30, juzTo: 30, nominatedBy: 3, note: "" })).toBe("invalid");
  });

  it("القائمة مقيَّدة بالحلقة", async () => {
    const { pool, calls } = fakePool(() => ({ rows: [] }));
    dbState.pool = pool;
    await listHalaqahNominations(7);
    expect(calls[0].text).toContain("n.halaqah_id = $1");
  });
});

describe("تسجيل النتيجة", () => {
  function world(opts: { nomination?: Record<string, unknown> | null; prior?: Record<string, unknown> | null; saved?: boolean }) {
    return fakePool((text) => {
      if (text.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 7 }] };
      if (text.includes("FROM halaqah_exam_nominations") && text.includes("FOR UPDATE")) {
        return { rows: opts.nomination === null ? [] : [opts.nomination ?? { id: 4, student_id: "s1", juz_from: 30, juz_to: 30, status: "pending" }] };
      }
      if (text.startsWith("SELECT id, published_at FROM halaqah_exam_results")) return { rows: opts.prior ? [opts.prior] : [] };
      if (text.startsWith("INSERT INTO halaqah_exam_results")) return { rows: opts.saved === false ? [] : [{ id: 9 }] };
      if (text.includes("FROM halaqah_exam_results r")) return { rows: [resultRow] };
      return undefined;
    });
  }

  it("مسوّدة: تحفظ بلا نشر ولا شهادة، والترشيح يصير done", async () => {
    const w = world({});
    dbState.pool = w.pool;
    const out = await recordHalaqahResult(7, input, false);
    expect(out && typeof out === "object" && out.firstPublish).toBe(false);
    expect(out && typeof out === "object" && out.certificate).toBeNull();
    expect(certs.issueCertificateForResult).not.toHaveBeenCalled();
    expect(w.calls.some((c) => c.text.startsWith("UPDATE halaqah_exam_nominations SET status = 'done'"))).toBe(true);
  });

  it("نشر ناجح: يصدر الشهادة داخل المعاملة نفسها ويُبلّغ أول نشر", async () => {
    const w = world({});
    dbState.pool = w.pool;
    const out = await recordHalaqahResult(7, input, true);
    expect(certs.issueCertificateForResult).toHaveBeenCalledWith(expect.anything(), 7, 9);
    expect(out && typeof out === "object" && out.firstPublish).toBe(true);
    const order = w.calls.map((c) => c.text.split(" ")[0]);
    expect(order[0]).toBe("BEGIN");
    expect(order).toContain("COMMIT");
    expect(w.release).toHaveBeenCalled();
  });

  it("نشر راسب: لا شهادة", async () => {
    dbState.pool = world({}).pool;
    const out = await recordHalaqahResult(7, { ...input, score: 40, passed: false }, true);
    expect(certs.issueCertificateForResult).not.toHaveBeenCalled();
    expect(out && typeof out === "object" && out.certificate).toBeNull();
  });

  it("منشورة سابقاً ⇒ published بلا كتابة", async () => {
    const w = world({ prior: { id: 9, published_at: "2026-12-15" } });
    dbState.pool = w.pool;
    expect(await recordHalaqahResult(7, input, true)).toBe("published");
    expect(w.calls.some((c) => c.text.startsWith("INSERT INTO halaqah_exam_results"))).toBe(false);
  });

  it("ترشيح ليس من الحلقة ⇒ null، ومسحوب ⇒ closed، ونشر متزامن خسر السباق ⇒ published", async () => {
    dbState.pool = world({ nomination: null }).pool;
    expect(await recordHalaqahResult(7, input, true)).toBeNull();
    dbState.pool = world({ nomination: { id: 4, student_id: "s1", juz_from: 1, juz_to: 1, status: "withdrawn" } }).pool;
    expect(await recordHalaqahResult(7, input, true)).toBe("closed");
    dbState.pool = world({ saved: false }).pool;
    expect(await recordHalaqahResult(7, input, true)).toBe("published");
  });

  it("الاستعلام يقفل الترشيح بالحلقة، والتحديث لا يمسّ المنشور", async () => {
    const w = world({});
    dbState.pool = w.pool;
    await recordHalaqahResult(7, input, false);
    const lock = w.calls.find((c) => c.text.includes("FOR UPDATE") && c.text.includes("halaqah_exam_nominations"))!;
    expect(lock.text).toContain("halaqah_id = $2");
    const upsert = w.calls.find((c) => c.text.startsWith("INSERT INTO halaqah_exam_results"))!;
    expect(upsert.text).toContain("WHERE halaqah_exam_results.published_at IS NULL");
  });

  it("المايقريشن غائب ⇒ رسالة تحديث قاعدة البيانات", async () => {
    dbState.pool = { connect: vi.fn().mockRejectedValue(missing()) };
    await expect(recordHalaqahResult(7, input, true)).rejects.toThrow("يلزم تحديث قاعدة البيانات");
  });
});

describe("ما يراه الطالب وولي الأمر", () => {
  it("المنشورة فقط، ولا ملاحظات ولا معرّفات معلّمين", async () => {
    const { pool, calls } = fakePool(() => ({ rows: [resultRow] }));
    dbState.pool = pool;
    const list = await listPublishedHalaqahResultsForStudent(7, "s1");
    expect(calls[0].text).toContain("r.published_at IS NOT NULL");
    expect(calls[0].params).toEqual([7, "s1"]);
    expect(list[0]).not.toHaveProperty("notes");
    expect(list[0]).not.toHaveProperty("examinerId");
    expect(list[0]).not.toHaveProperty("nominatedBy");
    expect(list[0].sessionDate).toBe("2026-12-15");
    expect(list[0].examinerName).toBe("معلّم أ");
  });

  it("toPublicResult يحذف الحقول الخاصة", () => {
    const view = { ...resultRow } as never;
    void view;
    expect(Object.keys(toPublicResult({ id: 1, nominationId: 1, typeId: 1, typeName: "", halaqahId: 1, halaqahName: "", studentId: "", studentName: "", sessionDate: "", juzFrom: 1, juzTo: 1, maxScore: 1, passMark: 1, errors: { jali: 0, khafi: 0, taraddud: 0, nisyan: 0 }, score: 1, passed: true, examinerId: 1, examinerName: "", nominatedBy: 1, notes: "سرّي", publishedAt: null, createdAt: "" }))).not.toContain("notes");
  });
});
