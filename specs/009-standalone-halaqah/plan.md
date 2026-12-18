# Implementation Plan: الحلقة المستقلة — مميزات تُفعَّلها بنفسك، وفريق بصلاحيات فردية، وورد شخصي للمعلّم

**Branch**: `009-standalone-halaqah` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: `specs/009-standalone-halaqah/spec.md` — 13 قصة، 127 FR، 33 SC، «قرارات المالك (2026-12-14)» (تتقدّم على أي نص مخالف)، وثلاثة بنود «تُؤكَّد عند المراجعة» (سقف المشرفين 3، سطر جهة الشهادة، اسم دخول الولي).

**يعتمد على**: 007 و008 (مدموجان في `main` 7b0781c: `student_login_sources`، `getStudentLoginState`، `unlinkStudentLogin`). **لا يعدّل** مسارات الجوامع ولا واجهات مديري الجوامع.

**بوابة البدء**: لا تنفيذ قبل «اكتمال التأسيس» بإعلان أبوبكر (الدستور العام)، واعتماد `tasks.md`، وتأكيد البنود الثلاثة + بنود `analysis` المعلّقة (المرفق بنهاية `tasks.md`).

## Summary

الحلقة المستقلة (`halaqahs.mosque_id IS NULL`) تحصل على ثلاثة أشياء فوق أساس واحد:

1. **سجلّان لا ثالث لهما**: سجل المميزات القائم (`lib/mosque/features.ts`) يُوسَّع بحقل **نطاق التوفّر للحلقة المستقلة** (`ready | soon | deferred | mosque_only`) ويشتق منه ما يُعرض في «مميزات حلقتي»؛ وسجل **صلاحيات** جديد (`lib/team/permissions.ts`) لنوعَي صاحب صلاحية (معلّم/طالب) + سجل ثالث صغير لإجراءات «المشرف فقط» غير القابلة للتفويض (`lib/team/supervisor-actions.ts`). ميزة أو صلاحية جديدة = مدخل واحد في السجل المعني.
2. **حالة بلا تغيير لما هو قائم** (تخزين متناثر): جدول `halaqah_features` (لا صف = افتراضي «مفعّلة» للمتاح)، وجدول `halaqah_permission_grants` (تجاوزات صريحة فقط؛ لا صف = القيمة الأساسية من السجل: مجموعة التدريس للمعلّم، «لا شيء» للطالب). **لا backfill ولا تعديل لأي صف قائم**: معلّمو الحلقات القائمة يحتفظون بقدراتهم لأن مجموعة التدريس الافتراضية = قدراتهم الحالية (باستثناء واحد موثَّق، `analysis` C-1).
3. **نقطة تحقق مركزية** `lib/team/authz.ts` تُستدعى من كل مسار معلّم/طالب (بدل `role !== "supervisor"` المبعثر)، ومصفوفة مسارات `lib/team/route-policy.ts` يفحصها اختبار آلي يمسح `app/api/**/route.ts` فيفشل إن وُجد مسار معلّم غير مصنَّف (SC-003/SC-007).

فوقها: تعدد المشرفين (حتى 3، بقفل صف الحلقة)، العرفاء (حتى 3)، حساب الطالب في خطوة واحدة، حساب ولي أمر بباسم دخول وكلمة يضعها المشرف (إقرار الخصوصية عند أول دخول)، ورد المعلّم الشخصي (جدول مستقل `teacher_ward_logs`)، «فارس الأسبوع/الشهر» و«لوحة المتميزين» (حساب من الخادم + سجل تاريخي `halaqah_knights`)، والمميزات المكيَّفة (تسجيل عام، اختبارات وشهادات، إحصائيات، لوحة الشرف). **مايقريشنان إضافيان فقط** (§Migrations) يُكتبان ملفين ولا يُطبَّقان إلا بموافقة المالك.

**قرار نطاق مهم** (يحتاج تأكيد المالك، `analysis` C-6): خمس ميزات مصنَّفة «تعمل» في المواصفة (`badges`، `weekly_evaluation`، `archive`، `weekly_schedule`، `agent`) بياناتها وواجهاتها اليوم **مفهرسة بـ`mosque_id NOT NULL` وبأعضاء الجامع** (لوحات مدير الجامع)، فتكييفها لحلقة واحدة مشروع قائم بذاته. الخطة تسجّلها `soon` للحلقة المستقلة (بطاقة «قريباً» معطّلة، FR-005) وتضع لكل منها مهمة تصميم اختيارية بموافقة المالك (Phase 9، الدفعة 18). غير ذلك لا تُفعَّل مميزات بلا واجهة.

## Technical Context

**Language/Version**: TypeScript 5، React 19، Next.js 16.4.6 (App Router، `proxy.ts`، `after()`، `params` كـPromise) — المرجع `web/node_modules/next/dist/docs/` و`web/AGENTS.md`.

**Primary Dependencies**: الموجودة فقط (`@netlify/database` عبر `db()`، `pg` للترانزاكشن عبر `db().pool`، `node:crypto` scrypt عبر `hashPassword`/`verifyPassword` في `lib/auth.ts`). **لا تبعيات جديدة.**

**Storage**: Postgres (Neon). **11 جدولاً جديداً + 6 أعمدة** في ملفَّي مايقريشن (§Migrations)؛ لا حذف ولا إعادة تسمية ولا `DROP NOT NULL` ولا `UPDATE` لبيانات قائمة.

**Testing**: vitest — منطق نقي في `web/lib/**` باختبارات شاملة، وطبقة DB بعميل وهمي (نمط `lib/db-guards.test.ts`)، ومسارات بنمط `app/api/teacher/supervisor-only.test.ts`، ومصفوفة صلاحية×إجراء (SC-003/SC-013). فحص يدوي على **نسخة Neon معزولة** (`neon-branch-qa`) تُطبَّق عليها الملفان؛ لا اتصال بالإنتاج.

**Target Platform**: PWA على Vercel (نشر تلقائي من `main`؛ المايقريشنز **يدوية** `scripts/migrate.mjs --apply`). جوال أولاً 375px، RTL، فاتح/داكن.

**Project Type**: تطبيق ويب واحد داخل `web/`.

**Performance Goals**: بوابة الميزة والصلاحية ≤ استعلامَين إضافيَّين لكل طلب (استعلام نطاق+ميزات مدموج، واستعلام تجاوزات الصلاحية)، مع تخزين مؤقت لكل طلب (`WeakMap` على كائن المعلّم). لوحة المتميزين: استعلامان مجمَّعان (أوراد، حضور) لفترة واحدة بحلقة ≤ ~200 طالب.

**Constraints**: إضافي فقط؛ صفر فقد بيانات؛ الحلقة من الجلسة حصراً؛ لا قيم شخصية ولا كلمات مرور ولا أسماء مستخدمين في سجل الأمان؛ مفاتيح تفاصيل الأمان **لا تحوي** `pass|secret|token|code|otp|cookie|authorization|hash` (يُسقطها `sanitizeAuditDetails`)؛ رموز «أثر» فقط، RTL، 375px بلا تمرير أفقي.

**Scale/Scope**: ≈ 70 ملف منطق/مسار جديد، ≈ 45 ملفاً قائماً يُعدَّل (أغلبه حارس صلاحية بسطر)، ≈ 14 صفحة/مكوّن واجهة، ≈ 60 ملف اختبار، 13 قصة. حلقة واحدة = عشرات الطلاب، فريق ≤ ~10.

## الوضع الحالي المؤكَّد بقراءة الكود (تدقيق للمواصفة)

> قرأتُ كل ملف مذكور (المسارات نسبة إلى `web/`). كل ما يخالف المواصفة أو يضيف عليها موسوم **[فرق]**.

1. **28 ميزة** في `FEATURES` (`lib/mosque/features.ts`) كما في المواصفة؛ `juz_progress` **لا يُفحص في أي مكان** (مدخل سجل فقط؛ شبكة الأجزاء `components/juz-progress.tsx` تُعرض دائماً في صفحات الطالب والولي والمعلّم) **[فرق]**: تفعيلها/إيقافها لا يغيّر شيئاً اليوم، فيلزم تغليفها (T040). و`reports` تقرير المعلّم الشهري `/reports`/`/api/reports/monthly` **غير مفحوص** بميزة جامع أيضاً، فيُغلَّف للمستقلة فقط بدون المساس بحلقات الجوامع (`gate: "standalone_only"`).
2. **بوابات الميزة على مستوى الحلقة** كلها بالنمط `getMosqueIdForHalaqah → isFeatureEnabled`: `disciplineContextForHalaqah` (`lib/discipline-db.ts`)، `errorGradingContextForHalaqah` (`lib/error-grading-db.ts`)، `qrAttendanceEnabledForHalaqah` (`lib/qr-checkin-db.ts`)، `reviewTrackConfigForHalaqah` (`lib/mosque/review-tracks-db.ts`، يرجع الافتراضيات للمستقلة)، `teacherImportAccess` (`lib/mosque/enrollment-db.ts`، مفتوح للمستقلة). `getMosqueIdForHalaqah` معرَّفة **مرتين** (`lib/discipline-db.ts` و`lib/fees-db.ts`) بنفس الجسم.
3. **إعدادات الميزة** اليوم: `mosque_features.config` (review_tracks) و`mosque_settings(mosque_id,key,value)` (discipline، error_grading) — كلاهما بمفتاح أجنبي إلى `mosques` ⇒ لا يصلحان لحلقة بلا جامع. للمستقلة: `halaqah_features.config` (جدول واحد للحالة والإعداد، الدستور III).
4. **الاختبارات والشهادات**: `exam_types/exam_sessions/exam_nominations/exam_results/certificates` كلها `mosque_id NOT NULL REFERENCES mosques` **[فرق]** (لا مسار آمن بلا `DROP NOT NULL` المرفوض) ⇒ جداول موازية صغيرة للمستقلة (§data-model §E).
5. **التسجيل العام** اليوم: `/j/[mosqueId]` برقم الجامع التسلسلي + `POST /api/register` + جدول `mosque_registrations` (يربط بـ`mosque_id` ويوزّع). للمستقلة: **رمز غير قابل للتخمين** `halaqahs.public_registration_code` (لا رقم الحلقة) + جدول طلبات خاص.
6. **المعلّم المساعد**: `joinHalaqahAsAssistant` ينشئ `teachers` بدور `assistant` وعضوية هوية بدور `assistant`؛ دوره يُقرأ من `teachers` في كل طلب (`findTeacherById` داخل `currentTeacher`) ⇒ **التخفيض/الترقية تسري عند الطلب التالي** بلا إعادة دخول، وإبطال الجلسات بزيادة `session_version`.
7. **الدور مخزَّن مرتين**: `teachers.role` و`memberships.role` (`CHECK role IN (..., 'supervisor','assistant', ...)`، المفتاح الفريد `(legacy_kind, legacy_id, role, student_id)`). تحديث الاثنين في ترانزاكشن واحدة (FR-077).
8. **لا قيد مخطّطي** يحصر مشرفاً واحداً (تأكيد المواصفة)، و`setAssistantActive` شرطه `role='assistant'` فيستثني المشرفين كلهم (مناسب: الإيقاف للمعلّمين فقط).
9. **إجراءات «للمشرف فقط» الحالية بفحص `teacher.role !== "supervisor"`** (12 مسار): `credentials` POST، `link-code`، `parents` DELETE، `unlink-login`، `students` DELETE وPUT-فارغ، `teacher/settings` PATCH، `classmates-setting`، `invite/rotate`، `invite-colleague` GET-الرمز و`…/rotate`، `assistants/[id]`، `join-mosque`. تعمل لأي مشرف دون تعديل.
10. **[فرق — محسوم بقرار المالك 18: استثناء صريح من FR-032/SC-005]**: `POST /api/students/parent-link` (إصدار رابط ربط ولي الأمر) **بلا أي فحص دور** اليوم (أي معلّم يصدره). قرار المالك 9 يجعل «ربط أولياء الأمور» للمشرف وحده غير قابل للتفويض ⇒ معلّم الحلقة المستقلة القائم **يفقد** هذه القدرة الوحيدة (قرار المالك 18 — محسوم). في حلقات الجوامع تبقى كما هي.
11. **الأوراد**: `ward_logs` بمفتاح مركّب إلى `students` (العمود `teacher_id` = معرّف الحلقة) ⇒ ورد المعلّم الشخصي **لا** يصلح فيه (لا سجل طالب)؛ والعدّادات كلها تقرأ منه. جدول مستقل (§data-model §B).
12. **الحضور**: `attendance(halaqah_id, student_id, date TEXT, status, note, recorded_by → teachers, checkin_source TEXT, updated_at)`؛ `checkin_source='qr'` للمسح، و`recorded_by` للمعلّم. لا وسم لتسجيل الطالب العريف ⇒ عمود `recorded_by_student`.
13. **حسابات الأولياء**: `parents.email NOT NULL UNIQUE CHECK(email=lower(email))`؛ الدخول بالبريد وحده (`/api/parent-auth/login`)؛ **لا** تغيير إجباري لكلمة المرور لأي حساب؛ إقرار الخصوصية في `privacy_consents(subject_kind='parent', subject_ref)` يُسجَّل عند التسجيل الذاتي؛ `users.email` في الهوية الموحّدة يقبل `NULL` ⇒ ولي بلا بريد حقيقي ممكن بهوية بلا بريد.
14. **سجل الأمان** `logSecurityEvent` يكتب في `dev_audit_log` (لوحة المطوّر `/dev/audit` فقط؛ **لا يراه المشرف**) ⇒ المشرف يحتاج سجلاً خاصاً بحلقته (FR-027، US8 سيناريو 8): جدول `halaqah_team_events` + حدث أمان مواز بلا بيانات شخصية.
15. **التنقّل**: `lib/teacher-nav.ts` سجل خالٍ من React (`primaryItems`، `MORE_GROUPS`، `wardsTabsFor`، `ALL_TEACHER_HREFS`) و`app/(teacher)/layout.tsx` خادمي يحسب `stage` و`hasMosque` ويمرّرها عبر `TeacherNavProvider` ⇒ مكان طبيعي لحمل `access` (ميزات + صلاحيات) لإخفاء الأقسام (FR-024).
16. **«نجوم الأسبوع»** في `app/(teacher)/page.tsx` تُحسب في المتصفح من `/api/wards` (UTC، الحفظ فقط، بلا كسر تعادل)؛ الفارس يُحسب **على الخادم** (Asia/Riyadh، `lib/riyadh-date.ts`) ولا يمسّها؛ تبقى كما هي (FR-118 يطلب اتساق مقياس الحفظ لا استبدالها).
17. **الاستثناء الوحيد لمنع الإضافة بالـmosque**: `attachHalaqahToMosque` (`lib/mosque/db.ts`) هو **المسار الوحيد** الذي يضبط `halaqahs.mosque_id`، و`createHalaqahWithSupervisor` (`lib/db.ts`) المسار الوحيد الذي يُنشئ حلقة ⇒ علامة «بدأت مستقلة» تُكتب في `attachHalaqahToMosque` بجملة `UPDATE` واحدة (لا backfill).
18. **المايقريشنز** `web/netlify/database/migrations/<ts>_<name>/migration.sql` تُطبَّق بـ`scripts/migrate.mjs` (`--status`/`--apply`، كل ملف في معاملة، ترتيب معجمي). **أحدث اسم قائم: `20261213000000_student_login_sources`** ⇒ الأسماء التالية الحرة: `20261214000000_…` و`20261214010000_…`.
19. **النشر**: الدمج إلى `main` ينشر على Vercel تلقائياً **ولا يطبّق المايقريشن** ⇒ ترتيب الإطلاق (§ترتيب الإطلاق) والتسامح في القراءة.

## Constitution Check

| المبدأ | الحكم |
|---|---|
| I القرآن والحلقة، لا تسليع | ✅ مجاني؛ «الرسوم والاشتراكات» `mosque_only`؛ لا مراسلة/واتساب للمستقلة |
| II الخصوصية والأمان | ✅ CSRF المركزي (`proxy.ts`) لكل مسار جديد، `checkRateLimit`، `guardImpersonation` على كل كتابة، الحلقة من الجلسة، أسرار بلا طباعة، `security.*` بلا بيانات شخصية، كلمات المرور scrypt ولا تُعرض بعد الإنشاء، إقرار الخصوصية مسجَّل بوقته، فارس/لوحة لا تصل للقاصر ولا ولي أمره |
| III إضافي فقط | ✅ ملفّا مايقريشن `IF NOT EXISTS`/`ADD COLUMN IF NOT EXISTS` فقط (يتحقق منه `lib/migration-additive.test.ts`)؛ لا تطبيق بلا موافقة المالك؛ الإعدادات القابلة للتخصيص في `halaqah_features.config` (JSON) بدل أعمدة |
| IV البوابات | ✅ منطق نقي + vitest؛ لا حذف اختبارات؛ `tsc`/`eslint`/`vitest`/`build` قبل الدمج (مهمة T183) |
| V الهوية البصرية | ✅ رموز «أثر» (`bg-surface`، `border-border`، `text-foreground`…) بلا ألوان صريحة؛ لقطات 1440/375 داكن وفاتح (T182). ملاحظة: نص المبدأ V ما زال يذكر أكسنت `#AD7D56` المتقادم (بعد 004 صار سماوياً) — يُذكر ولا يُعدَّل هنا (كما في 008) |
| VI طويل المدى قابل للتعديل | ✅ السجلات الثلاثة، السقوف (`MAX_SUPERVISORS`، `MAX_ARIFS`) والأوزان في موضع واحد، والتسميات (مشرف/معلّم/عريف) تُشتق من دالة واحدة |
| VII البساطة | ✅ بطاقة معلّم بمفاتيح تشغيل، العرفاء بأربع ضغطات، حساب الولي بخمس، لا خيارات لا تخص الفئة |
| سير العمل | ✅ مراحل spec-kit كاملة؛ **تنبيه**: نص الدستور يذكر «التنفيذ لـGLM» بينما قرار المالك الأحدث (ذاكرة المشروع 2026-11-08) هو **Sonnet فرعي بموجز لكل دفعة وOpus يراجع** — تتبعه الخطة ولا تعدّل نص الدستور |
| الحوكمة (د-1/د-2) | ✅ لا commit ولا push ولا مايقريشن إنتاج بلا موافقة أبوبكر الصريحة (T188، T189) |

**لا مخالفات تستلزم «تتبّع التعقيد»** إلا ما في الجدول الأخير.

## Design Decisions

| # | القرار | البديل المرفوض | السبب |
|---|---|---|---|
| D1 | تخزين الصلاحيات **متناثر**: صفوف تجاوز فقط في `halaqah_permission_grants`؛ القيمة الأساسية تُحسب من السجل (`defaultForTeacher` / `defaultForStudent`) | صف لكل (معلّم × صلاحية) مع backfill | الإضافة اللاحقة بسطر واحد (SC-007) بلا backfill؛ معلّمو الإطلاق يحتفظون بقدراتهم بلا كتابة بيانات |
| D2 | `effective = override ?? baseline`؛ المشرف يملك كل شيء ضمنياً (لا صفوف، FR-030)؛ معلّم موقوف لا يمرّ أصلاً من `currentTeacher` | فحص `deactivated` داخل authz | السلوك القائم (FR-025) |
| D3 | تخفيض مشرف ⇒ تُمسح (`DELETE`) كل تجاوزات الصلاحيات الفردية السابقة لذلك المعلّم داخل الترانزاكشن نفسها، فيبدأ **بمجموعة التدريس الافتراضية** كأي معلّم جديد (FR-075 المعدَّل، FR-082؛ قرار المالك 27) | كتابة `granted=false` لكل صلاحية (يبدأ بلا صلاحيات) | حسمه المالك 2026-12-14 (C-3)؛ المسح وقت التشغيل لا يخالف «إضافي فقط» (قيد المايقريشن) ويمنع عودة صلاحيات سابقة |
| D4 | **«بدأت مستقلة»** = `halaqahs.standalone_origin BOOLEAN DEFAULT false` تُضبط `true` داخل `attachHalaqahToMosque` (`SET mosque_id=…, standalone_origin = true WHERE mosque_id IS NULL`)؛ الحلقات المنضمة قبل الإطلاق تُعدّ حلقات جوامع (لا بيانات عن أصلها) | عمود `started_standalone` + backfill؛ استنتاج من غياب `mosque_features` | لا تعديل لصف قائم؛ المسار الوحيد للربط |
| D5 | `permissionScoped(halaqah) = mosque_id IS NULL OR standalone_origin`. حلقة الجامع الأصلية: **لا تمرّ** على الصلاحيات الفردية ويبقى سلوكها بالحرف (FR-033) بما فيه تسمية أدوارها | تطبيق الصلاحيات على الجميع | SC-005 |
| D6 | حلّال الميزة `resolveHalaqahFeature` واحد: ميزة نطاقها `standalone` فقط (فارس) ⇒ `halaqah_features` دائماً (للمستقلة والتي بدأت مستقلة)، ميزة `both` ⇒ حلقة بلا جامع: `halaqah_features` (الافتراضي «مفعّلة» للمتاح)؛ حلقة بجامع: `isFeatureEnabled(mosque_id,…)` بلا أي تغيير | تفريع في كل موضع | FR-047/048: بعد الانضمام يتولّى الجامع، وصفوف الحلقة تبقى بلا أثر |
| D7 | سقف المشرفين والعرفاء بقفل `SELECT … FROM halaqahs WHERE id=$1 FOR UPDATE` في ترانزاكشن واحدة مع العدّ والكتابة | `COUNT` ثم `UPDATE` بلا قفل | سباق الطلبات المتزامنة (SC-019/SC-022)؛ نمط 008 D2 |
| D8 | سجل الحلقة التاريخي `halaqah_team_events` (يراه المشرف) + `logSecurityEvent` المواز (يراه المطوّر) | حدث أمان وحده | المشرف لا يرى `dev_audit_log`؛ اشتراط US8-8 |
| D9 | ورد المعلّم الشخصي: جدول `teacher_ward_logs` (مقاطع المراجعة JSONB) + مسارات منفصلة؛ لا استعلام `ward_logs` يلمسه | صف طالب «وهمي»/عمود `teacher_id` على `ward_logs` | صفر تسرّب للعدّادات (SC-008)؛ المفتاح المركّب |
| D10 | حساب الولي: `parents.username` (فريد بلا حساسية حالة) + `email_is_placeholder` + بريد وهمي `<username>@parent.invalid` (النطاق `.invalid` محجوز RFC 2606) كي يبقى `email NOT NULL UNIQUE` سليماً بلا `DROP NOT NULL`؛ هوية موحّدة بـ`email = NULL` | جعل `parents.email` اختيارياً | إضافي فقط |
| D11 | إقرار الخصوصية للولي عند **أول دخول**: `login` يرجع `409 {code:"consent_required"}` **بلا كوكي** لحساب أنشأه مشرف ولا صف له في `privacy_consents`، فتعيد الواجهة الطلب مع `privacyConsent:true` فيُسجَّل الإقرار وتُضبط الجلسة | بوابة في كل مسار `/api/parent/*` | صفر تعديل على ~15 مسار ولي؛ لا يرى الولي شيئاً قبل الإقرار |
| D12 | «كلمة المرور تظهر مرة واحدة»: المشرف **يكتبها هو** فلا يرجعها الخادم أبداً؛ الواجهة تحمل القيمة في ذاكرة النافذة لبطاقة التسليم ثم تُمسح عند الإغلاق؛ الخادم يخزّن scrypt فقط (قرار 19) | توليد من الخادم وعرضه | الكلمة بقرار المالك يضعها المشرف؛ «اقترح» يولّد في المتصفح |
| D13 | إنشاء طالب بدخوله بخطوة واحدة: توسيع `upsertStudent` و`setStudentCredentials` (`lib/db.ts`) بمعامل `client?` اختياري (سابقة `createApprovedWardLog`) ودالة جديدة `createStudentWithLogin` تفتح ترانزاكشن واحدة وتحرس 007 | نسخ SQL | لا منطق موازٍ (FR-099)؛ ذرّية |
| D14 | الفارس: دالة نقية `computeKnights(rows, weights)` ⇒ `{score, hifzPages, reviewPages, activeDays}` والمقارنة (درجة ↓، أيام ↓)، تعادل تام = فرسان مشتركون؛ الحفظ في `halaqah_knights` **عند أول قراءة بعد انتهاء الفترة** (كسول وحتمي للفترة المغلقة) بـ`ON CONFLICT DO NOTHING` | cron | لا بنية جديدة؛ cron اختياري (T117) |
| D15 | حضور الطالب في اللوحة = `status IN ('present','late')` بقاعدة النسبة القائمة نفسها (`summarizeAttendance`: (حاضر+متأخر) ÷ الأيام المحسوبة، والأيام المحسوبة = يوم بصفّ مخزَّن (أي من الحالات الأربع) أو حضور ضمني (يوم فيه ورد بلا صفّ)؛ المستأذن يُحسب يوماً بلا حضور ولا غياب) مع **عدد مرات `late` منفصلاً** (قرار 31)، ولا أثر للحضور على اختيار الفارس؛ **أيام انعقاد الحلقة** = أيام فيها صف `attendance` واحد على الأقل للحلقة (FR-121)؛ انتظام التسميع = أيام فيها ورد **معتمد** ÷ أيام الانعقاد (FR-122) | اعتماد جدول الجلسات | يطابق نص FR-121؛ جدول الجلسات خارج الحاجة |
| D16 | العريف يكتب الحضور بالحالات الأربع (`present|late|excused|absent`، قرار 31) بدالة منفصلة `setAttendanceAsStudent` ومسار منفصل `/api/student/arif/attendance`: اليوم الجاري (الرياض) فقط، **ولا يطغى** على صف `recorded_by IS NOT NULL` (معلّم) ولا `checkin_source='qr'` | تعديل `/api/attendance` | عدم مسّ مسار المعلّم؛ FR-060 |
| D17 | الميزات `soon` للمستقلة تظهر بطاقة معطّلة (FR-005)؛ `deferred` (المراسلة) و`mosque_only` لا تظهر | إظهارها كلها | قرار 7 والتصنيف |
| D18 | الأدوار في الواجهة تُشتق من `roleLabelAr(role, permissionScoped)` الواحدة (مشرف/معلّم/عريف) وتبقى `assistant` داخلياً | استبدال نصوص مبعثرة | FR-081؛ حلقات الجوامع تحتفظ بتسمياتها |

## Project Structure

### Documentation (this feature)

```text
specs/009-standalone-halaqah/
├── spec.md · plan.md (هذا الملف) · research.md · data-model.md · quickstart.md · tasks.md
├── checklists/requirements.md
└── contracts/
    ├── registries-and-authz.md       # الوحدات الداخلية: السجلات، authz، الحلّال، route-policy
    ├── features-and-access-api.md    # /api/halaqah/features · /api/halaqah/access
    ├── team-api.md                   # /api/team/** (صلاحيات، ترقية/تخفيض، عرفاء، سجل)
    ├── accounts-api.md               # with-login · parent-account · parent login
    ├── personal-wards-api.md         # /api/teacher/my-wards · /api/team/personal-wards
    ├── attendance-arif-api.md        # /api/student/arif/attendance
    ├── knights-api.md                # /api/halaqah/knights · board
    ├── registration-exams-api.md     # /r/[code] · registration requests · exams/certificates
    └── route-policy.md               # مصفوفة المسارات ← القاعدة (مصدر اختبار SC-003)
```

### Source Code (repository root) — كله داخل `web/`

```text
web/
├── lib/
│   ├── halaqah-scope.ts · .test.ts            # نقي: permissionScoped، مسار الميزة، تسمية الأدوار
│   ├── halaqah-access-db.ts · .test.ts        # نطاق الحلقة + حلّال الميزات + إعداداتها (تسامح القراءة)
│   ├── mosque/features.ts                     # + حقول standalone/scope + الاشتقاقات + مدخل knights
│   ├── team/
│   │   ├── limits.ts                          # MAX_SUPERVISORS=3 · MAX_ARIFS=3 (موضع واحد)
│   │   ├── permissions.ts                     # سجل الصلاحيات (معلّم/طالب)
│   │   ├── supervisor-actions.ts              # إجراءات المشرف فقط غير القابلة للتفويض
│   │   ├── effective-permissions.ts           # نقي: baseline + override
│   │   ├── grants-db.ts                       # قراءة/كتابة التجاوزات + سقف العرفاء
│   │   ├── team-db.ts                         # قائمة الفريق، ترقية، تخفيض
│   │   ├── events-db.ts                       # halaqah_team_events + حدث الأمان المواز
│   │   ├── authz.ts                           # requirePermission · requireSupervisorAction · requireFeature
│   │   └── route-policy.ts                    # مصفوفة المسارات + اختبار المسح
│   ├── knights/{periods,score,knights-db}.ts  # فارس الأسبوع/الشهر ولوحة المتميزين
│   ├── personal-ward.ts · personal-ward-db.ts # ورد المعلّم الشخصي
│   ├── parent-accounts.ts                     # نقي: اسم الدخول، البريد الوهمي، قواعد الكلمة
│   ├── student-create-with-login-db.ts        # إنشاء طالب بدخوله بترانزاكشن
│   ├── halaqah-registration-db.ts             # الرمز العام وطلبات التسجيل
│   └── halaqah-exams-db.ts                    # الاختبارات والشهادات للمستقلة
├── app/api/
│   ├── halaqah/{access,features,knights}/…    # جديد
│   ├── team/…                                 # جديد
│   ├── student/arif/attendance/route.ts       # جديد
│   ├── students/{with-login,parent-account}/… # جديد
│   ├── teacher/my-wards/route.ts              # جديد
│   ├── public/halaqah-registration/route.ts   # جديد (بلا جلسة)
│   └── (تعديل حارس الصلاحية في ≈ 30 مساراً قائماً، انظر contracts/route-policy.md)
├── app/(teacher)/{features,team,knights,my-ward,stats,honor}/page.tsx + students/requests · (student)/student/arif · r/[code]
├── components/{team,knights,personal-ward,accounts,features}/…  # واجهات جديدة
└── netlify/database/migrations/
    ├── 20261214000000_standalone_halaqah_core/migration.sql
    └── 20261214010000_standalone_halaqah_extras/migration.sql
```

**Structure Decision**: تطبيق ويب واحد؛ كل منطق جديد في `web/lib/**` (نقي ثم `-db`)؛ كل الواجهات من سجلات (تنقل/ميزات/صلاحيات) لا قوائم مكتوبة يدوياً.

## Migrations *(تُكتب كملفات فقط — لا تُطبَّق إلا بموافقة المالك الصريحة، T189)*

| الملف | المحتوى (كله إضافي) |
|---|---|
| `20261214000000_standalone_halaqah_core` | أعمدة: `halaqahs.standalone_origin`، `attendance.recorded_by_student`، `parents.username`/`email_is_placeholder`/`created_by_teacher_id`. جداول: `halaqah_features`، `halaqah_permission_grants`، `halaqah_team_events`، `teacher_notice_dismissals`، `teacher_ward_logs`، `halaqah_knights`. فهرس فريد جزئي على `parents(lower(username))`. |
| `20261214010000_standalone_halaqah_extras` | عمود `halaqahs.public_registration_code`. جداول: `halaqah_registration_requests`، `halaqah_exam_types`، `halaqah_exam_nominations`، `halaqah_exam_results`، `halaqah_certificates`. |

الفصل في ملفين ليُطبَّق الأساس (الفريق/الميزات/الفارس/الورد) مستقلاً عن المميزات المكيَّفة إن أُجّلت (§ترتيب الإطلاق). التفاصيل الكاملة بالأعمدة والقيود في [data-model.md](./data-model.md).

## ترتيب الإطلاق (الدستور III + د-1)

1. كتابة الملفين + اختبار «إضافي فقط» (T017–T019) — بلا تطبيق.
2. اختبار على نسخة Neon معزولة تُطبَّق عليها الملفان (T185).
3. **موافقة المالك** على الـcommit (T188) ثم على **تطبيق الملفين على الإنتاج** (T189) بـ`scripts/migrate.mjs --status` ثم `--apply` — **قبل** دمج الفرع إلى `main` (الدمج ينشر تلقائياً).
4. دمج/نشر الكود (T190) ثم فحص الإنتاج بـ`curl` كل دقيقة لا أكثر (T191؛ لا استطلاع كثيف بـ`gh api`).
5. **حماية احتياطية**: قراءات الحلّالات الثلاثة (النطاق، الميزات، التجاوزات) تتسامح مع غياب الجداول/الأعمدة (try/catch ⇒ سلوك «الافتراضي = كما اليوم»)، فنشر الكود قبل المايقريشن بالخطأ لا يكسر الحلقات القائمة؛ الكتابات تفشل برسالة واضحة.

## Batches (للتنفيذ بـSonnet فرعي مع بوابة مراجعة بعد كل دفعة)

> كل دفعة 8–12 مهمة. «متوازية» = مهام الدفعة تعدّل ملفات مختلفة فلا تتعارض؛ **ملفات مشتركة** تُسنَد لمهمة واحدة (`lib/teacher-nav.ts`، `lib/db.ts`، `lib/audit-log-entry.ts`، `lib/mosque/features.ts`، `lib/attendance-db.ts`، `lib/parent-db.ts`، `app/(teacher)/page.tsx`، `app/(teacher)/layout.tsx`). تفاصيل المهام في [tasks.md](./tasks.md).

| الدفعة | المراحل | المهام | تتوازى مع | تعتمد على |
|---|---|---|---|---|
| B0 | Setup | T001–T003 | — | — |
| B1 | FND (نقي + الملفان) | T010–T019 | داخلياً كلها | B0 |
| B2 | FND (DB + authz + nav) | T020–T028 | T020/T021/T022/T025 معاً، ثم T023، ثم T024/T026/T027/T028 | B1 |
| B3 | US1 (مميزات حلقتي) | T030–T040 | داخلياً | B2 |
| B4 | US1 اختبارات | T041 | — | B3 |
| B5 | US3 إنفاذ المسارات (أ) | T050–T057 | داخلياً | B2، T036 |
| B6 | US3 إنفاذ المسارات (ب) + مركزة المشرف فقط | T058–T063 | داخلياً | B5 |
| B7 | US2 فريق الحلقة (API + تعدد المشرفين) | T064–T069 | داخلياً | B6 |
| B8 | US2 واجهة الفريق + تسميات + انحدار | T070–T076 | T070–T075 معاً (T076 بعدها) | B7 |
| B9 | US8 العرفاء | T080–T087 | T080/T084 ثم الباقي | B7 |
| B10 | US9+US10 (حسابات) — منطق | T090–T095 | T090/T092 معاً ثم T091 ثم T093–T095 | B6 |
| B11 | US9+US10 واجهة + US11 | T096–T101 | داخلياً | B10 |
| B12 | US12 فارس (منطق + API) | T110–T114 | **مع B10/B11** (ملفات جديدة بالكامل) | B2 |
| B13 | US13 لوحة المتميزين (واجهة) + خصوصية | T115–T119 | B11 | B12 |
| B14 | US4 ورد المعلّم الشخصي | T120–T127 | **مع B12** | B7 |
| B15 | US5 التسجيل العام + الإشعار | T130–T136 | **مع B16** | B8 |
| B16 | US5 إحصائيات/لوحة الشرف/تقارير | T140–T143 | **مع B15** | B8 |
| B17 | US5 الاختبارات والشهادات | T150–T156 | — | B15 |
| B18 | الميزات الخمس `soon` *(اختيارية، بموافقة المالك)* | T160–T164 | — | بعد B17 |
| B19 | US6 + US7 | T170–T174 | — | B17 |
| B20 | Polish + QA + بوابة الإنتاج | T180–T191 | T180/T181 معاً | الكل |

## Risks

| الخطر | الأثر | التخفيف |
|---|---|---|
| تصنيف «تعمل» يُخفي أن 5 ميزات مفهرسة بـ`mosque_id` وأعضاء الجامع | مشروع إضافي كبير لكل منها | `soon` + مهام تصميم اختيارية (B18)، وتأكيد المالك (`analysis` C-6) |
| تغيير حارس الصلاحية في ≈ 30 مساراً قد يكسر اختباراتها القائمة (محاكاة `@/lib/db`/`@/lib/auth` ناقصة) | فشل `vitest` | كل مهمة مسار تحدّث اختباراتها؛ وحدة `authz` تُحاكى بملف مساعد `lib/team/authz.test-utils.ts` (T024) |
| معلّم الحلقة المستقلة القائم يفقد إصدار رابط ربط الولي (قرار 9 ضد FR-032) | تغيّر قدرة | موثَّق C-1؛ يُبلَّغ المشرفون في «ما الجديد»؛ يمكن للمالك عكسه بتغيير علامة واحدة في السجل |
| إنشاء ولي بكلمة يضعها المشرف قد تكون ضعيفة | أمان | حدّ أدنى 8 أحرف + مولّد اقتراح + تجزئة scrypt + إعادة تعيين مُدقَّقة + حدّ معدّل دخول الولي القائم |
| مدخل `knights` يظهر بالخطأ لمديري الجوامع (`FEATURES` مصدرها واحد) | خرق «الجوامع كما هي» | الاشتقاق: `FEATURES` (للجامع) يستثني `scope:"standalone"`؛ اختبار يثبت بقاء الـ28 بالترتيب نفسه |
| الفارس يُحسب كسولاً فقد تتغيّر المدخلات بين نهاية الفترة وأول قراءة (ورد يُعتمد متأخراً) | أول حساب يحسم؛ بعده ثابت | موثَّق؛ cron اختياري T117 لتثبيت يومي |
| حلقة جامع قديمة كانت مستقلة قبل الإطلاق تُعدّ «حلقة جامع» | لا صلاحيات فردية لها | موثَّق D4؛ مقبول (لا بيانات تدل على أصلها) |
| اسم الولي الاصطناعي في `users`/`parents.email` قد يتسرّب لواجهة | عرض `@parent.invalid` | `email_is_placeholder` + دالة عرض واحدة `displayParentLogin` |
| نصوص «الجامع جهة التحكم» في سياسة الخصوصية لا تنطبق على الحلقة المستقلة | امتثال | T180 تعديل نص + قرار المالك: رفع `PRIVACY_POLICY_VERSION` (يستدعي إعادة موافقة الجميع) أم لا |
| `juz_progress`/`reports` غير مفحوصتين اليوم | تفعيل/إيقاف بلا أثر | T040 يغلّف للمستقلة فقط |

## Complexity Tracking

| المخالفة | لماذا | البديل الأبسط المرفوض |
|---|---|---|
| جداول موازية للاختبارات والشهادات (4 جداول) | `mosque_id NOT NULL REFERENCES mosques` يمنع الاستعمال، و`DROP NOT NULL` مخالف لقاعدة «إضافي فقط» | تعديل الجداول القائمة |
| جدولان لحالة الميزة (`mosque_features` و`halaqah_features`) | مفتاح أجنبي إلى `mosques` | إنشاء «جامع ظلّي» لكل حلقة مستقلة (يلوّث قوائم الجوامع ويخالف «الجوامع كما هي») |
| ملفا مايقريشن بدل واحد | فصل الأساس عن المميزات المكيَّفة ليُطبَّق الأساس مستقلاً إن أُجّلت | ملف واحد ضخم |
