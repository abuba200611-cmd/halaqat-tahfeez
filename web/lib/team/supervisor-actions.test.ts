import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "./permissions";
import { SUPERVISOR_ACTIONS, getSupervisorAction, isEnforcedFor, type SupervisorActionDef } from "./supervisor-actions";

const ALL: readonly SupervisorActionDef[] = SUPERVISOR_ACTIONS;

describe("إجراءات المشرف فقط", () => {
  it("المفاتيح فريدة وكلها بأسماء عربية", () => {
    const keys = ALL.map((action) => action.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const action of ALL) expect(action.labelAr.trim(), action.key).not.toBe("");
  });

  it("لا تتقاطع مع سجل الصلاحيات القابلة للتفويض (قرار 9)", () => {
    const delegable = new Set<string>(PERMISSIONS.map((permission) => permission.key));
    for (const action of ALL) expect(delegable.has(action.key), action.key).toBe(false);
  });

  it("تشمل ما اشترطه FR-017 كحدٍّ أدنى", () => {
    for (const key of [
      "team.permissions",
      "team.manage",
      "halaqah.features",
      "halaqah.settings",
      "halaqah.invites",
      "halaqah.join_mosque",
      "accounts.student_credentials",
      "accounts.student_create",
      "accounts.parent_create",
      "accounts.parent_link",
      "accounts.parent_unlink",
      "students.delete",
      "students.clear",
    ]) {
      expect(getSupervisorAction(key), key).toBeDefined();
    }
  });

  it("ربط ولي الأمر استثناء صريح: كان لأي معلّم ويصير للمشرف في الحلقات ذات الصلاحيات الفردية فقط", () => {
    const link = getSupervisorAction("accounts.parent_link")!;
    expect(link.legacySupervisorOnly).toBe(false);
    expect(isEnforcedFor(link, true)).toBe(true);
    expect(isEnforcedFor(link, false)).toBe(false);
  });

  it("حلقة الجامع الأصلية: يُفرض فقط ما كان للمشرف اليوم؛ الحلقة ذات الصلاحيات الفردية: كله", () => {
    const legacy = ALL.filter((action) => action.legacySupervisorOnly);
    const added = ALL.filter((action) => !action.legacySupervisorOnly);
    expect(legacy.length).toBeGreaterThan(0);
    expect(added.length).toBeGreaterThan(0);
    for (const action of legacy) {
      expect(isEnforcedFor(action, false), action.key).toBe(true);
      expect(isEnforcedFor(action, true), action.key).toBe(true);
    }
    for (const action of added) {
      expect(isEnforcedFor(action, false), action.key).toBe(false);
      expect(isEnforcedFor(action, true), action.key).toBe(true);
    }
  });

  it("المسارات المحصورة بالمشرف اليوم (credentials، حذف الطالب، الإعدادات، الدعوات، الانضمام لجامع) كلها legacy", () => {
    for (const key of [
      "accounts.student_credentials",
      "accounts.student_unlink",
      "accounts.student_link_code",
      "accounts.parent_unlink",
      "students.rename",
      "students.delete",
      "students.clear",
      "halaqah.settings",
      "halaqah.invites",
      "halaqah.join_mosque",
      "team.manage",
      "danger_zone",
    ]) {
      expect(getSupervisorAction(key)?.legacySupervisorOnly, key).toBe(true);
    }
  });

  it("مفتاح غير معروف يعطي undefined", () => {
    expect(getSupervisorAction("nope")).toBeUndefined();
  });
});
