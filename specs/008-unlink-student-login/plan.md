# Implementation Plan: فكّ دخول الطالب عن سجله (ونقله)

**Branch**: `008-unlink-student-login` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: `specs/008-unlink-student-login/spec.md` (محدَّثة بقرارات المالك 2026-12-14).

## Summary

إجراء واحد في الخادم `unlinkStudentLogin` (في ترانزاكشن واحدة) بوضعين: **فكّ فقط** (يزيل كل دخول السجل) أو **فكّ ونقل** (ينقل الدخول كما هو إلى سجل آخر بلا دخول في الحلقة نفسها، مع نقل اختياري لما أرسله الطالب منذ الربط). يُستدعى من مسارين: مشرف الحلقة، ومدير الجامع. واجهة: نافذة واحدة تُستعمل في صفحة طلاب المعلّم وفي صفحة حلقة الجامع. **بلا مايقريشن.**

## Technical Context

**Language/Version**: TypeScript، Next.js 16.4.x (App Router، `proxy.ts`)
**Storage**: Postgres (Neon) عبر `@netlify/database` (`db().pool` للترانزاكشن)
**Testing**: vitest (منطق نقي + اختبارات `lib/db` بعميل وهمي كما في `lib/db.test.ts`) + اختبار يدوي على نسخة Neon معزولة (`neon-branch-qa`)
**Target Platform**: PWA على Vercel، جوال أولاً (375px)
**Constraints**: لا مايقريشن؛ لا تبعيات npm جديدة؛ رموز هوية «أثر» فقط؛ عربي RTL؛ داكن وفاتح
**Scale/Scope**: إجراء مشرف يدوي نادر؛ حلقة فيها عشرات الطلاب

## Constitution Check

| المبدأ | الحكم |
|---|---|
| د-1/د-2 (أبوبكر يقرر، لا commit/push/migration بلا موافقة) | ✅ لا تنفيذ قبل اعتماد المهام؛ كل commit بموافقة؛ **لا مايقريشن أصلاً** |
| د-4 الخصوصية | ✅ لا بيانات شخصية في سجل الأمان ولا الرد |
| د-10 كود محترف | ✅ التنفيذ لـSonnet فرعي بموجز دقيق، والمراجعة عليّ + `/delegate-review` |
| II الخصوصية والأمان | ✅ CSRF المركزي (`proxy.ts`)، حدّ معدّل، فحص صلاحية، `guardImpersonation`، حدث `security.student_login.unlink` |
| III قاعدة البيانات إضافية | ✅ لا تغيير مخطط. حذف صفوف ربط (`student_accounts`، `student_links`، اشتراكات) بإجراء مستخدم — ليس مايقريشن |
| IV البوابات | ✅ tsc، eslint، vitest، build قبل الدمج |
| V الهوية | ✅ رموز «أثر» (بعد 004 صار الأكسنت سماوياً؛ نص المبدأ V القديم `#AD7D56` متقادم — يُذكر ولا يُعدَّل هنا) |
| VI طويل المدى | ✅ دالة واحدة لكل الأنواع، والنقل يعيد استعمال `ensureStudentIdentity` |
| VII البساطة | ✅ نافذة واحدة، الافتراض «فكّ فقط» و«الأوراد تبقى» |

## Dependencies

- **007 يجب أن يُدمج أولاً**: `getStudentLoginState` (حالة الدخول)، جدول `student_login_sources` (وقت الربط والعلامة)، حراسة FR-030، ومقبض اسم مستخدم Google. هذه الميزة تُبنى على فرع من `main` **بعد** دمج 007.
- إن غاب جدول `student_login_sources` في الإنتاج (مايقريشن 007 لم يُطبَّق): الكود يتسامح (نمط 007)، ووقت الربط يُعرف من `student_accounts.created_at` فقط.

## Design Decisions

| # | القرار | البديل المرفوض | السبب |
|---|---|---|---|
| D1 | دالة خادم واحدة `unlinkStudentLogin({ halaqahId, studentId, actor, target?: { studentId, moveActivity } })` في `lib/student-login-unlink-db.ts` | دالتان منفصلتان للفكّ والنقل | منطق القفل والإبطال مشترك؛ النقل = فكّ + كتابة على الهدف |
| D2 | كل شيء في ترانزاكشن واحدة: `SELECT … FOR UPDATE` على صف المصدر (والهدف) **بترتيب `id` تصاعدي** | قفل المصدر فقط | يمنع سباق «طلبين متزامنين» ونقلين إلى الهدف نفسه (FR-018) |
| D3 | إبطال الجلسات بزيادة `students.session_version` للمصدر والهدف | جدول جلسات | الآلية القائمة في `currentStudent` |
| D4 | **لا مساس بالعضويات** (`memberships`/`users`) في الفكّ والنقل *(عُدِّل 2026-12-14 بقرار المالك)* | إيقافها (الأصل) | الاختبار على النسخة أثبت أن لكل سجل مستخدماً وعضوية منذ إنشائه؛ الإيقاف يبقى بعد منح دخول جديد، وإنهاء الجلسات يكفي |
| D5 | النقل: `UPDATE student_accounts SET student_id = $target`، `UPDATE student_links SET student_id = $target`، ونقل `username/password_hash` بـ`UPDATE` مزدوج (المصدر إلى NULL أولاً ثم الهدف) لتفادي فهرس `username` الفريد | حذف وإعادة إدراج | يحفظ `provider_subject` و`created_at` و`last_summary` كما هي |
| D6 | ملغى (انظر D4) | — | — |
| D7 | مصدر الدخول: الفكّ يحذف صف `student_login_sources` للمصدر؛ النقل ينقله (`UPDATE … SET student_id`) — كلاهما خارج الترانزاكشن متسامح (نمط 007) | داخل الترانزاكشن | غياب الجدول لا يفشل الإجراء |
| D8 | وقت الربط (FR-022): `min(student_accounts.created_at, student_login_sources.created_at)` إن وُجد أيّهما؛ وإلا `null` ⇒ لا نقل أوراد | تقدير من أول ورد | لا تخمين (د-5) |
| D9 | نقل الأوراد: (1) نسخ صفوف `ward_review_buddies` للأوراد المختارة في الذاكرة وحذفها، (2) `UPDATE ward_logs SET student_id = $target, previous_attempt_id = CASE … END`، (3) إعادة إدراج الشركاء بـ`requester_student_id = $target` مع إسقاط ما يصير `buddy_student_id = $target` | `ON UPDATE CASCADE` | يتطلب تعديل قيد (مايقريشن) — مرفوض |
| D10 | الحضور: `UPDATE attendance SET student_id = $target WHERE … checkin_source='qr' AND date >= linkDate AND NOT EXISTS (حضور للهدف بنفس اليوم)` | استبدال حضور الهدف | المفتاح `(halaqah_id, student_id, date)`؛ لا نستبدل عمل المعلّم |
| D11 | المسارات: `POST /api/students/unlink-login` (مشرف الحلقة) و`POST /api/mosques/[id]/halaqahs/[halaqahId]/students/unlink-login` (مدير الجامع، بوابة `canAccessMosque` + الحلقة من الجامع) | مسار واحد بأدوار متعددة | يتبع نمط المشروع: بوابات منفصلة لكل دور |
| D12 | معاينة قبل التأكيد: `GET` بنفس المسارين بـ`?studentId=` يرجع `{ kinds, linkTimeKnown, targets: [{id,name}], movable: {wards, attendanceDays} }` (العدّ يحسب لكل هدف عند الاختيار عبر `&target=`) | حساب بعد التأكيد | FR-024: العدد يظهر قبل التأكيد |
| D13 | حدّ المعدّل: `checkRateLimit("unlink-login:<actorKind>:<actorId>", 20, 3600)` | بلا حدّ | الدستور II |
| D14 | حدث الأمان `security.student_login.unlink` بـ`{ actorKind, actorId, halaqahId, studentId, mode: "unlink"|"move", targetStudentId?, kinds: [...], previousSource, movedWards, movedAttendance }` | تسجيل اسم المستخدم | FR-011 |

## Project Structure

```text
web/
├── lib/
│   ├── student-login-unlink.ts           # منطق نقي: أهلية الهدف، اختيار الأوراد/الحضور القابلة للنقل، بناء حدث الأمان
│   ├── student-login-unlink.test.ts
│   ├── student-login-unlink-db.ts        # unlinkStudentLogin + previewUnlink (ترانزاكشن)
│   └── student-login-unlink-db.test.ts   # بعميل وهمي (نمط lib/db.test.ts)
├── app/api/students/unlink-login/route.ts            # GET معاينة / POST تنفيذ — مشرف الحلقة
├── app/api/mosques/[id]/halaqahs/[halaqahId]/students/unlink-login/route.ts  # مدير الجامع
├── app/api/mosques/[id]/halaqahs/[halaqahId]/students/logins/route.ts       # قائمة من له دخول (معرّف، اسم، نوع) لصفحة الجامع
├── components/student-unlink-dialog.tsx  # النافذة المشتركة
├── app/(teacher)/students/page.tsx       # زر «فكّ الدخول» للمشرف على من له دخول
└── app/(mosque)/mosque/[id]/halaqah/[halaqahId]/page.tsx  # قسم «حسابات الطلاب» + الزر
```

## Contracts

`GET …/unlink-login?studentId=S[&target=T]`
→ `200 { kinds: ("password"|"google"|"link")[], linkTimeKnown: boolean, targets: {id,name}[], movable?: { wards: number, attendanceDays: number } }`
→ `404` غير موجود/حلقة أخرى، `409 { error: "هذا الطالب ليس له حساب" }`

`POST …/unlink-login` body `{ studentId, mode: "unlink" | "move", targetStudentId?, moveActivity?: boolean }`
→ `200 { ok: true }` فقط
→ `400` مدخل ناقص/`moveActivity` بلا نقل أو بوقت ربط مجهول، `403` مساعد، `404`، `409` (بلا حساب / الهدف له دخول أو غير مؤهَّل)، `429`.

## Risks

| الخطر | التخفيف |
|---|---|
| فهرس `username` الفريد عند النقل | D5: المصدر إلى NULL قبل الهدف في الترانزاكشن نفسها |
| قيد `ward_review_buddies` المركّب | D9 + اختبار عميل وهمي + اختبار يدوي بورد له شريك |
| `previous_attempt_id` يشير لورد في سجل آخر | D9: يُفكّ عند النقل |
| مدير جامع يصل لحلقة خارج جامعه | فحص `halaqahs.mosque_id = mosqueId` داخل استعلام الدالة نفسها، و404 موحّد |
| 007 لم يُدمج | لا يبدأ التنفيذ قبله (Dependencies) |

## Testing Strategy

- **منطق نقي** (vitest): أهلية الهدف، فلترة الأوراد (`recorded_via`/`created_at`)، الحضور (`checkin_source`/التاريخ/تعارض اليوم)، شركاء المراجعة (إسقاط شريك النفس)، بناء الحدث بلا بيانات شخصية.
- **طبقة DB** (عميل وهمي): ترتيب القفل، الاستعلامات في ترانزاكشن واحدة، ROLLBACK عند هدف غير مؤهَّل، زيادة `session_version` للسجلين.
- **المسارات**: 401/403/404/409/429، مساعد مرفوض، مدير جامع آخر مرفوض، «عرض كـ» مرفوض.
- **يدوي** على نسخة Neon معزولة (`neon-branch-qa`): السيناريوهات الثلاثة (كلمة مرور، Google، tasjeel)، فكّ فقط، فكّ ونقل مع/بلا أوراد، ورد بشريك، حضور متعارض، جلسة مفتوحة تنتهي، تبديل عضوية مرفوض؛ لقطات 375 و1440 فاتح وداكن.

## Complexity Tracking

| المخالفة | لماذا | البديل الأبسط المرفوض |
|---|---|---|
| نقل الأوراد (D9) أكبر من «فكّ فقط» | قرار المالك Q2 | تركها دائماً — رفضه المالك |
