# العقد: حسابات الطالب والولي (مشرف فقط)

الكل: CSRF + `guardImpersonation` + حدّ معدّل + الحلقة من الجلسة. **لا** كلمة مرور ولا اسم مستخدم ولا بريد في أي ردّ أو سجل.

## `POST /api/students/with-login` (`accounts.student_create`)
جسم `{ name, username, password, group? }`.
- `200 { ok:true, studentId }` (المعرّف يولّده الخادم).
- `400` اسم فارغ/اسم مستخدم غير لاتيني (`^[a-z0-9._-]{3,40}$` بعد توحيد الأرقام والحروف الصغيرة)/كلمة < 6 (قاعدة الطالب القائمة).
- `409 { error: "اسم المستخدم مستخدم من قبل" }` (تفرّد عبر `students.username` و`student_links.link_username`).
- ذرّي: لا طالب بلا دخول عند الفشل. مصدر الدخول `teacher` متسامح بعد COMMIT. حدث `account.student_create`.

## `POST /api/students/parent-account` (`accounts.parent_create`)
جسم إنشاء `{ studentId, name, username, password, email? }` أو ربط ابن إضافي لولي موجود في الحلقة `{ studentId, link: { parentId } }`.
- إنشاء: `200 { ok:true, parentId }`؛ `409 { code: "USERNAME_TAKEN" }`؛ `409 { code: "EMAIL_EXISTS" }` **بلا أي بيان عن الحساب الموجود** (FR-090) فتعرض الواجهة خيار «ربط حساب موجود».
- ربط ولي **مرتبط أصلاً بحلقتك** بابن آخر: نفس المسار بجسم `link.parentId` ⇒ `200 { ok:true, linked:true }` أو `404` (الطالب أو الولي غير موجود بحلقتك).
- ربط ولي **خارج الحلقة** (سجّل بنفسه أو أتى من حلقة أخرى): المشرف يصدر **رابط دعوة** عبر `POST /api/students/parent-link` (رمز لمرة واحدة، 7 أيام)؛ الولي يفتح الرابط ويدخل بحسابه ويوافق، فلا كشف لبياناته في واجهة المشرف (FR-090).
- كلمة المرور ≥ 8 أحرف؛ تُجزَّأ بـ`hashPassword`. الردّ لا يحوي الكلمة أبداً.
- حدث `account.parent_create` / `account.parent_link`.

## `POST /api/students/parent-account/reset` (`accounts.parent_create`)
جسم `{ parentId, password, username? }` → `200 { ok:true }` · `404` (الولي غير مرتبط بطالب من حلقتك) — يُبطل جلساته (`session_version+1`). حدث `account.parent_reset`.

## `POST /api/parent-auth/login` (تعديل)
جسم `{ identifier?, email?, password, privacyConsent? }` (يقبل الحقل القديم `email`).
- `200 { parent }` كما اليوم.
- **`409 { code: "consent_required", error: "…", email? }` بلا كوكي** لحساب أنشأه مشرف ولا إقرار له؛ يُعاد الطلب بـ`privacyConsent:true` فيُسجَّل `recordPrivacyConsent("parent", id, ip)` ثم يُنشأ الكوكي.
- `401` كلمة خاطئة (رسالة موحّدة)، `404 no_account` (للبريد فقط كما اليوم)، `429`.
- اسم دخول غير موجود: `401` بنفس رسالة كلمة المرور الخاطئة (لا كشف لوجود الاسم).

## الأمان
حدّ معدّل `accounts:<teacherId>` 60/ساعة؛ سجل الأمان: `{ halaqahId, studentId, targetId }` فقط؛ اختبار يمسح أن `JSON.stringify(details)` لا يحوي كلمة/اسم مستخدم/بريد (SC-026).