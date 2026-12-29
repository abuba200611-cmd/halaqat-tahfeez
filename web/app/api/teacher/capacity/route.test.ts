import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ currentTeacher: vi.fn(), unauthorized: () => new Response(null, { status: 401 }) }));
vi.mock("@/lib/auth", () => auth);
const denied = vi.hoisted(() => ({ requireSupervisorAction: vi.fn() }));
vi.mock("@/lib/team/authz", () => denied);
const store = vi.hoisted(() => ({ getHalaqahCapacity: vi.fn(), setStandaloneCapacity: vi.fn() }));
vi.mock("@/lib/halaqah-capacity-db", () => store);
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => true, rateLimited: () => new Response(null, { status: 429 }) }));

const { GET, PATCH } = await import("./route");
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/teacher/capacity", { method: "PATCH", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  auth.currentTeacher.mockResolvedValue({ id: 5, halaqahId: 7, role: "supervisor" });
  denied.requireSupervisorAction.mockResolvedValue(null);
  store.setStandaloneCapacity.mockResolvedValue(true);
});

describe("/api/teacher/capacity", () => {
  it("بلا جلسة ⇒ 401 للطريقتين", async () => {
    auth.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await patch({ capacity: 5 })).status).toBe(401);
  });

  it("GET يعيد الحد والعدد لحلقة الجلسة", async () => {
    store.getHalaqahCapacity.mockResolvedValue({ capacity: 20, count: 12, hasMosque: false });
    expect(await (await GET()).json()).toEqual({ capacity: 20, count: 12, hasMosque: false, role: "supervisor" });
    expect(store.getHalaqahCapacity).toHaveBeenCalledWith(7);
  });

  it("المشرف يحدد الحد ويزيله، ورقم الحلقة من الجلسة لا من الجسم", async () => {
    expect((await patch({ capacity: 25, halaqahId: 99 })).status).toBe(200);
    expect(store.setStandaloneCapacity).toHaveBeenCalledWith(7, 25);
    expect((await patch({ capacity: null })).status).toBe(200);
    expect(store.setStandaloneCapacity).toHaveBeenLastCalledWith(7, null);
  });

  it("غير المشرف يُرفض بلا كتابة", async () => {
    denied.requireSupervisorAction.mockResolvedValue(new Response(null, { status: 403 }));
    expect((await patch({ capacity: 5 })).status).toBe(403);
    expect(store.setStandaloneCapacity).not.toHaveBeenCalled();
  });

  it("قيم غير صحيحة ⇒ 400 بلا كتابة", async () => {
    for (const capacity of [0, -1, 501, 2.5, "10", undefined, true]) expect((await patch({ capacity })).status).toBe(400);
    expect(store.setStandaloneCapacity).not.toHaveBeenCalled();
  });

  it("حلقة بجامع ⇒ 403", async () => {
    store.setStandaloneCapacity.mockResolvedValue(false);
    expect((await patch({ capacity: 5 })).status).toBe(403);
  });
});
