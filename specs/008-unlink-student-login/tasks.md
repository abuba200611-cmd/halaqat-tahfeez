# Tasks: فكّ دخول الطالب عن سجله (ونقله)

**الحالة**: معتمدة من أبوبكر 2026-12-14. التنفيذ يبدأ بعد دمج 007 وبموافقة على بدء التنفيذ.

**Input**: [spec.md](./spec.md)، [plan.md](./plan.md) | **Branch**: `008-unlink-student-login`

**قواعد التنفيذ**: لا يبدأ قبل اعتماد أبوبكر لهذه المهام **ودمج 007**. الكود لـSonnet فرعي بموجز لكل دفعة، والمراجعة عليّ. لا commit ولا push بلا موافقة أبوبكر. **لا مايقريشن.** الاختبار اليدوي على نسخة Neon معزولة فقط.

`[P]` = يمكن بالتوازي (ملفات مختلفة). `[USn]` = القصة في المواصفة.

## Phase 0: التأسيس

- [x] T001 التأكد أن 007 مدموج في `main`، ثم إعادة تأسيس الفرع `008-unlink-student-login` على أحدث `origin/main`، وتأكيد وجود `getStudentLoginState` و`lib/login-source-db.ts` بأسمائها الفعلية (تحديث plan.md إن اختلفت).
- [x] T002 قراءة `ward_review_buddies` و`attendance` و`memberships` و`student_login_sources` كما في `main` وقتها، وتأكيد أعمدة D9/D10 (تحديث plan.md إن اختلفت).

## Phase 1: المنطق النقي (US1، US2، US3)

- [x] T010 [P] `web/lib/student-login-unlink.ts`: `loginKinds(state)`، `isEligibleTarget(source, target)` (الحلقة نفسها، غير محذوف، بلا دخول، ليس نفسه)، `linkTime(accountCreatedAt, sourceCreatedAt)`، `selectMovableWards(rows, linkTime)` (`recorded_via` = `student` أو null، `created_at >= linkTime`)، `selectMovableAttendance(rows, targetDates, linkTime)` (`checkin_source='qr'`، بلا تعارض يوم)، `remapBuddies(rows, targetId)` (إسقاط شريك النفس)، `buildUnlinkAuditDetail(...)` (بلا أي بيان شخصي).
- [x] T011 [P] `web/lib/student-login-unlink.test.ts`: كل دالة أعلاه بحالاتها الحدّية (وقت ربط مجهول، ورد معلّم، ورد `queue`، حضور يدوي، تعارض يوم، شريك = الهدف، محاولة سابقة خارج النقل).

## Phase 2: طبقة قاعدة البيانات (US1، US2، US3)

- [x] T020 `web/lib/student-login-unlink-db.ts` — `previewUnlink(halaqahId, studentId, target?)`: الأنواع، `linkTimeKnown`، قائمة الأهداف المؤهَّلة (معرّف واسم)، وعدّ القابل للنقل للهدف المختار.
- [x] T021 `unlinkStudentLogin(...)` وضع «فكّ فقط» في ترانزاكشن واحدة: قفل المصدر، فحص «له دخول»، تفريغ `username/password_hash`، حذف `student_accounts` و`student_links`، إبطال رموز Google الفعّالة، حذف `student_push_subscriptions`، `session_version + 1`، إيقاف العضوية (D4). بعد COMMIT: حذف مصدر الدخول متسامحاً (D7).
- [x] T022 وضع «فكّ ونقل»: قفل السجلين بترتيب ثابت (D2)، إعادة فحص الأهلية (FR-018)، النقل (D5)، عضوية الهدف (D6)، إبطال رموز وجلسات السجلين؛ وبعد COMMIT نقل مصدر الدخول متسامحاً.
- [x] T023 نقل الأوراد والحضور داخل الترانزاكشن نفسها (D9، D10) عند `moveActivity` ووقت ربط معروف فقط، وإرجاع العددين.
- [x] T024 `web/lib/student-login-unlink-db.test.ts` (عميل وهمي): ترتيب الاستعلامات، ROLLBACK عند هدف غير مؤهَّل أو بلا دخول، المصدر إلى NULL قبل الهدف، شركاء المراجعة، `previous_attempt_id`، زيادة `session_version` للسجلين.

## Phase 3: المسارات (US1، US3)

- [x] T030 `web/app/api/students/unlink-login/route.ts`: `GET` معاينة و`POST` تنفيذ؛ مشرف الحلقة فقط (المساعد `403`)، `guardImpersonation`، حدّ معدّل (D13)، تحقق المدخل، حدث الأمان (D14)، رد `{ ok: true }` فقط.
- [x] T031 `web/app/api/mosques/[id]/halaqahs/[halaqahId]/students/unlink-login/route.ts`: نفس العقد ببوابة الجامع (`canAccessMosque` + الحلقة من الجامع، و404 موحّد).
- [x] T032 [P] `web/app/api/mosques/[id]/halaqahs/[halaqahId]/students/logins/route.ts`: طلاب الحلقة الذين لهم دخول (معرّف، اسم، أنواع) — بلا اسم مستخدم ولا بريد.
- [x] T033 اختبارات المسارات الثلاثة: 401/403/404/409/429، مساعد، مدير جامع آخر، «عرض كـ»، `moveActivity` مع وقت مجهول ⇒ 400.

## Phase 4: الواجهة (US1، US2، US4)

- [x] T040 `web/components/student-unlink-dialog.tsx`: خياران («فكّ فقط» افتراضاً، «فكّ ونقل»)، قائمة الأهداف، خيار «انقل ما أرسله منذ الربط» (افتراضه لا، يختفي مع سطر شرح إن كان الوقت مجهولاً)، عرض العددين قبل التأكيد، نص FR-008، أخطاء 409 واضحة؛ رموز «أثر»، 375px، RTL، فاتح وداكن.
- [x] T041 `app/(teacher)/students/page.tsx`: زر «فكّ الدخول» للمشرف على من له دخول، وتحديث الشارة/العلامة بعد النجاح.
- [x] T042 `app/(mosque)/mosque/[id]/halaqah/[halaqahId]/page.tsx`: قسم «حسابات الطلاب» من T032 مع الزر والنافذة.
- [x] T043 مراجعة صياغة النافذة مع أبوبكر قبل الـcommit.

## Phase 5: التحقق

- [x] T050 البوابات من `web/`: `npx tsc --noEmit`، `npx eslint .`، `npx vitest run`، `npm run build`.
- [x] T051 اختبار يدوي على نسخة Neon معزولة (`neon-branch-qa`): السيناريوهات في plan §Testing Strategy، ولقطات 375/1440 فاتح وداكن. حذف النسخة بعد موافقة أبوبكر.
- [x] T052 `/delegate-review` على التعديلات؛ عرض High/Medium على أبوبكر، والإصلاح بعد موافقته فقط.
- [ ] T053 طلب موافقة أبوبكر على الـcommit، ثم (بموافقة منفصلة) push وPR. لا مايقريشن للنشر.
- [ ] T054 تحديث الخزنة (`claude-to-saad.md` + ملاحظة المشروع) وملاحظة الجلسات المشتركة.

## Dependencies

- Phase 0 ← 007 مدموج.
- T010/T011 قبل T020–T024. Phase 2 قبل Phase 3. T030–T032 قبل Phase 4.
- T040 قبل T041/T042.

## Parallel

- T010 و T011 معاً؛ T032 بالتوازي مع T030/T031؛ T041 و T042 بالتوازي بعد T040.
