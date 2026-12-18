# Research: الحلقة المستقلة

**Feature**: `009-standalone-halaqah` | **Date**: 2026-12-14

> لا بنود «NEEDS CLARIFICATION» مفتوحة. كل بند: القرار، السبب (مقيس من الكود)، البدائل. المراجع مسارات فعلية نسبة إلى `web/`. ما يحتاج المالك مذكور في §R26 وفي `analysis` (آخر `tasks.md`).

## R1. مايقريشن؟ — ملفان إضافيان، وترتيب الإطلاق

**القرار**: ملفان (`20261214000000_standalone_halaqah_core`، `20261214010000_standalone_halaqah_extras`) كلاهما `IF NOT EXISTS` فقط، يُكتبان في T017/T018 ولا يُطبَّقان إلا في T189 بموافقة المالك. يتحقق `lib/migration-additive.test.ts` (T019) أن الملفين خاليان من `DROP`/`RENAME`/`TRUNCATE`/`DELETE FROM`/`UPDATE`/`ALTER COLUMN`.

**السبب**: `mosque_features`/`mosque_settings`/جداول الاختبارات كلها بمفتاح أجنبي إلى `mosques` (راجع `netlify/database/migrations/20261024000000_platform_merge_m1`, `20261031100000_discipline`, `20261031000000_exams_certificates`)، وتعديلها (`DROP NOT NULL`) مخالف لـ«إضافي فقط». الاسم التالي الحر بعد `20261213000000_student_login_sources` هو `20261214…`.

**ترتيب الإطلاق**: الدمج إلى `main` ينشر على Vercel تلقائياً ولا يطبّق المايقريشن ⇒ **المايقريشن أولاً بموافقة المالك ثم الدمج**. وكخط دفاع ثانٍ تتسامح قراءات الحلّالات الثلاثة (النطاق/الميزات/التجاوزات) مع غياب الجداول (سلوك «الافتراضي = كما اليوم»، نمط `lib/login-source-db.ts` في 007). الكتابات لا تتسامح (تفشل برسالة عربية «يلزم تحديث قاعدة البيانات»).

**البدائل**: ملف واحد (يربط تطبيق الأساس بالمميزات المكيَّفة)؛ تعديل الجداول القائمة (مرفوض)؛ «جامع ظلّي» لكل حلقة مستقلة (يلوّث قوائم الجوامع ولوحة المطوّر ويخالف قرار 1).

## R2. تعريف «الحلقة المستقلة» و«التي بدأت مستقلة»

**القرار**: `permissionScoped = mosque_id IS NULL OR standalone_origin` (D5). `standalone_origin` عمود جديد يُضبط `true` في `attachHalaqahToMosque` (`UPDATE halaqahs SET mosque_id = $m, standalone_origin = true WHERE id = $h AND mosque_id IS NULL`). يُحدَّد النطاق من صف الحلقة لحظة الطلب (FR-002) لا من الجلسة.

**السبب**: `createHalaqahWithSupervisor` وحده ينشئ حلقة (دائماً بلا جامع) و`attachHalaqahToMosque` وحده يضبط `mosque_id` (grep `INSERT INTO halaqahs`/`SET mosque_id`) ⇒ نقطة كتابة واحدة بلا backfill. حلقات انضمت لجامع قبل الإطلاق تُعدّ حلقات جوامع (لا دليل على أصلها، ولا نخمّن).

**البدائل**: backfill `UPDATE` (مخالف لـ«لا تعديل بيانات قائمة»)، أو استنتاج من غياب تجاوزات الميزات (غير موثوق).

## R3. سجل المميزات: توسيعه لا استبداله

**القرار**: إضافة حقول إلى كل مدخل في `lib/mosque/features.ts` — `scope: "mosque" | "standalone" | "both"` (نطاق وجود المدخل)، و`standalone: { status: "ready" | "soon" | "deferred" | "mosque_only"; adapted: boolean; gate: "all" | "standalone_only" }`. المصدر `FEATURE_REGISTRY` (كل الإدخالات)؛ **`FEATURES` يبقى تصديراً مشتقاً** = ما نطاقه `mosque|both` بالترتيب نفسه (28 مدخلاً) فلا يتغير شيء عند الجوامع (`getMosqueFeatures` ولوحة المطوّر وأدوات الوكيل والدماغ والاختبارات الحالية). و`STANDALONE_FEATURES` مشتق للمستقلة. مدخل جديد `knights` نطاقه `standalone` فقط.

**الجدول المعتمد** (يعكس «تصنيف المميزات» مع قرار 15 والتسجيل الواقعي لجاهزية المكيِّفات، §R17–R19):

| المفتاح | standalone.status | ملاحظة |
|---|---|---|
| `student_import` | ready | يُغلَّف بالحلّال (T036) |
| `qr_attendance` · `review_tracks` · `error_grading` · `discipline` | ready | بوابات مستوى الحلقة (T032–T035) |
| `juz_progress` | ready · `gate: standalone_only` | غير مفحوصة اليوم (T040) |
| `reports` | ready · `gate: standalone_only` | تقرير المعلّم الشهري غير مفحوص اليوم (T040) |
| `registration` · `stats` · `exams` · `honor_board` | ready · `adapted` | مكيَّفة (B15–B17) |
| `badges` · `weekly_evaluation` · `archive` · `weekly_schedule` · `agent` | **soon** | لوحات جامع بأعضاء/مفاتيح جامع (§R19) — مهام تصميم اختيارية B18 |
| `knights` (جديد) | ready · scope `standalone` | لا يظهر لمديري الجوامع |
| `messaging` | deferred | قرار 7 |
| `halaqat` · `committees` · `families` · `permits` · `teacher_eval` · `brain` · `auto_assign` · `whatsapp` · `integrations` · `fees` · `supervisor_visits` | mosque_only | |

الدالة `standaloneFeatureCards(states)` تعرض `ready` (قابلة للتبديل) و`soon` (بطاقة معطّلة «قريباً»)، وتُخفي `deferred` و`mosque_only` (FR-005).

**البدائل**: تصدير جدول ثانٍ مكتوب يدوياً (يخالف FR-013)؛ تغيير `FEATURES` نفسه (يكسر اختبارات الجامع).

## R4. الحلّال الواحد للميزة

**القرار**: `resolveHalaqahFeature(halaqahId, key)` في `lib/halaqah-access-db.ts` (جملة واحدة تضم `halaqahs` و`halaqah_features`):
1. المفتاح غير معروف أو `standalone.status !== "ready"` ⇒ `false`.
2. نطاق المدخل `standalone` فقط ⇒ `permissionScoped ? (row?.enabled ?? true) : false`.
3. حلقة بجامع ⇒ `isFeatureEnabled(mosqueId, key)` **كما هي اليوم بلا أي تغيير**.
4. حلقة بلا جامع ⇒ `row?.enabled ?? true`.
5. حلقة بجامع ولميزة `gate: standalone_only` (التي لا تُفحص لحلقات الجوامع اليوم) ⇒ `true` (لا حجب).

البوابات القائمة تستدعيه بدل `getMosqueIdForHalaqah → isFeatureEnabled` ويبقى مسار الجامع حرفياً: في `disciplineContextForHalaqah` مثلاً يبقى `mosqueId !== null` يتبع الكود الحالي، وفرع `mosqueId === null` فقط يستدعي الحلّال ويبني السياق من `halaqah_features.config` + الافتراضيات. بهذا لا تتأثر اختبارات الجوامع.

**التخزين المؤقت**: لكل طلب فقط (`WeakMap` على كائن الاستدعاء)؛ لا تخزين عبر الطلبات (FR-007 «الطلب التالي»).

## R5. نموذج الصلاحيات (D1–D3)

- **سجل** `lib/team/permissions.ts`: كل مدخل `{ key, labelAr, descAr, group, appliesTo: ("teacher"|"student")[], defaultForTeacher, defaultForStudent, legacy, requiresFeature? }`. `legacy` = «ضمن قدرات المعلّم الحالية» (FR-014)؛ يختبر `permissions.test.ts` أن كل `legacy && appliesTo.includes("teacher")` يحقق `defaultForTeacher` (SC-005).
- **الإدخالات عند الإطلاق** (من قراءة المسارات فعلاً):

| المفتاح | appliesTo | defaultT | defaultS | legacy | requiresFeature | المسارات |
|---|---|---|---|---|---|---|
| `wards.record` تسجيل أوراد الطلاب | teacher | ✓ | — | ✓ | — | `POST /api/teacher/wards`، `GET …/roster` |
| `wards.review` اعتماد الأوراد/طلب إعادة وتقييمها | teacher | ✓ | — | ✓ | — | `PATCH /api/wards`، `/api/wards/grade`، `/api/wards/track`، `PATCH /api/recitations/[id]` |
| `attendance.record` تسجيل الحضور والغياب | teacher, student | ✓ | ✗ | ✓ | — | `PUT/POST /api/attendance`، `GET /api/attendance/qr`؛ للطالب: `/api/student/arif/attendance` |
| `students.manage` إدارة الطلاب (إضافة/تعديل/إيقاف/استرجاع/معالجة طلبات التسجيل) | teacher | ✓ | — | ✓ | — | `POST /api/students`، `POST /api/students/deleted`، `…/registration-requests` |
| `students.import` استيراد الطلاب | teacher | ✓ | — | ✓ | `student_import` | `GET/POST /api/teacher/import` |
| `followup.manage` متابعة الطلاب (حالات، خطط، انضباط، جداول) | teacher | ✓ | — | ✓ | — | `/api/cases/**`، `/api/plans/**`، `/api/schedules`، `/api/discipline/**` (الكتابة) |
| `exams.manage` الاختبارات | teacher | ✗ | — | ✗ | `exams` | `/api/exam-*` للمستقلة (المشرف هو الممتحِن، FR-043) |
| `messaging.parents` مراسلة أولياء الأمور | teacher | ✓ | — | ✗ | `messaging` | غير مسلَّم (deferred) |

- **إجراءات «للمشرف فقط»** (`lib/team/supervisor-actions.ts`) مدخل لكل منها `{ key, labelAr, legacySupervisorOnly }`: `team.permissions`، `team.manage`، `halaqah.features`، `halaqah.settings`، `halaqah.invites`، `halaqah.join_mosque`، `accounts.student_credentials`، `accounts.student_create`، `accounts.student_unlink`، `accounts.student_link_code`، `accounts.parent_create`، `accounts.parent_link` (**`legacySupervisorOnly:false`**)، `accounts.parent_unlink`، `students.delete`، `students.clear`، `wards.personal_review`، `danger_zone`. في حلقة جامع لم تبدأ مستقلة يُنفَّذ فقط ما علامته `legacySupervisorOnly:true` (السلوك الحالي بالحرف)؛ في الحلقة ذات الصلاحيات الفردية تُنفَّذ كلها.
- **الحساب**: `effectivePermissions({ kind, role, rows, registry })` نقية: مشرف ⇒ كل شيء ضمناً؛ وإلا لكل مدخل `override ?? baseline`؛ مدخل `requiresFeature` معطّلة ميزته ⇒ `false` بلا حذف قيمته (حالة الحافة).
- **التخفيض** ⇒ تُمسح كل تجاوزات ذلك المعلّم السابقة (`DELETE` داخل الترانزاكشن) فيبدأ بمجموعة التدريس الافتراضية كأي معلّم جديد (D3، قرار المالك 27 / C-3). **الترقية** ⇒ لا شيء يُكتب (المشرف يتجاوز السجل ولا أثر لتجاوزاته القديمة). وعند أي تخفيض لاحق تُمسح تجاوزاته فلا تعود له صلاحيات سحبها أو منحها سابقاً (حالة الحافة).

**البدائل**: صف لكل معلّم×صلاحية بـbackfill (يضيف بيانات ولا يدعم «سطر واحد»)؛ أعمدة منطقية على `teachers` (تعدّل جدولاً رئيسياً وتُثقل كل إضافة).

## R6. نقطة التحقق المركزية والتغطية الآلية

**القرار**: `lib/team/authz.ts`:
- `requirePermission(teacher, key): Promise<Response|null>` — يحمّل `TeacherAccess` مرة لكل طلب؛ غير ممنوح ⇒ `403 { error: "ليست لديك صلاحية «<الاسم>» — اطلبها من مشرف الحلقة", code: "PERMISSION_DENIED", permission: key }`.
- `requireSupervisorAction(teacher, actionKey)` — يحل محل `teacher.role !== "supervisor"` بنفس رسائل المسارات الحالية (يحتفظ كل مسار برسالته عبر معامل `message`) ويطبّق `legacySupervisorOnly` لحلقات الجوامع.
- `requireFeature(halaqahId, key)` — ميزة معطّلة ⇒ `403 { error: "هذه الميزة غير مفعّلة", code: "FEATURE_DISABLED" }` للمسارات الجديدة؛ المسارات القائمة تحتفظ برمزها (404) كي لا تنكسر واجهاتها.
- `requireStudentPermission(student, key)` للعريف.
- **التغطية**: `lib/team/route-policy.ts` يصدّر `ROUTE_POLICY: Record<"METHOD /api/path", Rule>` حيث `Rule` ∈ `open` (قراءة/ذاتي) | `{perm}` | `{supervisor}` | `{feature}` | `public` | `external-secret` | `student` | `parent` | `mosque` | `dev`. اختبار يمسح `app/api/**/route.ts` ويفشل إن غاب مسار يستورد `currentTeacher` أو `currentStudent` عن المصفوفة، أو إن صنّف المسارُ نفسه `{perm}` ولم يكن ملفه يستدعي `requirePermission` بالمفتاح نفسه (مسح نصي). هذا يحقق SC-003 دون قائمة مبعثرة.

**البدائل**: ديكوريتر/ميدلوير على كل المسارات (Next لا يوفّر ميدلوير لكل مسار بلا `proxy.ts`، وهو يعمل قبل قراءة الجلسة)؛ الإبقاء على الفحوص اليدوية (يخالف FR-015).

## R7. تعدد المشرفين (FR-071–080)

**القرار** (`lib/team/team-db.ts`): `promoteToSupervisor(halaqahId, actorId, targetId)` و`demoteSupervisor(halaqahId, actorId, targetId)` في ترانزاكشن واحدة بـ`pool.connect()`:
1. `SELECT id FROM halaqahs WHERE id=$1 FOR UPDATE` (يُسلسل كل الترقيات/التخفيضات/منح العرفاء، D7).
2. العدّ: `SELECT count(*) FROM teachers WHERE halaqah_id=$1 AND role='supervisor'`.
3. ترقية: يُرفض `≥ MAX_SUPERVISORS` بـ`409 { code: "SUPERVISOR_CAP", error: "وصلت الحلقة للحد الأقصى من المشرفين" }`؛ الهدف يجب `role='assistant'` بالحلقة نفسها (وغير موقوف: معلّم موقوف يُفعَّل أولاً — قرار، يُذكر في الرسالة).
4. تخفيض: يُرفض `count ≤ 1` بـ`409 { code: "LAST_SUPERVISOR", error: "لا يمكن تخفيض آخر مشرف" }` ويشمل النفس؛ يضبط `role='assistant'`، `session_version = session_version + 1`، ويمسح تجاوزات المعلّم السابقة في `halaqah_permission_grants` ليبدأ بمجموعة التدريس الافتراضية (D3).
5. تُحدَّث `memberships.role` للصف `legacy_kind='teacher' AND legacy_id=$id::text` في الترانزاكشن نفسها (FR-077).
6. بعد COMMIT: `logTeamEvent` + `logSecurityEvent` (فشلهما لا يُفشل الطلب، نمط `logSecurityEvent`).
- الإيقاف يبقى للمعلّمين (`setAssistantActive` شرطه `role='assistant'`) فلا يُوقَف مشرف (حالة الحافة).
- **العرض**: `lib/discipline-db.ts` يستعمل `LIMIT 1` لاسم المشرف (كشف الجامع) ⇒ يُرتَّب بـ`created_at` فيصير حتمياً؛ وسطر الشهادة يعرض أسماء كل المشرفين (≤ 3) بـ«، » (`supervisorNamesLine`، T075).

## R8. العرفاء وتسجيل الحضور (FR-057–070، D16)

- المنح لا يتم إلا لطالب: في الحلقة، `active AND deleted_at IS NULL`، **له حساب دخول** (`getStudentLoginState ≠ none`، FR-063)، ويُرفض الرابع (`409 ARIF_CAP`) تحت قفل الحلقة.
- `setAttendanceAsStudent(halaqahId, studentId, targetStudentId, status)`: اليوم الجاري **بتوقيت الرياض** لا يُقبل من الطلب (الخادم يحسبه)؛ الحالات المقبولة للعريف هي الأربع القائمة `ATTENDANCE_STATUSES` (حاضر/متأخر/مستأذن/غائب، قرار 31، يُتحقَّق بـ`isAttendanceStatus`)، ولا يكتب `note` (الملاحظة للمعلّم). الشرط داخل الاستعلام: لا يحدّث صفاً `recorded_by IS NOT NULL` (معلّم) ولا `checkin_source='qr'`؛ يُدرج `checkin_source='arif'` و`recorded_by_student`. قراءة العريف: قائمة الأسماء + حالة اليوم فقط (FR-060: لا جوال ولا أوراد ولا ملاحظات).
- مسار منفصل `/api/student/arif/attendance` (D16) فلا يمسّ `app/api/attendance/route.ts` (التي تحرس لـ`wards`/`discipline` أحداثاً)؛ ويُطلق حدث `attendance.recorded` وحده. **العريف لا يطلق إشعار ولي الأمر ولا سُلّم الغياب** (قرار الخطة)؛ يبقى ذلك لتسجيل المعلّم/المراجعة (يُذكر في الواجهة «بانتظار مراجعة المعلّم»). هذا يخفّف الضرر إن أخطأ طالب قاصر (الدستور II).
- التنظيف: `unlinkStudentLogin` يمسح صفوف صلاحيات الطالب (FR-064)؛ الإيقاف والحذف الناعم يُفحصان لحظة الطلب.

## R9. حساب ولي الأمر ينشئه المشرف (FR-086–095، D10–D12)

- **الاسم والبريد**: `parents.username` (جديد) للدخول؛ البريد اختياري بالواجهة. إن لم يُدخَل بريد: `email = <username>@parent.invalid` و`email_is_placeholder = true` و`users.email = NULL` (`mapParentIdentity` تقبل `email: null` بعد T092).
- **الدخول**: `/api/parent-auth/login` يقبل `identifier` (بريد أو اسم دخول؛ ما فيه `@` = بريد) مع بقاء الحقل القديم `email` عاملاً (توافق خلفي). حدود المعدّل القائمة (`checkLoginRateLimit`, `peekRateLimit` بمفتاح المعرّف المطبَّع).
- **تفرّد البريد**: بريد موجود ⇒ لا حساب مكرَّر؛ الواجهة تعرض «ربط الحساب الموجود» بدون كشف الاسم/البيانات (الرد `{ exists: true }` فقط)، والربط يتم بـ`parent_children` مباشرة بعد تأكيد المشرف دون كشف الهوية.
- **الكلمة**: المشرف يضعها (≥ 8 أحرف)، `hashPassword` (scrypt القائم)، لا تُعاد في الرد، لا تُسجَّل في أي سجل. الواجهة تعرض «بطاقة تسليم» من الذاكرة مرة واحدة وتمسحها عند الإغلاق؛ زر «اقترح» يولّد كلمة عشوائية في المتصفح (`crypto.getRandomValues`).
- **أول دخول**: D11 — `409 consent_required` بلا كوكي ثم إعادة بإقرار؛ لا إجبار على تغيير الكلمة (قرار 19)، و`/api/parent-auth/change-password` القائم يخدم التغيير الاختياري (يتحقق من الكلمة الحالية).
- **إعادة التعيين** (FR-091): `session_version + 1` للولي (يُسقط جلساته) وكلمة جديدة بنفس القواعد؛ للمشرف فقط وللولي الذي **ربطه** ابن من حلقته (فحص `parent_children.halaqah_id = الحلقة`).
- **الحذف**: حذف الطالب لا يحذف حساب الولي (`parent_children` يُحذف بـCASCADE للابن وحده).

## R10. إنشاء طالب بدخوله بخطوة (FR-096–100، D13)

`createStudentWithLogin(halaqahId, student, username, passwordHash)` يفتح ترانزاكشن واحدة: `upsertStudent(…, client)` ثم `setStudentCredentials(…, client)` (يُوسَّعان بمعامل `client?` اختياري بلا تغيير سلوكهما الافتراضي) بعد حراسة 007: `usernameTakenByOther` و`canSetCredentials` (طالب جديد ⇒ دائماً «none»). بعد COMMIT: `recordLoginSource(…,"teacher")` متسامح. المسار `POST /api/students/with-login` للمشرف فقط (`accounts.student_create`)، و`guardImpersonation`، وحدّ معدّل. الأسماء تُصغَّر وتُحوَّل أرقامها اللاتينية كما في `credentials`.

## R11. روابط الدعوة (FR-101–104)

لا تغيير بنيوي: رمز واحد لكل نوع أصلاً (`halaqahs.invite_code` / `teacher_invite_code`)، والتجديد للمشرف فقط (`invite/rotate`، `invite-colleague/rotate`)، والانضمام برمز المعلّمين ينشئ `assistant` ⇒ **يحصل تلقائياً على مجموعة التدريس** (لا صفوف) وهذا بالضبط FR-102. العمل: اختبارات (SC-027) + نص الواجهة + تأكيد أن المعلّم لا يرى الرمز (قائم).

## R12. فارس الأسبوع والشهر ولوحة المتميزين (FR-110–127)

- **الفترات** (`lib/knights/periods.ts`): أسبوع الأحد–السبت وشهر ميلادي كاملان بتقويم **الرياض** (`riyadhTodayISO`)، نصوص `YYYY-MM-DD` بالحساب النقي على التاريخ (بلا `Date` محلي). الفترة «مغلقة» حين `period_end < today`.
- **المدخلات** (استعلام مجمَّع واحد): لكل طالب فعّال غير محذوف: مجموع صفحات الحفظ والمراجعة **المعتمدة** في الفترة. الصفحات: `hifz_to - hifz_from + 1`؛ المراجعة: مجموع مقاطع `ward_review_segments (to_page - from_page + 1)` إن وُجدت وإلا `review_to - review_from + 1` (تطابق `rowToWard`)، مع أيام الورد المعتمد (`COUNT(DISTINCT date)`).
- **الدرجة**: `hifz_pages × w.hifz + review_pages × w.review`، `DEFAULT_KNIGHT_WEIGHTS = {1,1}` في موضع واحد؛ تجاوز اختياري بالحلقة `halaqah_features.config.weights` للمفتاح `knights`.
- **الترتيب**: الدرجة تنازلياً، ثم `active_days` تنازلياً، وتعادل تام = **مشتركون** (لا أسماء ولا عشوائية). لا ورد معتمد ⇒ لا فارس.
- **الحفظ**: عند قراءة الصفحة الرئيسية/اللوحة يستدعي الخادم `ensureClosedKnights(halaqahId, today)` فيحسب آخر أسبوع وآخر شهر مغلقَين لم يُسجَّلا ويكتبهما `ON CONFLICT DO NOTHING` (حتمي لنفس المدخلات). ليس cron (اختياري T117).
- **اللوحة**: `computeBoard(rows, attendanceDays, weights)`: لكل طالب الدرجة، `attendanceRate = (حاضر+متأخر) ÷ الأيام المحسوبة للطالب` بقاعدة `summarizeAttendance` القائمة (الأيام المحسوبة = يوم بصفّ مخزَّن (أي من الحالات الأربع) أو حضور ضمني (يوم فيه ورد بلا صفّ)؛ المستأذن يُحسب يوماً بلا حضور ولا غياب) و`lateCount` منفصل (قرار 31)، `recitationRegularity = approvedDays / classDays`، حيث `classDays` = أيام فيها صف حضور للحلقة؛ `classDays = 0` ⇒ `null` («لا بيانات») لا صفر (FR-123). فرز بأي عمود في الواجهة.
- **الخصوصية**: مسارات `/api/halaqah/knights*` للمعلّم فقط (مشرف أو معلّم، FR-119)؛ لا مسار طالب/ولي أمر؛ واختبار ساكن يثبت أن أي ملف تحت `app/api/student|parent|v1|webhooks` لا يستورد `lib/knights/*`.
- **لماذا لا نعدّل «نجوم الأسبوع»**: تُحسب بالمتصفح من `/api/wards` وتعرض الحفظ وحده؛ تبقى كما هي، والفارس بطاقة جديدة بجانبها (FR-118: الحفظ جزء من الدرجة).

## R13. الورد الشخصي (FR-035–042، D9)

- الإدخال بنفس تحليل نموذج المعلّم (`lib/ward-log-body.ts`: `parseRange`، `parseReviewBody`، `wardDateError`، `wholeSurahRange`)؛ مكوّن `components/teacher-ward-form.tsx` يُعاد استعماله بوضع «وردي» (بلا اختيار طالب).
- **الصلاحية**: كل معلّم نشط في حلقة ذات صلاحيات فردية لورده (بلا صلاحية ممنوحة، FR-042). المشرف خارج النطاق (افتراض). الإيقاف يمنع (`currentTeacher` يرفض الموقوف).
- **متابعة المشرف** `/api/team/personal-wards`: يرى الأوراد بالاسم والتاريخ والحالة، ويعتمد/يطلب إعادة بملاحظة (إلزامية عند الإعادة كما `setWardLogStatus`). لا إشعار ولي أمر ولا webhook (FR-041).
- بعد الانضمام لجامع: تبقى الحلقة ذات صلاحيات فردية فيبقى الورد والمتابعة.

## R14. الإشعار «مرة واحدة» (FR-108)

`teacher_notice_dismissals(teacher_id, notice_key)`؛ `GET/POST /api/teacher/notices`؛ شريط في `app/(teacher)/layout.tsx` للمشرف فقط حين: الحلقة `permissionScoped` وغير منضمة لجامع، وميزة `registration` مفعّلة، ولم يُغلَق. زرّان: «أغلق التسجيل العام» (يعطّل الميزة) و«مراجعة المميزات».

## R15. التسجيل العام (FR-045/046/106/107/109)

`public_registration_code` يُولَّد كسولاً (≥ 10 محارف `base64url`)؛ الصفحة `app/r/[code]/page.tsx` تعرض اسم الحلقة فقط؛ `POST /api/public/halaqah-registration` بحدّ `checkRateLimit("halaqah-register:<ip>", 20, 3600)` (قيمة الجامع نفسها `MAX_PER_HOUR`)، ويحتاج `privacyConsent:true` (`hasPrivacyConsent`) ويخزّن `consent_at`. الحلقة المنضمة لجامع: الرابط يرد «مغلق» (الجامع يتولى). الإغلاق = تعطيل ميزة `registration`؛ التجديد = رمز جديد. القبول ينشئ طالباً بالمعرّف المولَّد كما في المسارات القائمة (`upsertStudent`) داخل تحديث شرطي للطلب. عدّاد المنتظرين في `/team` والصفحة الرئيسية للمشرف.

## R16. الاختبارات والشهادات (FR-043)

المشرف ممتحِن: ترشيح (`exams.manage`، افتراضه للمشرف فقط) ← نتيجة (مسوّدة ثم نشر) ← شهادة. الجداول الموازية (data-model §ب.2). **استعمال الحساب والتحقق** بمنطق نقي موجود `lib/mosque/exams.ts` (حساب الدرجة من الأخطاء وقواعدها) يُعاد استعماله بلا تعديل؛ مسارات الطالب/الولي `GET /api/student/exams`، `/api/parent/exams` تتفرع: `mosqueId === null` ⇒ قراءة `halaqah_exam_results` (المنشورة فقط). التحقق العام `/api/verify/[code]` يبحث في الجدولين. سطر الجهة: `issuer_line = «<اسم الحلقة> — <أسماء المشرفين>»` (افتراض يؤكده المالك).

## R17. الإحصائيات ولوحة الشرف

- `stats`: `getHalaqahStats(halaqahId)` (`lib/mosque/halaqat.ts`) يعمل بحلقة واحدة أصلاً ⇒ صفحة `/stats` للمعلّم (أرقام الحلقة وحدها، FR-044) + `app/api/teacher/stats/route.ts` خلف الحلّال.
- `honor_board`: ترتيب الطلاب فقط من `getHalaqahMetrics` (`lib/metrics-db.ts`) + دوال `lib/mosque/honor-board.ts` النقية (تطبيع، ترتيب)، بلا ترتيب حلقات ولا مقاييس برامج الجامع. **ملاحظة**: «لوحة الشرف» (تفاعل/حضور/خطة) و«لوحة المتميزين» (حفظ+مراجعة) مختلفتان في المقياس؛ تتعايشان ويُستحسن أن يراجع المالك هل تُدمجان (`analysis` اقتراح LOW).

## R18. تعارض بيانات `juz_progress`/`reports`

الغطاء بمكوّن/حارس يقرأ `access.features` (خادمي) ويُخفي بطاقة شبكة الأجزاء (طالب، ولي، معلّم) وتقرير الحلقة للمستقلة فقط (`gate: standalone_only`)؛ حلقات الجوامع لا تتغير (تبقى ظاهرة دائماً). القيمة تصل لواجهتَي الطالب والولي عبر `student/nav-context` و`parent/child` (حقل `features` صغير).

## R19. لماذا خمس ميزات `soon`

`badges`/`badge_awards` (أوسمة الأعضاء والأسر)، `evaluation_criteria/evaluations` (تقييم أسر)، `activities/activity_media` (أرشيف بوسائط مفهرسة بالجامع)، `schedule_slots` (جدول جامع بروابط عامة)، والوكيل `lib/agent/**` (سياق وأدوات ومقترحات ومخزن كلها بـ`mosqueId`) — كلها `mosque_id NOT NULL REFERENCES mosques` وبعضها يعتمد `mosque_members`/`families`. «حلقة واحدة وظيفياً» صحيح لكن **ليس تقنياً كما هو** (المواصفة نفسها تقرّ بهذا في «الأدق من قرار المالك 3»). تكلفة كل واحدة مشروع صغير بجداول موازية؛ فالخطة تسجّلها `soon` وتضع لكل واحدة مهمة تصميم (T160–T164) تُفتح بموافقة المالك. الأثر على SC-028: «100% من المميزات المتاحة (`ready`) مفعّلة».

## R20. التنقّل والواجهة

`TeacherNavCtx` يكسب `access: { permissionScoped, role, features: Record<string,boolean>, permissions: Record<string,boolean> } | null`. `null` = حلقة جامع أصلية ⇒ لا تصفية (السلوك الحالي). عناصر القائمة/«المزيد»/تبويبات الأوراد تحمل `requires?: { feature?, permission?, supervisorOnly? }`، ودالة نقية واحدة `visibleFor(item, access)`. الصفحات الجديدة (`/features`، `/team`، `/knights`، `/my-ward`، `/stats`، `/honor`، `/students/requests`) تُضاف كمدخل واحد في `lib/teacher-nav.ts` + `ROUTE_TITLES` + `ALL_TEACHER_HREFS`. واجهة الطالب: مدخل «الحضور» يظهر بشرط صلاحية العريف عبر `student/nav-context`.

## R21. التسميات (FR-081)

`roleLabelAr(role, permissionScoped, plural?)` في `lib/halaqah-scope.ts`: مشرف / معلّم (للمستقلة) — وحلقة الجامع تحتفظ بتسمياتها الحالية («معلّم»/«معلّم مساعد») في `components/invite-links-section.tsx` وغيره. نصوص «مساعد» في قوائم المستقلة تُستبدل بـ«معلّم».

## R22. سجل الأمان

أحداث جديدة تُضاف **دفعة واحدة** في `lib/audit-log-entry.ts` (مهمة T023): `team.permission_change`، `team.supervisor_promote`، `team.supervisor_demote`، `halaqah.feature_change`، `account.parent_create`، `account.parent_reset`، `account.parent_link`، `account.student_create`، `registration.decision`. تفاصيلها: معرّفات وأنواع فقط (`permissionKey`، `featureKey`، `granted`، `halaqahId`، `targetId`). **تحذير**: لا مفتاح تفاصيل يطابق `/pass|secret|token|code|otp|cookie|authorization|hash/i` وإلا يُسقَط (مثلاً `reasonCode` → `reason`).

## R23. الاختبار

- **نقي**: السجلات، الحساب الفعّال، الفترات والدرجة، قواعد الحساب، التسميات.
- **DB بعميل وهمي**: أنماط `lib/db-guards.test.ts` (يفحص نص SQL: `FOR UPDATE`، شروط `WHERE`، ترتيب الاستعلامات، ROLLBACK).
- **مسارات**: مصفوفة صلاحية × إجراء (`tests/standalone/permission-matrix.test.ts`، SC-003)، وأخرى للطالب (SC-013).
- **ساكنة**: مسح المسارات (`route-policy`)، مسح أن `teacher_ward_logs`/`lib/knights` لا يُستورَدان في ملفات محظورة (SC-008/SC-031)، «إضافي فقط» للمايقريشن.
- **انحدار**: `tests/standalone/regression-legacy.test.ts` (SC-005): مقارنة قدرات معلّم قائم قبل/بعد، ومعلّم حلقة جامع.
- **يدوي**: `neon-branch-qa` على نسخة معزولة (`qa-009-…`)، الملفان مطبَّقان، حسابات بأسماء وهمية، لقطات 375/1440 داكن وفاتح.

## R24. اعتبارات الأداء

الحلّال بجملة واحدة؛ الصلاحيات بجملة واحدة لكل طلب؛ لوحة المتميزين استعلامان مجمَّعان بفهرس `idx_ward_logs_halaqah_date (teacher_id, date)` و`idx_attendance_halaqah_date` القائمَين. لا N+1.

## R25. الخصوصية والصياغة

- سياسة الخصوصية (`app/privacy/page.tsx`): فقرة «من المسؤول» تقول الجامع/الجمعية جهة تحكم ⇒ تُضاف الحلقة المستقلة ومشرفها (T180). **قرار للمالك**: رفع `PRIVACY_POLICY_VERSION` (يطلب موافقة جديدة من الجميع) أم لا؛ الخطة تفترض **عدم** الرفع حتى يقرر (لا يمس أحداً بلا حاجة).
- الولي الذي أنشأ المشرف حسابه يقرّ عند أول دخول (`recordPrivacyConsent("parent", id, ip)`).
- نص مساعدة المعلّم/الطالب/الولي (T181) يشرح: كلمة المرور تعطى لك من المشرف وتبقى لك؛ لا تتحدّث عن نسيانها لغير المشرف.

## R26. بنود المالك — **حُسمت كلها 2026-12-14** (spec.md قرارات 23–30)

1. سقف المشرفين 3، سطر الشهادة «اسم الحلقة — أسماء المشرفين»، اسم دخول الولي: **مؤكَّدة**.
2. C-1: **محسوم** بقرار المالك 18 (المشرف وحده؛ يفقده المعلّم القائم).
3. C-3: المخفَّض إلى معلّم يبدأ **بمجموعة التدريس الافتراضية** (FR-082) لا بلا صلاحيات؛ تُمسح تجاوزاته السابقة (FR-075 عُدِّل).
4. C-6: الميزات الخمس `soon` ويبقى تكييفها **خارج 009** (B18 مؤجَّلة).
5. إصدار سياسة الخصوصية: **لا رفع**.
6. التسمية: «معلّم» في واجهة المستقلة، والاسم الداخلي `assistant`؛ صُحِّحت جمل المواصفة (C-4).
