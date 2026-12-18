# العقد: `/api/team/**` (فريق الحلقة)

كلها للمشرف فقط (`team.permissions`/`team.manage`)، والحلقة من الجلسة، وتعمل لـ`permissionScoped` فقط (غير ذلك `404`). كتابة ⇒ CSRF + `guardImpersonation` + حدّ معدّل `team:<teacherId>` 120/ساعة.

## `GET /api/team`
```jsonc
{
  "limits": { "maxSupervisors": 3, "maxArifs": 3 },
  "supervisors": [{ "id": 1, "name": "…", "isMe": true }],
  "teachers": [{ "id": 2, "name": "…", "active": true,
                 "permissions": [{ "key": "wards.review", "labelAr": "…", "descAr": "…", "granted": true, "overridden": false }] }],
  "arifs": [{ "studentId": "s1", "name": "…", "permissions": ["attendance.record"] }],
  "arifCandidates": [{ "studentId": "s2", "name": "…", "eligible": true, "reason": null },
                     { "studentId": "s3", "name": "…", "eligible": false, "reason": "يحتاج حساب دخول" }],
  "pendingRegistrations": 4
}
```
بلا اسم مستخدم/بريد/جوال. قوائم الأسماء بالحلقة فقط.

## `PATCH /api/team/members/[teacherId]/permissions`
جسم `{ key, granted }` → `200 { ok:true, granted }`.
`400` مفتاح لا ينطبق على معلّم أو غير قابل للتفويض · `404` المعلّم ليس **معلّماً** بحلقتك (مشرف/حلقة أخرى/غير موجود: ردّ موحّد) · `403` غير مشرف. حدث `permission.grant|revoke`.

## `POST /api/team/supervisors` — ترقية
جسم `{ teacherId }` → `200 { ok:true }` · `409 SUPERVISOR_CAP` («وصلت الحلقة للحد الأقصى من المشرفين») · `409 NOT_ASSISTANT` · `409 TARGET_SUSPENDED` · `404`.

## `DELETE /api/team/supervisors/[teacherId]` — تخفيض
→ `200 { ok:true }` · `409 LAST_SUPERVISOR` · `409 NOT_SUPERVISOR` · `404`. أثره: دور «معلّم»، إبطال جلساته (`session_version+1`)، ومسح تجاوزاته السابقة فيبدأ بمجموعة التدريس الافتراضية (لا بلا صلاحيات؛ قرار المالك 27).

## `PATCH /api/team/students/[studentId]/permissions`
جسم `{ key, granted }` (مفتاح ينطبق على `student`) → `200` · `409 ARIF_CAP` («وصلت الحلقة للحد الأقصى من العرفاء») · `409 NO_LOGIN` («يحتاج حساب دخول») · `409 STUDENT_INACTIVE` · `404`.

## `GET /api/team/events?limit=100`
`200 { events: [{ id, kind, actorName, subjectLabel, detail, createdAt }] }` — أسماء المنفّذ/الهدف للمعلّمين فقط، ومعرّف الطالب مختصراً **بلا اسم**.

## `GET /api/team/personal-wards` و`PATCH` — انظر [personal-wards-api.md](./personal-wards-api.md)
