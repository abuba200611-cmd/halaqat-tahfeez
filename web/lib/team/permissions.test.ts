import { describe, expect, it } from "vitest";
import { getFeature, getAnyFeature } from "@/lib/mosque/features";
import { PERMISSIONS, getPermission, permissionsFor, type PermissionDef } from "./permissions";

const ALL: readonly PermissionDef[] = PERMISSIONS;

describe("سجل الصلاحيات", () => {
  it("المفاتيح فريدة وبصيغة مجموعة.إجراء", () => {
    const keys = ALL.map((permission) => permission.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(key).toMatch(/^[a-z]+\.[a-z_]+$/);
  });

  it("لكل مدخل اسم ووصف ومجموعة وعلى الأقل نوع صاحب واحد", () => {
    for (const permission of ALL) {
      expect(permission.labelAr.trim(), permission.key).not.toBe("");
      expect(permission.descAr.trim(), permission.key).not.toBe("");
      expect(permission.group.trim(), permission.key).not.toBe("");
      expect(permission.appliesTo.length, permission.key).toBeGreaterThan(0);
    }
  });

  it("كل صلاحية legacy تنطبق على المعلّم ضمن مجموعة التدريس الافتراضية (SC-005: لا يفقد معلّم قائم شيئاً)", () => {
    const legacy = ALL.filter((permission) => permission.legacy && permission.appliesTo.includes("teacher"));
    expect(legacy.length).toBeGreaterThan(0);
    for (const permission of legacy) expect(permission.defaultForTeacher, permission.key).toBe(true);
  });

  it("الصلاحيات الست التي يقدر عليها المعلّم اليوم موجودة وlegacy", () => {
    const legacyKeys = ALL.filter((permission) => permission.legacy).map((permission) => permission.key);
    expect(legacyKeys).toEqual([
      "wards.record",
      "wards.review",
      "attendance.record",
      "students.manage",
      "students.import",
      "followup.manage",
    ]);
  });

  it("الطالب بلا أي صلاحية افتراضياً (FR-069)", () => {
    for (const permission of ALL) expect(permission.defaultForStudent, permission.key).toBe(false);
  });

  it("صلاحية واحدة للطالب عند الإطلاق: تسجيل الحضور والغياب (قرار 18)", () => {
    expect(permissionsFor("student").map((permission) => permission.key)).toEqual(["wards.record", "attendance.record"]);
  });

  it("المعلّم ينطبق عليه كل مدخل ما عدا ما يخص الطالب وحده", () => {
    expect(permissionsFor("teacher")).toHaveLength(ALL.length);
  });

  it("requiresFeature يشير إلى ميزة موجودة في السجل", () => {
    for (const permission of ALL) {
      if (permission.requiresFeature) {
        expect(getAnyFeature(permission.requiresFeature), permission.key).toBeDefined();
      }
    }
  });

  it("الاختبارات خارج مجموعة التدريس (المشرف هو الممتحِن) والمراسلة مؤجَّلة", () => {
    expect(getPermission("exams.manage")?.defaultForTeacher).toBe(false);
    expect(getAnyFeature("messaging")?.standalone.status).toBe("deferred");
    expect(getPermission("messaging.parents")?.requiresFeature).toBe("messaging");
    expect(getFeature("messaging")).toBeDefined();
  });

  it("getPermission يرجع المدخل أو undefined", () => {
    expect(getPermission("wards.review")?.labelAr).toBe("اعتماد الأوراد");
    expect(getPermission("nope.nope")).toBeUndefined();
  });
});
