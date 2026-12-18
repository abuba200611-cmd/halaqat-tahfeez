# العقد: الورد الشخصي للمعلّم

## `GET /api/teacher/my-wards` (معلّم نشط بحلقة `permissionScoped`)
`200 { wards: [{ id, date, hifz, review, note, status: "new"|"approved"|"needs_revision", reviewNote, createdAt }] }` — أوراد الطالب نفسه فقط (`teacher_id = teacher.id`).

## `POST /api/teacher/my-wards`
جسم بنفس حقول `POST /api/teacher/wards` عدا `studentId` (`date?`, `hifz` أو `wholeSurah`, `review`, `note`) — يُحلَّل بـ`lib/ward-log-body.ts` و`wardDateError`.
- `200 { ok:true, id }` · `400` رسالة عربية · `403` غير معلّم/حلقة جامع أصلية · `429` `my-ward:<teacherId>` 120/ساعة.
- **لا** يطلق webhooks ولا إشعار ولي أمر ولا يدخل أي عدّاد (FR-041).
- `PUT /api/teacher/my-wards` `{ id, … }`: تعديل ورد `new` أو `needs_revision` لصاحبه فقط (يعيده `new`)؛ `409` إن كان معتمداً.

## `GET /api/team/personal-wards?status=new` (مشرف)
`200 { wards: [{ id, teacherId, teacherName, date, hifz, review, note, status, reviewNote }] }`.

## `PATCH /api/team/personal-wards` (مشرف، `wards.personal_review`)
جسم `{ id, status: "approved"|"needs_revision", note? }` (`note` إلزامية عند الإعادة) → `200` · `404` (ورد بحلقة أخرى) · `409` (معتمد سابقاً). المعلّم لا يعتمد وردَه (`403`).

## العزل
جدول `teacher_ward_logs` لا يُستعلَم من أي ملف خارج `lib/personal-ward-db.ts` والمسارات أعلاه (اختبار ساكن T127).
