import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 T037 — GET /api/students/accounts: من لهم دخول ومصدره فقط (لا أسماء ولا جوالات). القيم وهمية.
*/

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  listLoginAccountIds: vi.fn(),
  readLoginSources: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/invite-match-db", () => ({ listLoginAccountIds: mocks.listLoginAccountIds }));
vi.mock("@/lib/login-source-db", () => ({ readLoginSources: mocks.readLoginSources }));

const { GET } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 7, role: "supervisor" });
  mocks.listLoginAccountIds.mockResolvedValue(["a", "b", "c", "d"]);
  mocks.readLoginSources.mockResolvedValue(
    new Map([
      ["a", "self"],
      ["b", "teacher"],
      ["c", "linked"],
    ]),
  );
});

describe("GET /api/students/accounts", () => {
  it("بلا جلسة: 401 ولا قراءة", async () => {
    mocks.currentTeacher.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(mocks.listLoginAccountIds).not.toHaveBeenCalled();
    expect(mocks.readLoginSources).not.toHaveBeenCalled();
  });

  it("النطاق بحلقة الجلسة فقط", async () => {
    await GET();
    expect(mocks.listLoginAccountIds).toHaveBeenCalledWith(7);
    expect(mocks.readLoginSources).toHaveBeenCalledWith(7);
  });

  it("يدمج «لهم دخول» مع خريطة المصدر؛ بلا مصدر ⇒ null", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      accounts: [
        { studentId: "a", source: "self" },
        { studentId: "b", source: "teacher" },
        { studentId: "c", source: "linked" },
        { studentId: "d", source: null },
      ],
    });
  });

  it("لا حقول غير studentId وsource، والترويسة no-store", async () => {
    const res = await GET();
    const body = (await res.json()) as { accounts: Record<string, unknown>[] };
    for (const account of body.accounts) expect(Object.keys(account).sort()).toEqual(["source", "studentId"]);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("غياب جدول المصدر (خريطة فارغة) ⇒ كل source = null ولا خطأ", async () => {
    mocks.readLoginSources.mockResolvedValue(new Map());
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { accounts: { source: unknown }[] };
    expect(body.accounts.every((a) => a.source === null)).toBe(true);
  });

  it("رمي قراءة المصدر ⇒ source = null للجميع وحالة 200", async () => {
    mocks.readLoginSources.mockRejectedValue(new Error("relation does not exist"));
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { accounts: { source: unknown }[] };
    expect(body.accounts).toHaveLength(4);
    expect(body.accounts.every((a) => a.source === null)).toBe(true);
  });

  it("لا أحد له دخول ⇒ قائمة فارغة", async () => {
    mocks.listLoginAccountIds.mockResolvedValue([]);
    expect(await (await GET()).json()).toEqual({ accounts: [] });
  });
});
