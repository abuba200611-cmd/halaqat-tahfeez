import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Teacher } from "@/lib/db";
import type { StudentAccount } from "@/lib/types";

const access = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(),
  getHalaqahFeatureStates: vi.fn(),
  resolveHalaqahFeature: vi.fn(),
}));
vi.mock("@/lib/halaqah-access-db", () => access);
const grants = vi.hoisted(() => ({ listGrants: vi.fn(), studentHasGrant: vi.fn() }));
vi.mock("./grants-db", () => grants);

import { loadTeacherAccess, requireFeature, requirePermission, requireStudentPermission, requireSupervisorAction } from "./authz";

const teacher = (role: "supervisor" | "assistant", id = 1): Teacher =>
  ({ id, halaqahId: 7, role, teacherName: "معلّم تجريبي", username: "u", halaqahName: "ح", emailVerified: true, sessionVersion: 0, deactivatedAt: null }) as Teacher;

const STANDALONE = { mosqueId: null, standaloneOrigin: false };
const MOSQUE_NATIVE = { mosqueId: 5, standaloneOrigin: false };
const STARTED_STANDALONE = { mosqueId: 5, standaloneOrigin: true };

beforeEach(() => {
  vi.clearAllMocks();
  access.loadHalaqahScope.mockResolvedValue(STANDALONE);
  access.getHalaqahFeatureStates.mockResolvedValue({ student_import: true, discipline: true });
  grants.listGrants.mockResolvedValue([]);
});

describe("حلقة جامع أصلية — تمرير بلا تغيير (FR-033)", () => {
  beforeEach(() => access.loadHalaqahScope.mockResolvedValue(MOSQUE_NATIVE));

  it("requirePermission ⇒ null دائماً بلا أي استعلام إضافي", async () => {
    expect(await requirePermission(teacher("assistant"), "wards.review")).toBeNull();
    expect(access.getHalaqahFeatureStates).not.toHaveBeenCalled();
    expect(grants.listGrants).not.toHaveBeenCalled();
  });

  it("loadTeacherAccess: scoped=false وقوائم فارغة", async () => {
    expect(await loadTeacherAccess(teacher("assistant"))).toEqual({ scoped: false, isSupervisor: false, permissions: {}, features: {} });
  });

  it("requireSupervisorAction: ما كان للمشرف فقط يبقى، وparent_link يبقى مفتوحاً لمعلّم الجامع", async () => {
    expect((await requireSupervisorAction(teacher("assistant"), "accounts.student_credentials"))?.status).toBe(403);
    expect(await requireSupervisorAction(teacher("assistant"), "accounts.parent_link")).toBeNull();
    expect(await requireSupervisorAction(teacher("assistant"), "team.permissions")).toBeNull();
    expect(await requireSupervisorAction(teacher("supervisor"), "accounts.student_credentials")).toBeNull();
  });

  it("requireFeature ⇒ null (بوابات الجامع القائمة تحكم)", async () => {
    expect(await requireFeature(7, "discipline")).toBeNull();
    expect(access.resolveHalaqahFeature).not.toHaveBeenCalled();
  });

  it("requireStudentPermission ⇒ 403 (لا عرفاء في حلقات الجوامع الأصلية)", async () => {
    const res = await requireStudentPermission({ teacherId: 7, id: "s1", name: "طالب", halaqahName: "ح" } as StudentAccount, "attendance.record");
    expect(res?.status).toBe(403);
    expect(grants.studentHasGrant).not.toHaveBeenCalled();
  });
});

describe("حلقة مستقلة — الصلاحيات الفردية", () => {
  it("المعلّم الجديد: مجموعة التدريس مسموحة (legacy)، وما خارجها مرفوض بـ403 عربي", async () => {
    expect(await requirePermission(teacher("assistant"), "wards.record")).toBeNull();
    const res = await requirePermission(teacher("assistant"), "exams.manage");
    expect(res?.status).toBe(403);
    const body = await res!.json();
    expect(body).toMatchObject({ code: "PERMISSION_DENIED", permission: "exams.manage" });
    expect(body.error).toContain("اطلبها من مشرف الحلقة");
  });

  it("التجاوز الصريح يسحب صلاحية افتراضية", async () => {
    grants.listGrants.mockResolvedValue([{ key: "wards.review", granted: false }]);
    expect((await requirePermission(teacher("assistant"), "wards.review"))?.status).toBe(403);
  });

  it("المشرف يملك كل شيء بلا استعلام تجاوزات", async () => {
    expect(await requirePermission(teacher("supervisor"), "wards.review")).toBeNull();
    expect(grants.listGrants).not.toHaveBeenCalled();
  });

  it("مفتاح مجهول ⇒ رفض (فشل مغلق)", async () => {
    expect((await requirePermission(teacher("assistant"), "no.such"))?.status).toBe(403);
  });

  it("التخزين لكل كائن معلّم: استعلام واحد مهما تكرر الفحص", async () => {
    const t = teacher("assistant");
    await requirePermission(t, "wards.record");
    await requirePermission(t, "wards.review");
    await requirePermission(t, "attendance.record");
    expect(access.getHalaqahFeatureStates).toHaveBeenCalledTimes(1);
    expect(grants.listGrants).toHaveBeenCalledTimes(1);
    await requirePermission(teacher("assistant"), "wards.record"); // كائن جديد = طلب جديد
    expect(grants.listGrants).toHaveBeenCalledTimes(2);
  });

  it("الصلاحية المرتبطة بميزة معطّلة ⇒ مرفوضة", async () => {
    access.getHalaqahFeatureStates.mockResolvedValue({ student_import: false });
    expect((await requirePermission(teacher("assistant"), "students.import"))?.status).toBe(403);
  });
});

describe("requireSupervisorAction — الحلقة المستقلة وما بدأت مستقلة", () => {
  it.each([STANDALONE, STARTED_STANDALONE])("المعلّم مرفوض في كل الإجراءات (بما فيها parent_link) — %#", async (scope) => {
    access.loadHalaqahScope.mockResolvedValue(scope);
    for (const action of ["accounts.parent_link", "team.permissions", "halaqah.features", "students.delete"]) {
      const res = await requireSupervisorAction(teacher("assistant"), action, "رسالة المسار");
      expect(res?.status, action).toBe(403);
      expect(await res!.json()).toMatchObject({ error: "رسالة المسار", code: "SUPERVISOR_ONLY" });
    }
    expect(await requireSupervisorAction(teacher("supervisor"), "team.permissions")).toBeNull();
  });

  it("إجراء مجهول ⇒ رفض", async () => {
    expect((await requireSupervisorAction(teacher("supervisor"), "no.such"))?.status).toBe(403);
  });
});

describe("requireFeature", () => {
  it("مستقلة: المعطّلة ⇒ 403 FEATURE_DISABLED، والمفعّلة ⇒ null", async () => {
    access.resolveHalaqahFeature.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const res = await requireFeature(7, "discipline");
    expect(res?.status).toBe(403);
    expect(await res!.json()).toMatchObject({ code: "FEATURE_DISABLED" });
    expect(await requireFeature(7, "discipline")).toBeNull();
  });
});

describe("requireStudentPermission", () => {
  const student = { teacherId: 7, id: "s1", name: "طالب", halaqahName: "ح" } as StudentAccount;

  it("ممنوح الآن ⇒ null، وغير ذلك ⇒ 403", async () => {
    grants.studentHasGrant.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await requireStudentPermission(student, "attendance.record")).toBeNull();
    expect((await requireStudentPermission(student, "attendance.record"))?.status).toBe(403);
    expect(grants.studentHasGrant).toHaveBeenCalledWith(7, "s1", "attendance.record");
  });

  it("مفتاح لا ينطبق على الطالب ⇒ 403 بلا استعلام", async () => {
    expect((await requireStudentPermission(student, "wards.review"))?.status).toBe(403);
    expect(grants.studentHasGrant).not.toHaveBeenCalled();
  });
});
