import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Teacher } from "@/lib/db";

vi.mock("server-only", () => ({}));
const dbState = vi.hoisted(() => ({ sql: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ sql: dbState.sql }) }));
const access = vi.hoisted(() => ({ loadHalaqahScope: vi.fn(), resolveHalaqahFeature: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => access);

import { OPEN_REGISTRATION_NOTICE, activeNotices, dismissNotice, isNoticeKey, listTeacherNotices } from "./notices";

const supervisor = { id: 3, halaqahId: 7, role: "supervisor" } as unknown as Teacher;
const assistant = { id: 4, halaqahId: 7, role: "assistant" } as unknown as Teacher;
const missing = () => Object.assign(new Error("missing"), { code: "42P01" });

beforeEach(() => {
  vi.clearAllMocks();
  dbState.sql.mockReset();
  access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
  access.resolveHalaqahFeature.mockResolvedValue(true);
  dbState.sql.mockResolvedValue([]);
});

describe("activeNotices (نقية)", () => {
  const base = { isSupervisor: true, standalone: true, registrationOpen: true, dismissed: new Set<string>() };
  it("مشرف حلقة مستقلة والتسجيل مفتوح ولم يغلقه ⇒ الإشعار", () => {
    expect(activeNotices(base)).toEqual([OPEN_REGISTRATION_NOTICE]);
  });
  it("لا يظهر: معلّم، جامع، تسجيل مغلق، أو أُغلق من قبل", () => {
    expect(activeNotices({ ...base, isSupervisor: false })).toEqual([]);
    expect(activeNotices({ ...base, standalone: false })).toEqual([]);
    expect(activeNotices({ ...base, registrationOpen: false })).toEqual([]);
    expect(activeNotices({ ...base, dismissed: new Set([OPEN_REGISTRATION_NOTICE]) })).toEqual([]);
  });
});

describe("listTeacherNotices", () => {
  it("المشرف الجديد يراه عند أول دخول، ولا يتكرر بعد إغلاقه", async () => {
    expect(await listTeacherNotices(supervisor)).toEqual([OPEN_REGISTRATION_NOTICE]);
    dbState.sql.mockResolvedValue([{ notice_key: OPEN_REGISTRATION_NOTICE }]);
    expect(await listTeacherNotices(supervisor)).toEqual([]);
  });

  it("المعلّم العادي لا يرى شيئاً ولا استعلام", async () => {
    expect(await listTeacherNotices(assistant)).toEqual([]);
    expect(dbState.sql).not.toHaveBeenCalled();
  });

  it("حلقة بجامع أو غير موجودة ⇒ لا شيء", async () => {
    access.loadHalaqahScope.mockResolvedValue({ mosqueId: 2, standaloneOrigin: true });
    expect(await listTeacherNotices(supervisor)).toEqual([]);
    access.loadHalaqahScope.mockResolvedValue(null);
    expect(await listTeacherNotices(supervisor)).toEqual([]);
  });

  it("التسجيل مغلق ⇒ لا إشعار؛ وقبل المايقريشن ⇒ لا شيء", async () => {
    access.resolveHalaqahFeature.mockResolvedValue(false);
    expect(await listTeacherNotices(supervisor)).toEqual([]);
    access.resolveHalaqahFeature.mockResolvedValue(true);
    dbState.sql.mockRejectedValue(missing());
    expect(await listTeacherNotices(supervisor)).toEqual([]);
  });
});

describe("dismissNotice", () => {
  it("إدراج idempotent لهذا المعلّم", async () => {
    await dismissNotice(3, OPEN_REGISTRATION_NOTICE);
    const text = (dbState.sql.mock.calls[0][0] as string[]).join("?").replace(/\s+/g, " ");
    expect(text).toContain("ON CONFLICT (teacher_id, notice_key) DO NOTHING");
    expect(dbState.sql.mock.calls[0].slice(1)).toEqual([3, OPEN_REGISTRATION_NOTICE]);
  });
  it("المفاتيح المجهولة مرفوضة", () => {
    expect(isNoticeKey(OPEN_REGISTRATION_NOTICE)).toBe(true);
    expect(isNoticeKey("x")).toBe(false);
    expect(isNoticeKey(undefined)).toBe(false);
  });
});
