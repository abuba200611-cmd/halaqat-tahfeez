# العقد: التسجيل العام والاختبارات والشهادات للحلقة المستقلة

## التسجيل العام
- `GET /api/public/halaqah-registration?code=…` (بلا جلسة): `200 { halaqahName }` أو `404 { error: "التسجيل مغلق" }` (ميزة معطّلة أو رمز غير معروف أو حلقة بجامع). **لا يكشف** غير اسم الحلقة.
- `POST /api/public/halaqah-registration` جسم `{ code, name, phone?, birthYear?, level?, privacyConsent: true }`: `200 { ok:true }` (حتى للمكرَّر خلال 24 ساعة بنفس الاسم+الجوال) · `400` مدخلات/إقرار ناقص · `404` مغلق · `429` حدّ IP (`halaqah-register:<ip>` 20/ساعة). **لا يُنشأ طالب**.
- `GET /api/teacher/registration-requests?status=pending` (`students.manage`): `{ requests: [{ id, name, phone, birthYear, level, createdAt }] }`.
- `PATCH /api/teacher/registration-requests` `{ id, decision: "accept"|"reject" }`: `200 { ok:true, studentId? }` · `409 { code:"ALREADY_DECIDED" }` («عولج سابقاً»).
- `POST /api/halaqah/registration-link` (مشرف): `{ rotate?: boolean }` → `200 { link }`؛ إغلاق = تعطيل ميزة `registration` من «مميزات حلقتي».

## الاختبارات والشهادات (مشرف ممتحِن)
كلها خلف `exams` + `exams.manage` وحلقة بلا جامع (`mosqueId === null`)؛ الاستجابات بنفس أشكال مسارات الجامع قدر الإمكان.
- `GET/POST /api/exam-nominations` تتفرع عند `mosqueId === null` إلى `lib/halaqah-exams-db.ts` (ترشيح بنوع ونطاق أجزاء).
- `POST /api/exam-results` `{ nominationId, errors, notes?, publish? }` → النتيجة تُحسب بـ`lib/mosque/exams.ts` (نقي) وتُحفظ مسوّدة أو منشورة، ويُصدَر `halaqah_certificates` للناجح عند النشر.
- `GET /api/student/exams` و`GET /api/parent/exams`: عند `mosqueId === null` تُقرأ **المنشورة فقط** من `halaqah_exam_results`.
- `GET /api/verify/[code]`: يبحث في `certificates` ثم `halaqah_certificates` ويرد الشكل نفسه `{ holderName, title, issuedAt, issuer, valid }`.
- الشهادة: الاسم الرئيسي `holder_name` = الطالب (قرار 8)؛ `issuer_line` = «اسم الحلقة — أسماء المشرفين».
