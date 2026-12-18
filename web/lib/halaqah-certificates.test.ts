import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool } from "@/lib/team/tx-test-utils";

vi.mock("server-only", () => ({}));
const dbState = vi.hoisted(() => ({ pool: null as unknown }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: dbState.pool }) }));

import {
  findHalaqahCertificateForVerification,
  getHalaqahCertificate,
  issueCertificateForResult,
  issuerLineFor,
  listHalaqahCertificates,
  newHalaqahCertificateCode,
} from "./halaqah-certificates";

const missing = () => Object.assign(new Error("missing"), { code: "42P01" });

const resultRow = {
  id: 5,
  student_id: "s1",
  passed: true,
  published_at: "2026-12-15T10:00:00Z",
  juz_from: 30,
  juz_to: 30,
  score: 92,
  max_score: 100,
  exam_date: "2026-12-15",
  type_name: "اختبار جزء",
  halaqah_name: "حلقة أ",
  student_name: "طالب أ",
};
const certRow = {
  id: 1,
  code: "ATHAR-x",
  halaqah_id: 7,
  student_id: "s1",
  holder_name: "طالب أ",
  issuer_line: "حلقة أ — معلّم أ",
  title: "حفظ الجزء 30",
  result_id: 5,
  payload: {},
  issued_at: "2026-12-15",
  revoked_at: null,
};

beforeEach(() => vi.clearAllMocks());

describe("سطر الجهة", () => {
  it("«اسم الحلقة — أسماء المشرفين» بالترتيب المعطى بلا تكرار", () => {
    expect(issuerLineFor("حلقة أ", ["معلّم أ", "معلّم ب", "معلّم أ"])).toBe("حلقة أ — معلّم أ، معلّم ب");
  });
  it("بلا مشرفين مسمّين: اسم الحلقة وحده", () => {
    expect(issuerLineFor("حلقة أ", ["", null])).toBe("حلقة أ");
  });
});

describe("رمز الشهادة", () => {
  it("بادئة ثابتة ورمز عشوائي غير مكرر ومطابق لنمط التحقق العام", () => {
    const a = newHalaqahCertificateCode();
    expect(a).toMatch(/^[A-Za-z0-9_-]{4,40}$/);
    expect(a.startsWith("ATHAR-")).toBe(true);
    expect(a).not.toBe(newHalaqahCertificateCode());
  });
});

describe("issueCertificateForResult", () => {
  it("ناجح منشور: يصدر باسم الطالب وسطر الجهة بأسماء المشرفين لحظة الإصدار", async () => {
    const { pool, client, calls } = fakePool((text) => {
      if (text.includes("FROM halaqah_exam_results r")) return { rows: [resultRow] };
      if (text.startsWith("SELECT") && text.includes("FROM halaqah_certificates")) return { rows: [] };
      if (text.includes("FROM teachers")) return { rows: [{ teacher_name: "معلّم أ" }, { teacher_name: "معلّم ب" }] };
      if (text.startsWith("INSERT INTO halaqah_certificates")) return { rows: [certRow] };
      return undefined;
    });
    dbState.pool = pool;
    const cert = await issueCertificateForResult(client as never, 7, 5);
    expect(cert?.code).toBe("ATHAR-x");
    const insert = calls.find((c) => c.text.startsWith("INSERT INTO halaqah_certificates"))!;
    expect(insert.params[2]).toBe("s1");
    expect(insert.params[3]).toBe("طالب أ"); // الاسم الرئيسي هو الطالب
    expect(insert.params[4]).toBe("حلقة أ — معلّم أ، معلّم ب");
    expect(insert.params[5]).toBe("حفظ الجزء 30");
    expect(calls.find((c) => c.text.includes("FROM teachers"))!.text).toContain("ORDER BY id");
  });

  it("راسب أو غير منشور أو ليس من الحلقة ⇒ null بلا إدراج", async () => {
    for (const rows of [[{ ...resultRow, passed: false }], [{ ...resultRow, published_at: null }], []]) {
      const { pool, client, calls } = fakePool((text) => (text.includes("FROM halaqah_exam_results r") ? { rows } : undefined));
      dbState.pool = pool;
      expect(await issueCertificateForResult(client as never, 7, 5)).toBeNull();
      expect(calls.some((c) => c.text.startsWith("INSERT"))).toBe(false);
    }
  });

  it("شهادة قائمة للنتيجة ⇒ تُعاد بلا إصدار ثانٍ (إعادة النشر لا تكرر)", async () => {
    const { pool, client, calls } = fakePool((text) => {
      if (text.includes("FROM halaqah_exam_results r")) return { rows: [resultRow] };
      if (text.includes("FROM halaqah_certificates")) return { rows: [certRow] };
      return undefined;
    });
    dbState.pool = pool;
    expect((await issueCertificateForResult(client as never, 7, 5))?.id).toBe(1);
    expect(calls.some((c) => c.text.startsWith("INSERT"))).toBe(false);
  });

  it("الاستعلام مقيَّد بالحلقة (نتيجة حلقة أخرى لا تصدر شهادة)", async () => {
    const { pool, client, calls } = fakePool(() => ({ rows: [] }));
    dbState.pool = pool;
    await issueCertificateForResult(client as never, 7, 5);
    expect(calls[0].text).toContain("r.halaqah_id = $2");
    expect(calls[0].params).toEqual([5, 7]);
  });
});

describe("القراءة والتحقق", () => {
  it("التحقق بالرمز: صالحة، ومسحوبة تُعاد valid=false، ومجهولة null، ولا درجات في الرد", async () => {
    const row = { halaqah_id: 7, holder_name: "طالب أ", issuer_line: "حلقة أ — معلّم أ", title: "حفظ الجزء 30", issued_at: "2026-12-15", revoked_at: null };
    dbState.pool = fakePool(() => ({ rows: [row] })).pool;
    const ok = await findHalaqahCertificateForVerification("ATHAR-x");
    expect(ok).toEqual({ valid: true, halaqahId: 7, issuerLine: "حلقة أ — معلّم أ", holderName: "طالب أ", title: "حفظ الجزء 30", issuedAt: "2026-12-15" });
    dbState.pool = fakePool(() => ({ rows: [{ ...row, revoked_at: "2026-12-16" }] })).pool;
    expect((await findHalaqahCertificateForVerification("ATHAR-x"))?.valid).toBe(false);
    dbState.pool = fakePool(() => ({ rows: [] })).pool;
    expect(await findHalaqahCertificateForVerification("nope")).toBeNull();
  });

  it("قبل المايقريشن: التحقق null والقائمة فارغة", async () => {
    const failing = { query: vi.fn().mockRejectedValue(missing()) };
    dbState.pool = failing;
    expect(await findHalaqahCertificateForVerification("x")).toBeNull();
    expect(await listHalaqahCertificates(7)).toEqual([]);
  });

  it("القائمة مقيَّدة بالحلقة", async () => {
    const { pool, calls } = fakePool(() => ({ rows: [certRow] }));
    dbState.pool = pool;
    const list = await listHalaqahCertificates(7);
    expect(list).toHaveLength(1);
    expect(calls[0].params[0]).toBe(7);
  });

  it("شهادة واحدة: مقيَّدة بالحلقة والمعرّف، والمجهولة null", async () => {
    const { pool, calls } = fakePool(() => ({ rows: [certRow] }));
    dbState.pool = pool;
    const cert = await getHalaqahCertificate(7, 1);
    expect(cert?.id).toBe(1);
    expect(calls[0].params).toEqual([7, 1]);
    dbState.pool = fakePool(() => ({ rows: [] })).pool;
    expect(await getHalaqahCertificate(7, 99)).toBeNull();
  });

  it("شهادة واحدة: مخطط ناقص يُرمى للمستدعي", async () => {
    const failing = { query: vi.fn().mockRejectedValue(missing()) };
    dbState.pool = failing;
    await expect(getHalaqahCertificate(7, 1)).rejects.toMatchObject({ code: "42P01" });
  });
});
