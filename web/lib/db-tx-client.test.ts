import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 T095 — `upsertStudent` و`setStudentCredentials` يقبلان عميل ترانزاكشن اختيارياً:
  معه ⇒ لا BEGIN/COMMIT/ROLLBACK ولا release (المستدعي يملك المعاملة)؛ بدونه ⇒ السلوك القديم حرفياً.
*/

const connectMock = vi.fn();
vi.mock("@netlify/database", () => ({ getDatabase: () => ({ pool: { connect: connectMock }, sql: vi.fn() }) }));

const { upsertStudent, setStudentCredentials } = await import("./db");
const { UserError } = await import("./user-error");

const STU = { id: "s1", name: "طالب أ", group: "", ranges: [], mastery: {}, active: true, rating: 0 };

type Reply = { rows: Record<string, unknown>[]; rowCount?: number };
function client(reply: (text: string) => Reply | undefined = () => undefined) {
  const calls: string[] = [];
  const c = {
    query: vi.fn(async (text: string) => {
      const t = text.replace(/\s+/g, " ").trim();
      calls.push(t);
      if (t.startsWith("INSERT INTO users")) return { rows: [{ id: 90 }], rowCount: 1 };
      return reply(t) ?? { rows: [], rowCount: 0 };
    }),
    release: vi.fn(),
  };
  return { c, calls };
}

const txControl = (calls: string[]) => calls.filter((t) => /^(BEGIN|COMMIT|ROLLBACK)$/.test(t));

beforeEach(() => connectMock.mockReset());

describe("upsertStudent مع عميل خارجي", () => {
  it("لا يفتح اتصالاً ولا يدير المعاملة", async () => {
    const { c, calls } = client((t) => (t.startsWith("INSERT INTO students") ? { rows: [{ inserted: true }] } : undefined));
    expect(await upsertStudent(7, STU, 0, c)).toBe(true);
    expect(connectMock).not.toHaveBeenCalled();
    expect(txControl(calls)).toEqual([]);
    expect(c.release).not.toHaveBeenCalled();
  });

  it("الفشل يُرمى بلا ROLLBACK (المستدعي يتراجع)", async () => {
    const { c, calls } = client((t) => {
      if (t.includes("deleted_at IS NOT NULL")) return { rows: [{ x: 1 }], rowCount: 1 };
      return undefined;
    });
    await expect(upsertStudent(7, STU, 0, c)).rejects.toThrow("طالباً محذوفاً");
    expect(txControl(calls)).toEqual([]);
  });

  it("بلا عميل: يفتح اتصالاً ويُنهي COMMIT ثم release (سلوك قديم)", async () => {
    const own = client();
    connectMock.mockResolvedValue(own.c);
    await upsertStudent(7, STU);
    expect(txControl(own.calls)).toEqual(["BEGIN", "COMMIT"]);
    expect(own.c.release).toHaveBeenCalledTimes(1);
  });
});

describe("setStudentCredentials مع عميل خارجي", () => {
  const found = (t: string): Reply | undefined => {
    if (t.startsWith("SELECT 1 FROM students WHERE teacher_id")) return { rows: [{ x: 1 }], rowCount: 1 };
    if (t.startsWith("UPDATE students SET username")) return { rows: [{ name: "طالب أ", active: true }], rowCount: 1 };
    return undefined;
  };

  it("ينجح بلا BEGIN/COMMIT ولا release", async () => {
    const { c, calls } = client(found);
    await setStudentCredentials(7, "s1", "talib.a", "salt:hash", c);
    expect(connectMock).not.toHaveBeenCalled();
    expect(txControl(calls)).toEqual([]);
    expect(c.release).not.toHaveBeenCalled();
  });

  it("اسم مأخوذ ⇒ UserError بلا ROLLBACK داخلي", async () => {
    const { c, calls } = client((t) => {
      if (t.startsWith("SELECT 1 FROM students WHERE teacher_id")) return { rows: [{ x: 1 }], rowCount: 1 };
      if (t.includes("lower(username) = lower($1)")) return { rows: [{ x: 1 }], rowCount: 1 };
      return undefined;
    });
    await expect(setStudentCredentials(7, "s1", "talib.a", "h", c)).rejects.toThrow(UserError);
    expect(txControl(calls)).toEqual([]);
  });

  it("بلا عميل: السلوك القديم BEGIN ثم COMMIT ثم release", async () => {
    const own = client(found);
    connectMock.mockResolvedValue(own.c);
    await setStudentCredentials(7, "s1", "talib.a", "salt:hash");
    expect(txControl(own.calls)).toEqual(["BEGIN", "COMMIT"]);
    expect(own.c.release).toHaveBeenCalledTimes(1);
  });

  it("بلا عميل والاسم مأخوذ: ROLLBACK ثم رمي (سلوك قديم)", async () => {
    const own = client((t) => {
      if (t.startsWith("SELECT 1 FROM students WHERE teacher_id")) return { rows: [{ x: 1 }], rowCount: 1 };
      if (t.includes("lower(username) = lower($1)")) return { rows: [{ x: 1 }], rowCount: 1 };
      return undefined;
    });
    connectMock.mockResolvedValue(own.c);
    await expect(setStudentCredentials(7, "s1", "talib.a", "h")).rejects.toThrow("اسم المستخدم مستخدم من قبل");
    expect(own.calls.filter((t) => t === "ROLLBACK").length).toBeGreaterThanOrEqual(1);
    expect(own.c.release).toHaveBeenCalledTimes(1);
  });
});
