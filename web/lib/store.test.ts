import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  loadFromServer: القائمة الفارغة لا تُعتمد (ولا يُرحَّل شيء من localStorage)
  إلا من GET ناجح وجسمه students مصفوفة. أي فشل ⇒ خطأ وبلا PUT.
*/

const { __test, resetStore } = await import("./store");

const LEGACY = JSON.stringify([{ id: "old", name: "قديم" }]);

function setup(responses: Response[]) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected fetch");
    return next;
  });
  vi.stubGlobal("fetch", fetchMock);
  const removeItem = vi.fn();
  vi.stubGlobal("window", { localStorage: { getItem: () => LEGACY, removeItem } });
  return { fetchMock, removeItem };
}

const putCalls = (m: { mock: { calls: unknown[][] } }) =>
  m.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "PUT");

beforeEach(() => {
  resetStore();
});

describe("loadFromServer", () => {
  it("GET فاشل (500 + {error}) ⇒ خطأ ولا ترحيل ولا PUT", async () => {
    const { fetchMock } = setup([Response.json({ error: "boom" }, { status: 500 })]);
    await __test.loadFromServer();
    expect(putCalls(fetchMock)).toHaveLength(0);
    expect(__test.getSnapshot().error).toBeTruthy();
    expect(__test.getSnapshot().loading).toBe(false);
  });

  it("GET ناجح بجسم غير سليم ⇒ خطأ ولا ترحيل", async () => {
    const { fetchMock } = setup([Response.json({ nope: 1 })]);
    await __test.loadFromServer();
    expect(putCalls(fetchMock)).toHaveLength(0);
    expect(__test.getSnapshot().error).toBeTruthy();
  });

  it("GET ناجح بمصفوفة فارغة + بيانات قديمة ⇒ يرحّل", async () => {
    const { fetchMock, removeItem } = setup([
      Response.json({ students: [] }),
      Response.json({ ok: true }),
      Response.json({ students: [{ id: "old", name: "قديم" }] }),
    ]);
    await __test.loadFromServer();
    expect(putCalls(fetchMock)).toHaveLength(1);
    expect(removeItem).toHaveBeenCalled();
    expect(__test.getSnapshot().students).toHaveLength(1);
    expect(__test.getSnapshot().error).toBeNull();
  });

  it("GET ناجح بقائمة غير فارغة ⇒ لا ترحيل", async () => {
    const { fetchMock } = setup([Response.json({ students: [{ id: "a", name: "أ" }] })]);
    await __test.loadFromServer();
    expect(putCalls(fetchMock)).toHaveLength(0);
    expect(__test.getSnapshot().students).toHaveLength(1);
  });
});
