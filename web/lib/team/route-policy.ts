/*
  مصفوفة المسارات ← القاعدة (SC-003، SC-007، contracts/route-policy.md). المصدر الوحيد لـ«من يحكم أي مسار».
  نقية بلا قاعدة بيانات. المفتاح "METHOD /api/path" بصيغة مجلدات Next ([id] كما هي).
  اختبار المسح (route-policy.test.ts) يقارنها بـapp/api/**؛ يبدأ بوضع تحذير ويصير صارماً في T062.
*/

export type Rule =
  | { kind: "open" }
  | { kind: "perm"; key: string; feature?: string }
  | { kind: "supervisor"; action: string }
  | { kind: "feature"; key: string }
  | { kind: "public" }
  | { kind: "external" }
  | { kind: "student" }
  | { kind: "parent" }
  | { kind: "mosque" }
  | { kind: "dev" };

const open: Rule = { kind: "open" };
const perm = (key: string, feature?: string): Rule => (feature ? { kind: "perm", key, feature } : { kind: "perm", key });
const sup = (action: string): Rule => ({ kind: "supervisor", action });

/** مسارات المعلّم المصنَّفة فردياً (من جدول العقد؛ T062 تكملها بقراءة كل ملف) */
export const ROUTE_POLICY: Record<string, Rule> = {
  "POST /api/teacher/wards": perm("wards.record"),
  "GET /api/teacher/wards/roster": perm("wards.record"),
  "PATCH /api/wards": perm("wards.review"),
  "GET /api/wards/grade": perm("wards.review", "error_grading"),
  "PUT /api/wards/grade": perm("wards.review", "error_grading"),
  "PATCH /api/wards/track": perm("wards.review", "review_tracks"),
  "GET /api/recitations": open,
  "PATCH /api/recitations/[id]": perm("wards.review"),
  "GET /api/attendance": open,
  "PUT /api/attendance": perm("attendance.record"),
  "POST /api/attendance": perm("attendance.record"),
  "GET /api/attendance/qr": perm("attendance.record", "qr_attendance"),
  "GET /api/attendance/summary": open,
  "GET /api/students": open,
  "POST /api/students": perm("students.manage"),
  "PUT /api/students": perm("students.manage"),
  "DELETE /api/students": sup("students.delete"),
  "PATCH /api/students/name": sup("students.rename"),
  "GET /api/students/deleted": open,
  "POST /api/students/deleted": perm("students.manage"),
  "GET /api/teacher/import": perm("students.import", "student_import"),
  "POST /api/teacher/import": perm("students.import", "student_import"),
  "GET /api/teacher/import/template": perm("students.import", "student_import"),
  "GET /api/cases": open,
  "POST /api/cases": perm("followup.manage"),
  "GET /api/cases/[id]": open,
  "PATCH /api/cases/[id]": perm("followup.manage"),
  "POST /api/cases/[id]/status": perm("followup.manage"),
  "POST /api/cases/[id]/actions": perm("followup.manage"),
  "GET /api/plans": open,
  "PUT /api/plans": perm("followup.manage"),
  "POST /api/plans/copy-previous": perm("followup.manage"),
  "GET /api/schedules": open,
  "POST /api/schedules": perm("followup.manage"),
  "DELETE /api/schedules": perm("followup.manage"),
  "GET /api/discipline": { kind: "feature", key: "discipline" },
  "POST /api/discipline/violation": perm("followup.manage", "discipline"),
  "POST /api/discipline/sheet": perm("followup.manage", "discipline"),
  "PATCH /api/discipline/events/[eventId]": perm("followup.manage", "discipline"),
  "POST /api/exam-nominations": perm("exams.manage", "exams"),
  "POST /api/exam-results": perm("exams.manage", "exams"),
  "PATCH /api/exam-sessions/[sessionId]": perm("exams.manage", "exams"),
  // الطلبات المعلّقة تبقى قابلة للعرض والمعالجة والتسجيل العام مغلق (FR-106): صلاحية فقط بلا بوابة ميزة
  "GET /api/teacher/registration-requests": perm("students.manage"),
  "PATCH /api/teacher/registration-requests": perm("students.manage"),

  "POST /api/students/credentials": sup("accounts.student_credentials"),
  "POST /api/students/link-code": sup("accounts.student_link_code"),
  "DELETE /api/students/parents": sup("accounts.parent_unlink"),
  "POST /api/students/unlink-login": sup("accounts.student_unlink"),
  "POST /api/students/parent-link": sup("accounts.parent_link"),
  "POST /api/students/with-login": sup("accounts.student_create"),
  "POST /api/students/parent-account": sup("accounts.parent_create"),
  "POST /api/students/parent-account/reset": sup("accounts.parent_create"),
  "PATCH /api/teacher/settings": sup("halaqah.settings"),
  "PATCH /api/teacher/classmates-setting": sup("halaqah.settings"),
  "PATCH /api/teacher/capacity": sup("halaqah.settings"),
  "POST /api/teacher/invite/rotate": sup("halaqah.invites"),
  "POST /api/teacher/invite-colleague/rotate": sup("halaqah.invites"),
  "GET /api/teacher/invite-colleague": sup("halaqah.invites"),
  "PATCH /api/teacher/assistants/[id]": sup("team.manage"),
  "POST /api/teacher/join-mosque": sup("halaqah.join_mosque"),
  "GET /api/halaqah/features": sup("halaqah.features"),
  "PATCH /api/halaqah/features": sup("halaqah.features"),
  "GET /api/halaqah/registration-link": sup("halaqah.features"),
  "POST /api/halaqah/registration-link": sup("halaqah.features"),
  // إشعارات «مرة واحدة» لصاحب الجلسة (للمشرف وحده تخرج فعلاً؛ لا بيانات حلقة تُغيَّر)
  "GET /api/teacher/notices": open,
  "POST /api/teacher/notices": open,
  "GET /api/team": sup("team.permissions"),
  "PATCH /api/team/members/[teacherId]/permissions": sup("team.permissions"),
  "POST /api/team/supervisors": sup("team.manage"),
  "DELETE /api/team/supervisors/[teacherId]": sup("team.manage"),
  "PATCH /api/team/students/[studentId]/permissions": sup("team.permissions"),
  "GET /api/team/events": sup("team.permissions"),
  // الورد الشخصي (US4): لكل معلّم ورده بلا صلاحية ممنوحة (FR-042، التحقق من نطاق الحلقة داخل المسار)، والاعتماد للمشرف وحده
  "GET /api/teacher/my-wards": open,
  "POST /api/teacher/my-wards": open,
  "PUT /api/teacher/my-wards": open,
  "GET /api/team/personal-wards": sup("wards.personal_review"),
  "PATCH /api/team/personal-wards": sup("wards.personal_review"),

  // شهادات الحلقة المستقلة السابقة — قراءة تاريخية بلا ميزة (009 مهمة 13)
  "GET /api/halaqah-certificates": open,
  "GET /api/halaqah-certificates/[certId]": open,
  "GET /api/halaqah/access": open,
  "GET /api/teacher/profile": open,
  "GET /api/teacher/invite": open,
  "GET /api/reports/monthly": open,
  "GET /api/halaqah/productivity": sup("halaqah.productivity"),
  "GET /api/halaqah/knights": { kind: "feature", key: "knights" },
  "GET /api/halaqah/knights/board": { kind: "feature", key: "knights" },
  "GET /api/teacher/stats": { kind: "feature", key: "stats" },
  "GET /api/teacher/honor": { kind: "feature", key: "honor_board" },

  // T062: ما بقي من مسارات الجلسة، مصنَّف بقراءة كل ملف.
  // الحساب الشخصي للمعلّم/الجلسة: مفتوح لكل معلّم (لا بيانات حلقة تُغيَّر)
  "GET /api/auth/change-password": open,
  "POST /api/auth/change-password": open,
  "POST /api/auth/clear-stale": open,
  "POST /api/auth/logout-all": open,
  "GET /api/auth/me": open,
  "POST /api/auth/resend-verification": open,
  "GET /api/identity/me": open,
  "GET /api/push": open,
  "POST /api/push": open,
  "DELETE /api/push": open,
  "POST /api/suggestions": open,
  "PATCH /api/teacher/profile": open,
  "GET /api/teacher/onboarding": open,
  "GET /api/teacher/mosque": open,
  // قراءات المعلّم داخل حلقته (بلا تعديل)
  "GET /api/discipline/sheet": { kind: "feature", key: "discipline" },
  "GET /api/students/accounts": open,
  "GET /api/students/credentials": open,
  "GET /api/students/export": open,
  "GET /api/students/parents": open,
  "GET /api/students/unlink-login": sup("accounts.student_unlink"),
  "GET /api/students/link": open,
  "GET /api/teacher/classmates-setting": open,
  "GET /api/teacher/capacity": open,
  "GET /api/teacher/settings": open,
  "GET /api/teacher/join-mosque": open,
  // انتقال صاحب الجلسة نفسه برمز دعوة (الشروط داخل lib/teacher-move-db.ts)
  "GET /api/teacher/join-halaqah": open,
  "POST /api/teacher/join-halaqah": open,
  "GET /api/teacher/students/[id]": open,
  "GET /api/wards": open,
  // مبوّبة بميزة جامعها (تعيد «معطّل» لحلقة مستقلة)
  "GET /api/exam-nominations": { kind: "feature", key: "exams" },
  "GET /api/exam-sessions/[sessionId]": { kind: "feature", key: "exams" },
  "GET /api/teacher/fees": { kind: "feature", key: "fees" },
  "GET /api/teacher/visits": { kind: "feature", key: "supervisor_visits" },
  // يحدّث ورد الطالب من ربط خارجي محفوظ: مهمّة تعليمية ⇒ «إدارة الطلاب» (قرار المراجع، B7)
  "POST /api/students/link": perm("students.manage"),
  // مسارات الطالب على /api/wards (جلسة طالب)
  // «راجعته» على ورد سجّله مسؤول الأوراد
  "PATCH /api/wards/officer": perm("wards.review"),
  "POST /api/wards": { kind: "student" },
  "PUT /api/wards": { kind: "student" },
  "DELETE /api/wards": { kind: "student" },
  "GET /api/wards/buddies": { kind: "student" },
  "GET /api/wards/buddy-requests": { kind: "student" },
  "PATCH /api/wards/buddy-requests": { kind: "student" },
  "GET /api/wards/mine": { kind: "student" },
  "GET /api/wards/monthly": { kind: "student" },
};

/** تصنيفات بالبادئة لمجموعات كاملة (الأطول أولاً عند التطابق) */
export const PREFIX_POLICY: readonly { prefix: string; rule: Rule }[] = [
  { prefix: "/api/student-auth/", rule: { kind: "student" } },
  { prefix: "/api/student/", rule: { kind: "student" } },
  { prefix: "/api/parent-auth/", rule: { kind: "parent" } },
  { prefix: "/api/parent/", rule: { kind: "parent" } },
  { prefix: "/api/mosque-admin/", rule: { kind: "mosque" } },
  { prefix: "/api/mosques/", rule: { kind: "mosque" } },
  { prefix: "/api/link/", rule: { kind: "external" } },
  { prefix: "/api/v1/", rule: { kind: "external" } },
  { prefix: "/api/webhooks/", rule: { kind: "external" } },
  { prefix: "/api/cron/", rule: { kind: "external" } },
  { prefix: "/api/dev/", rule: { kind: "dev" } },
  { prefix: "/api/admin/", rule: { kind: "dev" } },
  { prefix: "/api/verify/", rule: { kind: "public" } },
  { prefix: "/api/public/", rule: { kind: "public" } },
  { prefix: "/api/register", rule: { kind: "public" } },
];

/** القاعدة لمسار وطريقة: تطابق تام أولاً ثم أطول بادئة؛ undefined = غير مصنَّف */
export function policyFor(method: string, path: string): Rule | undefined {
  const exact = ROUTE_POLICY[`${method.toUpperCase()} ${path}`];
  if (exact) return exact;
  let best: { prefix: string; rule: Rule } | undefined;
  for (const entry of PREFIX_POLICY) {
    if (path.startsWith(entry.prefix) && (!best || entry.prefix.length > best.prefix.length)) best = entry;
  }
  return best?.rule;
}
