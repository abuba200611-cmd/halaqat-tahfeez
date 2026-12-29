import { describe, expect, it, vi } from "vitest";
import { assertFreeSeat, HALAQAH_FULL_MESSAGE, HalaqahFullError, halaqahFullResponse } from "./halaqah-capacity";

function client(capacity: number | null | undefined, count = 0) {
  return {
    query: vi.fn(async (text: string) =>
      text.includes("count(*)") ? { rows: [{ n: count }] } : { rows: capacity === undefined ? [] : [{ capacity }] },
    ),
  };
}

describe("assertFreeSeat — الحد الأعلى لطلاب الحلقة", () => {
  it("بلا حد: يمرّ بلا عدّ", async () => {
    const c = client(null, 900);
    await expect(assertFreeSeat(c, 7)).resolves.toBeUndefined();
    expect(c.query).toHaveBeenCalledTimes(1);
  });

  it("مقعد أخير يمرّ، والاكتمال أو تجاوزه يُرفض", async () => {
    await expect(assertFreeSeat(client(10, 9), 7)).resolves.toBeUndefined();
    await expect(assertFreeSeat(client(10, 10), 7)).rejects.toBeInstanceOf(HalaqahFullError);
    await expect(assertFreeSeat(client(10, 14), 7)).rejects.toThrow(HALAQAH_FULL_MESSAGE);
  });

  it("يقفل صف الحلقة أولاً ثم يعدّ بجملة مستقلة، والموقوف والمحذوف لا يُحسبان", async () => {
    const c = client(10, 1);
    await assertFreeSeat(c, 7);
    const [lock, count] = c.query.mock.calls.map((call) => call[0]);
    expect(lock).toContain("FOR UPDATE");
    expect(count).toContain("deleted_at IS NULL AND active");
  });

  it("الرد: 409 برسالة التواصل مع المشرف", async () => {
    const res = halaqahFullResponse();
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: HALAQAH_FULL_MESSAGE, code: "HALAQAH_FULL" });
  });
});
