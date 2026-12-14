import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 T034 — إشعارات المعلّم بعد الربط أو الالتباس. after() و sendPushToHalaqah محاكاة؛ الأسماء وهمية.
*/

const m = vi.hoisted(() => ({ after: vi.fn(), sendPushToHalaqah: vi.fn() }));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("@/lib/push", () => ({ sendPushToHalaqah: m.sendPushToHalaqah }));

import { notifyInviteAmbiguous, notifyInviteLinked } from "./invite-match-notify";

/** ينفّذ ما جُدوِل عبر after() */
async function flush(): Promise<void> {
  for (const call of m.after.mock.calls) await (call[0] as () => Promise<void>)();
}

beforeEach(() => {
  vi.clearAllMocks();
  m.sendPushToHalaqah.mockResolvedValue(undefined);
});

describe("notifyInviteLinked", () => {
  it("يجدوِل بـafter() ولا يرسل قبل تنفيذه", () => {
    notifyInviteLinked(7, "سجل اختباري");
    expect(m.after).toHaveBeenCalledTimes(1);
    expect(m.sendPushToHalaqah).not.toHaveBeenCalled();
  });

  it("يرسل لحلقة الجلسة بنص يحوي اسم السجل", async () => {
    notifyInviteLinked(7, "سجل اختباري");
    await flush();
    expect(m.sendPushToHalaqah).toHaveBeenCalledTimes(1);
    const [halaqahId, payload] = m.sendPushToHalaqah.mock.calls[0] as [number, { title: string; body: string; url: string }];
    expect(halaqahId).toBe(7);
    expect(`${payload.title} ${payload.body}`).toContain("سجل اختباري");
    expect(payload.url).toBe("/students");
  });

  it("فشل الإرسال لا يرمي", async () => {
    m.sendPushToHalaqah.mockRejectedValue(new Error("boom"));
    notifyInviteLinked(7, "سجل اختباري");
    await expect(flush()).resolves.toBeUndefined();
  });
});

describe("notifyInviteAmbiguous", () => {
  it("يرسل بلا أي اسم (لا مرشّح ولا اسماً كتبه الطالب)", async () => {
    notifyInviteAmbiguous(7);
    await flush();
    expect(m.sendPushToHalaqah).toHaveBeenCalledTimes(1);
    const [halaqahId, payload] = m.sendPushToHalaqah.mock.calls[0] as [number, { title: string; body: string }];
    expect(halaqahId).toBe(7);
    expect(notifyInviteAmbiguous.length).toBe(1);
    expect(payload.title.length).toBeGreaterThan(0);
    expect(payload.body.length).toBeGreaterThan(0);
  });

  it("فشل الإرسال لا يرمي", async () => {
    m.sendPushToHalaqah.mockRejectedValue(new Error("boom"));
    notifyInviteAmbiguous(7);
    await expect(flush()).resolves.toBeUndefined();
  });
});
