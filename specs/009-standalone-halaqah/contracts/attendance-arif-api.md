# العقد: تسجيل الحضور بالعريف

الجلسة: `currentStudent()`؛ الحلقة من الجلسة؛ الصلاحية `attendance.record` (للطالب) تُفحص بـ`requireStudentPermission` عند **كل** طلب (الإيقاف/الحذف/فكّ الدخول/السحب تسري فوراً).

## `GET /api/student/arif/attendance`
`200 { date: "2026-12-14", students: [{ id, name, status: "present"|"late"|"excused"|"absent"|null, locked: boolean }] }` — أسماء الطلاب الفعّالين وحالة اليوم فقط؛ `locked=true` لما سجّله معلّم أو مسح QR (لا يعدّله العريف). **لا** جوال/أوراد/ملاحظات.
`403 { code: "PERMISSION_DENIED" }` بلا الصلاحية.

## `PUT /api/student/arif/attendance`
جسم `{ studentId, status: "present"|"late"|"excused"|"absent" }` (حاضر/متأخر/مستأذن/غائب، قرار 31؛ حالة أخرى `400`) — **التاريخ لا يُقبل من العميل** (يوم الرياض الجاري).
- `200 { ok:true }` · `409 { code: "LOCKED" }` (صفّ لمعلّم أو QR) · `404` طالب غير موجود بالحلقة · `429` `arif:<studentId>` 300/ساعة.
- الأثر: `attendance.checkin_source='arif'`، `recorded_by_student = <arifId>`، `recorded_by = NULL`. لا إشعار ولي أمر ولا سُلّم غياب. حدث `attendance.recorded` (webhooks) فقط.
- يظهر في صفحة المعلّم بوسم «سجّله العريف» (T086).
