import { describe, expect, it } from "vitest";
import { effectivePermissions } from "./effective-permissions";
import { PERMISSIONS, permissionsFor, type PermissionDef } from "./permissions";

const ALL_FEATURES_ON = { student_import: true, exams: true, messaging: true };
const TEACHING_SET = permissionsFor("teacher")
  .filter((permission) => permission.defaultForTeacher && !permission.requiresFeature)
  .map((permission) => permission.key);

describe("الصلاحيات الفعّالة", () => {
  it("المعلّم الجديد بلا صفوف يحصل على مجموعة التدريس (FR-082، SC-018)", () => {
    const eff = effectivePermissions({ subject: "teacher", role: "assistant", rows: [], features: ALL_FEATURES_ON });
    for (const key of TEACHING_SET) expect(eff[key], key).toBe(true);
    expect(eff["students.import"]).toBe(true);
    expect(eff["exams.manage"]).toBe(false);
  });

  it("المشرف يملك كل صلاحيات التفويض ضمناً حتى بصفوف سحب قديمة (FR-030)", () => {
    const eff = effectivePermissions({
      subject: "teacher",
      role: "supervisor",
      rows: [{ key: "wards.review", granted: false }],
      features: {},
    });
    for (const permission of permissionsFor("teacher")) expect(eff[permission.key], permission.key).toBe(true);
  });

  it("التجاوز يتقدّم على الأساس: سحب صلاحية افتراضية ومنح غير افتراضية", () => {
    const eff = effectivePermissions({
      subject: "teacher",
      role: "assistant",
      rows: [
        { key: "wards.review", granted: false },
        { key: "exams.manage", granted: true },
      ],
      features: ALL_FEATURES_ON,
    });
    expect(eff["wards.review"]).toBe(false);
    expect(eff["exams.manage"]).toBe(true);
    expect(eff["wards.record"]).toBe(true);
  });

  it("سحب صلاحية من معلّم لا يمسّ بقية صلاحياته", () => {
    const eff = effectivePermissions({
      subject: "teacher",
      role: "assistant",
      rows: [{ key: "attendance.record", granted: false }],
      features: ALL_FEATURES_ON,
    });
    expect(eff["attendance.record"]).toBe(false);
    for (const key of TEACHING_SET.filter((k) => k !== "attendance.record")) expect(eff[key], key).toBe(true);
  });

  it("ميزة معطّلة تُسقط الصلاحية المرتبطة بها بلا مسّ بقيمتها المخزّنة، وتعود بإعادة التفعيل", () => {
    const rows = [{ key: "students.import", granted: true }];
    const off = effectivePermissions({ subject: "teacher", role: "assistant", rows, features: { student_import: false } });
    const missing = effectivePermissions({ subject: "teacher", role: "assistant", rows, features: {} });
    const on = effectivePermissions({ subject: "teacher", role: "assistant", rows, features: { student_import: true } });
    expect(off["students.import"]).toBe(false);
    expect(missing["students.import"]).toBe(false);
    expect(on["students.import"]).toBe(true);
    expect(rows).toEqual([{ key: "students.import", granted: true }]);
  });

  it("الطالب بلا صفوف: لا شيء، ومعه منح الحضور: يسجّل الحضور فقط بلا الأوراد (كل مهمة بمنحها)", () => {
    const none = effectivePermissions({ subject: "student", role: "student", rows: [], features: {} });
    expect(none).toEqual({ "wards.record": false, "attendance.record": false });
    const arif = effectivePermissions({
      subject: "student",
      role: "student",
      rows: [{ key: "attendance.record", granted: true }],
      features: {},
    });
    expect(arif).toEqual({ "wards.record": false, "attendance.record": true });
  });

  it("صف طالب لمفتاح لا ينطبق على الطلاب لا يمنحه شيئاً", () => {
    const eff = effectivePermissions({
      subject: "student",
      role: "student",
      rows: [
        { key: "wards.review", granted: true },
        { key: "unknown.key", granted: true },
      ],
      features: {},
    });
    expect(eff).toEqual({ "wards.record": false, "attendance.record": false });
  });

  it("صلاحيات الطالب وصلاحيات المعلّم كلٌّ في نطاقه", () => {
    const teacher = effectivePermissions({ subject: "teacher", role: "assistant", rows: [], features: ALL_FEATURES_ON });
    expect(Object.keys(teacher).sort()).toEqual(permissionsFor("teacher").map((p) => p.key).sort());
  });

  it("حقن سجل تجريبي: مدخلان جديدان يظهران ويُحسبان بلا تعديل آخر (SC-007)", () => {
    const injected: readonly PermissionDef[] = [
      ...PERMISSIONS,
      {
        key: "reports.export",
        labelAr: "تصدير التقارير",
        descAr: "تجريبي",
        group: "التقارير",
        appliesTo: ["teacher"],
        defaultForTeacher: false,
        defaultForStudent: false,
        legacy: false,
      },
      {
        key: "demo.feature_bound",
        labelAr: "مرتبطة بميزة",
        descAr: "تجريبي",
        group: "تجريبي",
        appliesTo: ["teacher"],
        defaultForTeacher: true,
        defaultForStudent: false,
        legacy: false,
        requiresFeature: "demo_feature",
      },
    ];
    const base = { subject: "teacher", role: "assistant", registry: injected } as const;
    const plain = effectivePermissions({ ...base, rows: [], features: { demo_feature: false } });
    expect(plain["reports.export"]).toBe(false);
    expect(plain["demo.feature_bound"]).toBe(false);

    const granted = effectivePermissions({
      ...base,
      rows: [{ key: "reports.export", granted: true }],
      features: { demo_feature: true },
    });
    expect(granted["reports.export"]).toBe(true);
    expect(granted["demo.feature_bound"]).toBe(true);

    const supervisor = effectivePermissions({ subject: "teacher", role: "supervisor", registry: injected, rows: [], features: {} });
    expect(supervisor["reports.export"]).toBe(true);
    expect(supervisor["demo.feature_bound"]).toBe(true);
  });
});
