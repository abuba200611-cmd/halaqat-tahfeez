import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NewWardLog } from "./db";

/*
  حراسات SQL/سلوك في db.ts: انتقالات حالة الورد، ربط Google مرة واحدة،
  طالب موقوف لا يكتب ورداً، وتحذيرات سرّ الجلسة. نحاكي @netlify/database
  كما في db.test.ts: sql وpool.connect وهميان نفحص نصوص استعلاماتهما.
*/

const connectMock = vi.fn();
const sqlMock = vi.fn();
vi.mock("@netlify/database", () => ({
  getDatabase: vi.fn(() => ({ pool: { connect: connectMock }, sql: sqlMock })),
}));

const { setWardLogStatus, createWardLog, consumeStudentGoogleLinkToken, StudentInactiveError, isStudentActive } =
  await import("./db");

/** نص الاستعلام الموسوم (tagged template) مجمَّعاً */
const textOf = (call: unknown[]) => (call[0] as TemplateStringsArray).join("?");

describe("setWardLogStatus — انتقالات محروسة داخل SQL", () => {
  beforeEach(() => sqlMock.mockReset());

  it("seen: WHERE يشترط status = 'new'، وصفر صفوف ⇒ null", async () => {
    sqlMock.mockResolvedValue([]);
    expect(await setWardLogStatus(1, 5, "seen")).toBeNull();
    const text = textOf(sqlMock.mock.calls[0]);
    expect(text).toContain("status = 'new'");
    expect(text).not.toContain("status <>");
  });

  it("seen على ورد new: يرجع الطالب", async () => {
    sqlMock.mockResolvedValue([{ student_id: "s1" }]);
    expect(await setWardLogStatus(1, 5, "seen")).toEqual({ studentId: "s1" });
  });

  it("approved: WHERE يشترط status <> 'approved'، والاعتماد الثاني (صفر صفوف) ⇒ null", async () => {
    sqlMock.mockResolvedValue([]);
    expect(await setWardLogStatus(1, 5, "approved", 2)).toBeNull();
    expect(textOf(sqlMock.mock.calls[0])).toContain("status <> 'approved'");
  });

  it("approved أول مرة: يرجع الطالب وحمولة log", async () => {
    sqlMock.mockResolvedValue([{ student_id: "s1", date: "2026-12-01" }]);
    const res = await setWardLogStatus(1, 5, "approved", 2);
    expect(res?.studentId).toBe("s1");
    expect(res?.log?.date).toBe("2026-12-01");
  });

  it("needs_revision: يبقى كما هو (status <> 'approved' + ملاحظة إلزامية)", async () => {
    sqlMock.mockResolvedValue([{ student_id: "s1" }]);
    await expect(setWardLogStatus(1, 5, "needs_revision", 2, "  ")).rejects.toThrow("ملاحظة المراجعة مطلوبة");
    expect(await setWardLogStatus(1, 5, "needs_revision", 2, "أعد")).toEqual({ studentId: "s1" });
    expect(textOf(sqlMock.mock.calls[0])).toContain("status <> 'approved'");
  });
});

function fakeClient(handler: (text: string, params?: unknown[]) => { rows: unknown[]; rowCount: number }) {
  const calls: { text: string; params?: unknown[] }[] = [];
  return {
    calls,
    release: vi.fn(),
    query: vi.fn(async (text: string, params?: unknown[]) => {
      calls.push({ text, params });
      return handler(text.trim(), params);
    }),
  };
}

describe("consumeStudentGoogleLinkToken — طالب مرتبط بجوجل مسبقاً", () => {
  beforeEach(() => connectMock.mockReset());

  it("وجود صف google للطالب ⇒ student_already_linked مع ROLLBACK وبلا INSERT", async () => {
    const client = fakeClient((text) => {
      if (text.startsWith("UPDATE student_google_link_tokens")) return { rowCount: 1, rows: [{ halaqah_id: 3, student_id: "s1" }] };
      if (text.startsWith("SELECT 1 FROM student_accounts")) return { rowCount: 1, rows: [{ "?column?": 1 }] };
      return { rowCount: 0, rows: [] };
    });
    connectMock.mockResolvedValue(client);

    const res = await consumeStudentGoogleLinkToken("raw", "sub-2", "a@b.c");

    expect(res).toEqual({ ok: false, reason: "student_already_linked" });
    expect(client.calls.some((c) => c.text.includes("INSERT INTO student_accounts"))).toBe(false);
    expect(client.calls.at(-1)?.text).toBe("ROLLBACK");
    expect(client.release).toHaveBeenCalled();
  });

  it("بلا ربط سابق: يُدرج ويُكمل COMMIT كالسابق", async () => {
    const client = fakeClient((text) => {
      if (text.startsWith("UPDATE student_google_link_tokens")) return { rowCount: 1, rows: [{ halaqah_id: 3, student_id: "s1" }] };
      return { rowCount: 0, rows: [] };
    });
    connectMock.mockResolvedValue(client);

    const res = await consumeStudentGoogleLinkToken("raw", "sub-1", "a@b.c");

    expect(res).toEqual({ ok: true, halaqahId: 3, studentId: "s1" });
    expect(client.calls.at(-1)?.text).toBe("COMMIT");
  });
});

describe("consumeStudentGoogleLinkToken — حساب واحد لكل طالب (007 T046 / FR-030)", () => {
  beforeEach(() => connectMock.mockReset());

  /** يحاكي الفحص الموحَّد: يُرجع صفاً فقط حين يحوي نص الفحص الشرط المعنيّ وتتحقق الحالة المطلوبة */
  function clientWith(state: { account?: boolean; link?: boolean; username?: boolean }) {
    return fakeClient((text) => {
      if (text.startsWith("UPDATE student_google_link_tokens")) return { rowCount: 1, rows: [{ halaqah_id: 3, student_id: "s1" }] };
      if (text.startsWith("SELECT 1 FROM student_accounts")) {
        const hit =
          (state.account && text.includes("FROM student_accounts")) ||
          (state.link && text.includes("FROM student_links")) ||
          (state.username && text.includes("username IS NOT NULL"));
        return hit ? { rowCount: 1, rows: [{ "?column?": 1 }] } : { rowCount: 0, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    });
  }

  it.each([
    ["students.username غير فارغ", { username: true }],
    ["صف student_accounts (أي provider)", { account: true }],
    ["صف student_links", { link: true }],
  ])("%s ⇒ student_already_linked مع ROLLBACK (يُعاد الاستهلاك) وبلا INSERT", async (_label, state) => {
    const client = clientWith(state);
    connectMock.mockResolvedValue(client);

    const res = await consumeStudentGoogleLinkToken("raw", "sub-2", "a@b.c");

    expect(res).toEqual({ ok: false, reason: "student_already_linked" });
    expect(client.calls.some((c) => c.text.includes("INSERT INTO student_accounts"))).toBe(false);
    expect(client.calls.at(-1)?.text).toBe("ROLLBACK");
    expect(client.calls.some((c) => c.text === "COMMIT")).toBe(false);
  });

  it("الفحص بجملة منفصلة داخل الترانزاكشن نفسها بعد UPDATE … RETURNING، ويغطي الثلاثة بلا شرط provider", async () => {
    const client = clientWith({});
    connectMock.mockResolvedValue(client);
    await consumeStudentGoogleLinkToken("raw", "sub-1", "a@b.c");

    const texts = client.calls.map((c) => c.text.replace(/\s+/g, " "));
    const updateIdx = texts.findIndex((t) => t.startsWith("UPDATE student_google_link_tokens"));
    const checkIdx = texts.findIndex((t) => t.startsWith("SELECT 1 FROM student_accounts"));
    expect(texts[0]).toBe("BEGIN");
    expect(updateIdx).toBeGreaterThan(0);
    expect(checkIdx).toBeGreaterThan(updateIdx);
    expect(texts[updateIdx]).toContain("RETURNING");
    expect(texts[checkIdx]).not.toContain("UPDATE");
    expect(texts[checkIdx]).toContain("FROM student_links");
    expect(texts[checkIdx]).toContain("username IS NOT NULL");
    expect(texts[checkIdx]).not.toContain("provider =");
  });

  it("طالب بلا أي دخول ⇒ لا يُرفض: INSERT ثم COMMIT", async () => {
    const client = clientWith({});
    connectMock.mockResolvedValue(client);
    const res = await consumeStudentGoogleLinkToken("raw", "sub-1", "a@b.c");
    expect(res).toEqual({ ok: true, halaqahId: 3, studentId: "s1" });
    expect(client.calls.some((c) => c.text.includes("INSERT INTO student_accounts"))).toBe(true);
    expect(client.calls.at(-1)?.text).toBe("COMMIT");
  });
});

describe("createWardLog — طالب موقوف", () => {
  const log: NewWardLog = {
    date: "2026-12-01", hifzFrom: null, hifzTo: null, reviewFrom: 1, reviewTo: 2,
    note: "", buddyStudentId: null,
  } as NewWardLog;

  beforeEach(() => {
    sqlMock.mockReset();
    sqlMock.mockResolvedValue([]); // لا محاولة إعادة مفتوحة
    connectMock.mockReset();
  });

  it("الإدراج مشروط بـactive وdeleted_at، وصفر صفوف ⇒ StudentInactiveError وROLLBACK", async () => {
    const client = fakeClient(() => ({ rowCount: 0, rows: [] }));
    connectMock.mockResolvedValue(client);

    await expect(createWardLog(2, "s1", log)).rejects.toBeInstanceOf(StudentInactiveError);

    const insert = client.calls.find((c) => c.text.startsWith("INSERT INTO ward_logs"));
    expect(insert?.text).toContain("s.active");
    expect(insert?.text).toContain("s.deleted_at IS NULL");
    expect(client.calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("isStudentActive: يعكس وجود صف نشط", async () => {
    sqlMock.mockResolvedValueOnce([{ x: 1 }]).mockResolvedValueOnce([]);
    expect(await isStudentActive(2, "s1")).toBe(true);
    expect(await isStudentActive(2, "s1")).toBe(false);
    expect(textOf(sqlMock.mock.calls[0])).toContain("active");
  });
});

describe("sessionSecret — تحذيرات بلا تغيير سلوك", () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = { secret: env.SESSION_SECRET, node: env.NODE_ENV };
  let errorSpy: { mock: { calls: unknown[][] }; mockRestore: () => void };

  async function fresh() {
    vi.resetModules();
    return (await import("./db")).sessionSecret;
  }

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    sqlMock.mockReset();
  });
  afterEach(() => {
    errorSpy.mockRestore();
    env.SESSION_SECRET = saved.secret;
    env.NODE_ENV = saved.node;
  });

  it("إنتاج بلا SESSION_SECRET: يُسجَّل تحذير مرة واحدة فقط، ويبقى السرّ من القاعدة", async () => {
    delete env.SESSION_SECRET;
    env.NODE_ENV = "production";
    sqlMock.mockResolvedValue([{ value: "db-secret" }]);
    const sessionSecret = await fresh();

    expect(await sessionSecret()).toBe("db-secret");
    expect(await sessionSecret()).toBe("db-secret");

    const warns = errorSpy.mock.calls.filter((c) => String(c[0]).includes("SESSION_SECRET missing"));
    expect(warns).toHaveLength(1);
    expect(String(warns[0][0])).toBe("SESSION_SECRET missing — sessions signed with DB-stored secret");
  });

  it("غير الإنتاج بلا سرّ: لا تحذير", async () => {
    delete env.SESSION_SECRET;
    env.NODE_ENV = "test";
    sqlMock.mockResolvedValue([{ value: "db-secret" }]);
    const sessionSecret = await fresh();
    await sessionSecret();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("سرّ أقصر من ٣٢ حرفاً: تحذير ويُرجَع كما هو", async () => {
    env.SESSION_SECRET = "short-secret";
    env.NODE_ENV = "test";
    const sessionSecret = await fresh();
    expect(await sessionSecret()).toBe("short-secret");
    expect(errorSpy.mock.calls.some((c) => String(c[0]).includes("shorter than 32"))).toBe(true);
  });

  it("سرّ بطول ٣٢+: لا تحذير", async () => {
    env.SESSION_SECRET = "x".repeat(32);
    const sessionSecret = await fresh();
    expect(await sessionSecret()).toBe("x".repeat(32));
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
