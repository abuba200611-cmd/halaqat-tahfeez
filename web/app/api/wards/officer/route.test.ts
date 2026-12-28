import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ teacher: vi.fn(), perm: vi.fn(), imp: vi.fn(), mark: vi.fn() }));
vi.mock("@/lib/auth", () => ({ currentTeacher: m.teacher, unauthorized: () => Response.json({}, { status: 401 }) }));
vi.mock("@/lib/team/authz", () => ({ requirePermission: m.perm }));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: m.imp }));
vi.mock("@/lib/db", () => ({ countNewWards: async () => 1 }));
vi.mock("@/lib/ward-officer-db", () => ({ markOfficerWardChecked: m.mark, countUncheckedOfficerWards: async () => 2 }));

const { PATCH } = await import("./route");
const patch = (body: unknown) => PATCH(new Request("http://localhost/api/wards/officer", { method: "PATCH", body: JSON.stringify(body) }));

describe("PATCH /api/wards/officer — «راجعته»", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.teacher.mockResolvedValue({ id: 5, halaqahId: 7 });
    m.perm.mockResolvedValue(null);
    m.imp.mockResolvedValue(null);
    m.mark.mockResolvedValue(true);
  });

  it("يعلّم ورد حلقة الجلسة ويرجع العدّاد", async () => {
    expect(await (await patch({ id: 9, halaqahId: 99 })).json()).toEqual({ ok: true, newCount: 3 });
    expect(m.mark).toHaveBeenCalledWith(7, 9, 5);
  });

  it("بلا جلسة 401، بلا «اعتماد الأوراد» 403، معرّف غلط 400، حلقة أخرى 404", async () => {
    m.teacher.mockResolvedValueOnce(null);
    expect((await patch({ id: 9 })).status).toBe(401);
    m.perm.mockResolvedValueOnce(Response.json({}, { status: 403 }));
    expect((await patch({ id: 9 })).status).toBe(403);
    expect(m.perm).toHaveBeenCalledWith(expect.anything(), "wards.review");
    expect((await patch({ id: "x" })).status).toBe(400);
    expect(m.mark).not.toHaveBeenCalled();
    m.mark.mockResolvedValueOnce(false);
    expect((await patch({ id: 9 })).status).toBe(404);
  });
});
