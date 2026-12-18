import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.fn();
vi.mock("@/lib/db", () => ({ db: () => ({ sql: sqlMock }) }));

import { listTeamEvents, logTeamEvent, TEAM_EVENT_KINDS } from "./events-db";

const missing = () => Object.assign(new Error("missing"), { code: "42P01" });

beforeEach(() => sqlMock.mockReset());

describe("logTeamEvent", () => {
  it("يكتب الحدث ويُسقط المفاتيح الحسّاسة من detail", async () => {
    sqlMock.mockResolvedValue([]);
    await logTeamEvent({
      halaqahId: 7,
      actorTeacherId: 1,
      kind: "permission.grant",
      subjectKind: "teacher",
      subjectId: 5,
      detail: { permissionKey: "wards.review", password: "x", token: "t" },
    });
    const call = sqlMock.mock.calls[0];
    expect((call[0] as string[]).join("?")).toContain("INSERT INTO halaqah_team_events");
    expect(call.slice(1)).toEqual([7, 1, "permission.grant", "teacher", "5", JSON.stringify({ permissionKey: "wards.review" })]);
  });

  it("لا يرمي أبداً (غياب الجدول أو أي عطل)", async () => {
    sqlMock.mockRejectedValueOnce(missing());
    await expect(logTeamEvent({ halaqahId: 1, actorTeacherId: null, kind: "feature.enable" })).resolves.toBeUndefined();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    sqlMock.mockRejectedValueOnce(new Error("boom"));
    await expect(logTeamEvent({ halaqahId: 1, actorTeacherId: null, kind: "feature.enable" })).resolves.toBeUndefined();
    spy.mockRestore();
  });

  it("الأنواع تشمل ما في العقد", () => {
    expect(TEAM_EVENT_KINDS).toEqual(
      expect.arrayContaining(["permission.grant", "permission.revoke", "supervisor.promote", "supervisor.demote", "feature.enable", "feature.disable"]),
    );
  });
});

describe("listTeamEvents", () => {
  it("أسماء المعلّمين فقط، والطالب بمعرّف مختصر بلا اسم", async () => {
    sqlMock.mockResolvedValueOnce([
      { id: 2, kind: "permission.grant", subject_kind: "student", subject_id: "abcdefghij", detail: {}, created_at: "2026-12-14T10:00:00Z", actor_name: "مشرف", subject_teacher_name: null },
      { id: 1, kind: "supervisor.promote", subject_kind: "teacher", subject_id: "5", detail: {}, created_at: "2026-12-13T10:00:00Z", actor_name: null, subject_teacher_name: "معلّم" },
    ]);
    const rows = await listTeamEvents(7, 50);
    expect(rows[0]).toMatchObject({ id: "2", actorName: "مشرف", subjectLabel: "طالب abcdef" });
    expect(rows[1]).toMatchObject({ actorName: null, subjectLabel: "معلّم" });
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7, 50]);
  });

  it("يقيّد الحد ويرجع [] عند غياب الجدول", async () => {
    sqlMock.mockResolvedValueOnce([]);
    await listTeamEvents(7, 9999);
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7, 200]);
    sqlMock.mockRejectedValueOnce(missing());
    expect(await listTeamEvents(7)).toEqual([]);
  });
});
