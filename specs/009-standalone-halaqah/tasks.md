# Tasks: الحلقة المستقلة

**Input**: [spec.md](./spec.md)، [plan.md](./plan.md)، [research.md](./research.md)، [data-model.md](./data-model.md)، [contracts/](./contracts/)، [quickstart.md](./quickstart.md) | **Branch**: `009-standalone-halaqah`

**الحالة**: مسودة للاعتماد. التنفيذ لا يبدأ قبل اعتماد أبوبكر للمهام وإعلانه اكتمال التأسيس وتأكيد البنود المعلّقة (T002).

**قواعد التنفيذ**: الكود لـSonnet فرعي بموجز لكل دفعة، **بوابة مراجعة (Opus) بعد كل دفعة** قبل التي تليها. لا commit ولا push بلا موافقة أبوبكر. **ملفا المايقريشن يُكتبان فقط** (T017/T018) ولا يُطبَّقان إلا على نسخة QA المعزولة (T185) وعلى الإنتاج بموافقة منفصلة (T189). لا قراءة قيم `.env`، لا اتصال بالإنتاج، أسماء وهمية في كل اختبار. الاختبارات تُكتب **قبل** التنفيذ في المنطق (الدستور IV).

`[P]` = يمكن بالتوازي (ملفات مختلفة داخل الدفعة). `[USn]` = القصة. `[OWNER]` = بيد المالك. `[NAV]` = تعدّل `lib/teacher-nav.ts` (لا مهمتا `[NAV]` في دفعة واحدة). المسارات نسبة إلى `web/`.

**ملفات مشتركة بمالك واحد لكل دفعة**: `lib/teacher-nav.ts` (T028 ثم مهام `[NAV]` منفردة)، `lib/db.ts` (T095 وحدها)، `lib/audit-log-entry.ts` (T023 وحدها)، `lib/mosque/features.ts` (T012 وحدها)، `lib/attendance-db.ts` (T080 وحدها)، `lib/parent-db.ts` (T091 وحدها)، `app/(teacher)/page.tsx` (T114 وحدها)، `app/(teacher)/layout.tsx` (T028 وT135)، `lib/mosque/db.ts` (T025 وحدها).

---

## Phase 0: Setup (B0)

- [x] T001 خط الأساس: من `web/` تنجح `npx tsc --noEmit` و`npx eslint .` و`npx vitest run` و`npm run build` على الفرع قبل أي تعديل؛ يُدوَّن الناتج في أول وصف commit. **دُوِّن في [baseline.md](./baseline.md)**: tsc 0، eslint 0 أخطاء/21 تحذيراً، vitest 250 ملفاً/3103 اختباراً، build ناجح.
- [x] T002 [OWNER] تأكيدات المالك (2026-12-14، «وافقت على كل التوصيات»؛ مسجَّلة في spec.md قرارات 23–30): (أ) سقف المشرفين 3، (ب) سطر الشهادة «اسم الحلقة — أسماء المشرفين»، (ج) اسم دخول الولي مع بقاء البريد، (د) C-1 محسوم بقرار 22، (هـ) C-3 **تغيّر**: المخفَّض يبدأ بمجموعة التدريس الافتراضية (لا بلا صلاحيات)، (و) C-6 الميزات الخمس `soon` وB18 **مؤجَّلة خارج 009**، (ز) لا رفع لإصدار الخصوصية، (ح) واجهة المستقلة «معلّم» والاسم الداخلي `assistant`.
- [x] T003 تسجيل خطة الاختبار اليدوي: اسم النسخة `qa-009-standalone` وملف الأسماء الوهمية في `quickstart.md` (لا إنشاء النسخة هنا، T185).

---

## Phase 1: Foundational (FND) — يحجب كل القصص

### B1 — منطق نقي وملفا المايقريشن (كلها متوازية)

- [x] T010 [P] `lib/team/limits.ts` + `lib/team/limits.test.ts`: `MAX_SUPERVISORS=3`، `MAX_ARIFS=3`.
- [x] T011 [P] `lib/halaqah-scope.ts` + `.test.ts`: `permissionScoped`، `featureSource`، `roleLabelAr` (FR-002، FR-081).
- [x] T012 [P] `lib/mosque/features.ts` + `lib/mosque/features.test.ts` + تحديث `tests/mosque/features.test.ts`: حقول `scope`/`standalone`، `FEATURE_REGISTRY`، `FEATURES` مشتق (28 بالترتيب نفسه)، `STANDALONE_FEATURES`، `standaloneFeatureCards`، مدخل `knights` (FR-013، FR-110).
- [x] T013 [P] `lib/team/permissions.ts` + `.test.ts`: السجل بمداخل research R5؛ اختبار `legacy ⊆ defaultForTeacher` وانطباق النوعين (FR-014، FR-058–059).
- [x] T014 [P] `lib/team/supervisor-actions.ts` + `.test.ts`: الإجراءات غير القابلة للتفويض و`isEnforcedFor` (FR-017، قرار 9).
- [x] T015 [P] `lib/team/effective-permissions.ts` + `.test.ts`: baseline+override، المشرف كل شيء، `requiresFeature`، حقن السجل (FR-019، FR-030، SC-007).
- [x] T017 `netlify/database/migrations/20261214000000_standalone_halaqah_core/migration.sql` بحسب `data-model.md` §A (ملف فقط).
- [x] T018 `netlify/database/migrations/20261214010000_standalone_halaqah_extras/migration.sql` بحسب §B (ملف فقط).
- [x] T019 [P] `lib/migration-additive.test.ts`: يقرأ الملفين ويمنع `DROP|RENAME|TRUNCATE|DELETE FROM|UPDATE|ALTER COLUMN|SET NOT NULL` ويشترط `IF NOT EXISTS` في كل `CREATE`/`ADD COLUMN`، ويتأكد أن الاسمين أحدث من `20261213000000` ويمرّان في `lib/migrations.ts` (FR-055، SC-006).

**Checkpoint B1**: مراجعة (Opus): السجلات، الملفان، لا ملف خارج المسموح.

### B2 — طبقة DB ونقطة التحقق والتنقّل

- [x] T020 [P] `lib/halaqah-access-db.ts` + `.test.ts` (عميل وهمي): `loadHalaqahScope`، `resolveHalaqahFeature`، `getHalaqahFeatureStates`، `setHalaqahFeature`، إعدادات الميزة؛ قراءة متسامحة (FR-002، FR-007–010، FR-047).
- [x] T021 [P] `lib/team/grants-db.ts` + `.test.ts`: `listGrants`، `setGrant` بقفل الحلقة وسقف العرفاء وفحوص الطالب، `clearStudentGrants`، `countArifs` (FR-057، FR-063–066، FR-083).
- [x] T022 [P] `lib/team/team-db.ts` + `.test.ts`: `listTeam`، `promoteToSupervisor`، `demoteSupervisor` بالقفل والسقف والحد الأدنى وإبطال الجلسات ومزامنة `memberships` ومسح تجاوزات المخفَّض فيبدأ بمجموعة التدريس الافتراضية (FR-071–077، FR-075 المعدَّل).
- [x] T023 `lib/team/events-db.ts` + `.test.ts` و`lib/audit-log-entry.ts` + اختبارها: أحداث الأمان الجديدة دفعة واحدة (research R22) و`logTeamEvent`/`listTeamEvents` (FR-011، FR-027، FR-067، FR-076، FR-093، SC-010).
- [x] T024 `lib/team/authz.ts` + `lib/team/authz.test-utils.ts` + `.test.ts`: `requirePermission`، `requireSupervisorAction`، `requireFeature`، `requireStudentPermission`، تخزين لكل كائن؛ حلقة جامع أصلية بلا تصفية (FR-015، FR-023، FR-033). يعتمد T020–T023.
- [x] T025 [P] `lib/mosque/db.ts` `attachHalaqahToMosque` يضبط `standalone_origin=true` في الجملة نفسها + اختبار (D4، FR-001، FR-049).
- [x] T026 `app/api/halaqah/access/route.ts` + `.test.ts` (عقد features-and-access-api). يعتمد T024.
- [x] T027 `lib/team/route-policy.ts` + `.test.ts`: المصفوفة وفق `contracts/route-policy.md` واختبار مسح المسارات (يبدأ بوضع تحذير ويصير صارماً في T062) (SC-003، SC-007).
- [x] T028 `lib/teacher-nav.ts` + `lib/teacher-nav.test.ts` + `components/teacher-nav-context.tsx` + `app/(teacher)/layout.tsx`: حقل `requires` والدالة `visibleFor` و`access` في السياق (null للجامع الأصلي) (FR-024، research R20). يعتمد T024.

**Checkpoint B2**: تمر `tsc/eslint/vitest`؛ لا مسار أو واجهة تغيّر سلوكها بعد.

---

## Phase 2: US1 — مميزات حلقتي (B3–B4)

**هدف**: المشرف يفعّل/يطفئ بنفسه. **اختبار مستقل**: بطاقة، تبديل، يختفي القسم، تبقى البيانات، حلقة أخرى لا تتأثر.

- [x] T030 [P] [US1] `app/api/halaqah/features/route.ts` + `.test.ts` (GET/PATCH بالعقد، مشرف فقط، `guardImpersonation`، حدّ معدّل، حدثا الأمان/الفريق) (FR-004–012).
- [x] T031 [P] [US1] `components/features/halaqah-features-panel.tsx` + `app/(teacher)/features/page.tsx`: بطاقات، مفاتيح، «قريباً» معطّلة، 375px، رموز «أثر» (FR-056، SC-001).
- [x] T032 [P] [US1] `lib/discipline-db.ts` `disciplineContextForHalaqah`: فرع بلا جامع عبر الحلّال وإعداد `halaqah_features.config`؛ فرع الجامع كما هو + اختبارات (FR-009).
- [x] T033 [P] [US1] `lib/error-grading-db.ts` `errorGradingContextForHalaqah` بالأسلوب نفسه + اختبارات.
- [x] T034 [P] [US1] `lib/qr-checkin-db.ts` `qrAttendanceEnabledForHalaqah` + اختبارات.
- [x] T035 [P] [US1] `lib/mosque/review-tracks-db.ts` `reviewTrackConfigForHalaqah` (بلا جامع: الإعداد من `halaqah_features` والتفعيل من الحلّال) + اختبارات.
- [x] T036 [P] [US1] `lib/mosque/enrollment-db.ts` `teacherImportAccess`: مستقلة ⇒ الحلّال (افتراضه مفعّلة) + اختبار (FR-034).
- [x] T038 [P] [US1] `components/features/feature-gate.tsx` + استعمال `access.features` لإخفاء أقسام المعلّم (انضباط، تقرير، استيراد، QR) في `app/(teacher)/more/page.tsx` و`app/(teacher)/students/import/page.tsx` و`app/(teacher)/attendance/page.tsx` (FR-024).
- [x] T039 [NAV] [US1] `lib/teacher-nav.ts`: مدخل «مميزات حلقتي» `/features` (مجموعة «الحلقة»، مشرف فقط، حلقة `permissionScoped` بلا جامع) + `ROUTE_TITLES`/`ALL_TEACHER_HREFS` + اختبارها (FR-012).
- [x] T040 [P] [US1] تغليف `juz_progress` (`components/juz-progress.tsx` وصفحات `app/(student)/student/page.tsx`، `app/(parent)/parent/page.tsx`، `app/(teacher)/students/[id]/page.tsx`) و`reports` (`app/(teacher)/reports/page.tsx`، `app/api/reports/monthly/route.ts`) بالحلّال للمستقلة فقط؛ `app/api/student/nav-context/route.ts` و`app/api/parent/child/route.ts` يضيفان `features` (research R18).

**B4**: 
- [x] T041 [US1] `tests/standalone/features-flow.test.ts`: تبديل، رفض معلّم/طالب/ولي، `soon`، حلقة جامع مرفوضة، التعطيل يحفظ البيانات، حلقة أخرى لا تتأثر، الافتراضي مفعّل لحلقة قائمة بلا صفوف (SC-001، SC-009، SC-028).

**Checkpoint**: US1 تعمل وحدها.

---

## Phase 3: US3 + US2 — إنفاذ الصلاحيات والفريق (B5–B8)

**هدف**: لا أحد يتجاوز صلاحيته، المعلّم الجديد بمجموعة التدريس، والمشرف يدير الفريق.

### B5 — إنفاذ المسارات (أ) (كلها متوازية؛ كل مهمة تحدّث اختبارات مساراتها)

- [x] T050 [P] [US3] `app/api/teacher/wards/route.ts` و`roster/route.ts`: `requirePermission("wards.record")` (FR-028).
- [x] T051 [P] [US3] `app/api/wards/route.ts` (PATCH)، `grade/route.ts`، `track/route.ts`: `wards.review` (+ميزة).
- [x] T052 [P] [US3] `app/api/attendance/route.ts` (PUT/POST) و`qr/route.ts`: `attendance.record`.
- [x] T053 [P] [US3] `app/api/students/route.ts` (POST، PUT غير الفارغ) و`deleted/route.ts` (POST): `students.manage`.
- [x] T054 [P] [US3] `app/api/teacher/import/route.ts` (+`template`): `students.import` (يعتمد T036).
- [x] T055 [P] [US3] `app/api/cases/**` و`app/api/plans/**`: `followup.manage` على الكتابة.
- [x] T056 [P] [US3] `app/api/discipline/**` و`app/api/schedules/route.ts`: `followup.manage` على الكتابة.
- [x] T057 [P] [US3] `app/api/recitations/[id]/route.ts` (PATCH): `wards.review`.

### B6 — إنفاذ المسارات (ب) ومركزة «المشرف فقط»

- [x] T058 [P] [US3] `app/api/students/{credentials,link-code,parents,unlink-login}/route.ts` و`app/api/students/route.ts` (DELETE، PUT-فارغ): استبدال `role !== "supervisor"` بـ`requireSupervisorAction` مع بقاء الرسائل (FR-015).
- [x] T059 [P] [US3] `app/api/teacher/{settings,classmates-setting,invite/rotate,invite-colleague,invite-colleague/rotate,assistants/[id],join-mosque}/route.ts`: الشيء نفسه.
- [x] T060 [P] [US3] `app/api/students/parent-link/route.ts`: `accounts.parent_link` للحلقة `permissionScoped` فقط (الجامع الأصلي كما هو) (قرار 9 + قرار المالك 18؛ استثناء صريح من FR-032).
- [x] T061 [US3] تحديث الاختبارات القائمة التي تحاكي `@/lib/auth`/`@/lib/db` (`app/api/teacher/supervisor-only.test.ts`، `app/api/students/guard.test.ts`، `app/api/attendance/route.test.ts`، `app/api/teacher/wards/route.test.ts`…) بـ`mockAuthz`.
- [x] T062 [US3] جعل اختبار `route-policy` صارماً وإكمال تصنيف كل المسارات بقراءة كل ملف (SC-003).
- [x] T063 [US3] `tests/standalone/permission-matrix.test.ts`: لكل صلاحية × كل مسار يحكمها: معلّم بلا الصلاحية `403` ومعه ينجح، ومعلّم بكل الصلاحيات يُرفض في إجراءات المشرف (SC-003، SC-018، FR-082).

### B7 — API الفريق وتعدد المشرفين

- [x] T064 [P] [US2] `app/api/team/route.ts` (GET) + اختبار.
- [x] T065 [P] [US2] `app/api/team/members/[teacherId]/permissions/route.ts` (PATCH) + اختبار (FR-019، FR-022، FR-027).
- [x] T066 [P] [US2] `app/api/team/supervisors/route.ts` (POST ترقية) + اختبار تزامن السقف (FR-071–072، SC-019).
- [x] T067 [P] [US2] `app/api/team/supervisors/[teacherId]/route.ts` (DELETE تخفيض) + اختبار (FR-074–076، SC-020).
- [x] T068 [P] [US2] `app/api/team/events/route.ts` (GET) + اختبار.
- [x] T069 [US2] اختبار انضمام معلّم برمز الدعوة: يعمل فوراً بمجموعة التدريس بلا صفوف (FR-102، SC-018) — `tests/standalone/teacher-join-default.test.ts`.

### B8 — واجهة الفريق والتسميات والانحدار

- [x] T070 [P] [US2] `components/team/team-list.tsx` + `app/(teacher)/team/page.tsx`: المشرفون/المعلّمون والحالة وعدّاد الطلبات (FR-026، FR-078).
- [x] T071 [P] [US2] `components/team/teacher-permissions-card.tsx`: مفاتيح لكل صلاحية، 5 ضغطات أو أقل (SC-002، FR-024).
- [x] T072 [P] [US2] `components/team/team-history.tsx` (سجل الفريق، FR-027).
- [x] T073 [NAV] [US2] `lib/teacher-nav.ts`: «فريق الحلقة» `/team` (مشرف فقط) + اختبارات.
- [x] T074 [P] [US2] تسميات الأدوار: `components/invite-links-section.tsx`، `components/account-menu.tsx`، `components/halaqah-settings.tsx` تستعمل `roleLabelAr` وتعرض كل المشرفين وزر الترقية/التخفيض (FR-078، FR-081).
- [x] T075 [P] [US2] `lib/discipline-db.ts` ترتيب اسم المشرف حتمياً + `lib/team/supervisor-names.ts` (`supervisorNamesLine`) (FR-043، FR-078).
- [x] T076 [US3] `tests/standalone/regression-legacy.test.ts`: قدرات معلّم قائم قبل/بعد (عدا C-1) ومعلّم/مدير جامع بلا تغيير (SC-005، FR-032–033، FR-080).

**Checkpoint**: US2+US3 تعملان وتُختبران؛ يمكن إطلاق الأساس.

---

## Phase 4: US8 — العرفاء (B9)

- [x] T080 [US8] `lib/attendance-db.ts` + اختبار: `setAttendanceAsStudent` (الحالات الأربع، قرار 31)، `listDayForStudentDuty`، وسم `recordedByStudent` في `getDayAttendanceData` (FR-060، D16).
- [x] T081 [P] [US8] `app/api/student/arif/attendance/route.ts` + `.test.ts` (عقد attendance-arif-api؛ الحالات الأربع).
- [x] T082 [P] [US8] `app/(student)/student/arif/page.tsx` (اختيار من أربع حالات: حاضر/متأخر/مستأذن/غائب) + `lib/student-nav.ts` + `app/api/student/nav-context/route.ts` (حقل `arifAttendance`) + اختبار nav (FR-068، الدستور VII).
- [x] T083 [P] [US8] `app/api/team/students/[studentId]/permissions/route.ts` + اختبار السقف المتزامن (FR-057، FR-083، SC-022).
- [x] T084 [P] [US8] `lib/student-login-unlink-db.ts`: `clearStudentGrants` داخل فكّ الدخول + تحديث اختباره (FR-064).
- [x] T085 [US8] `components/team/arif-section.tsx` وإدراجه في `app/(teacher)/team/page.tsx` (أربع ضغطات، سبب «يحتاج حساب دخول») (SC-016).
- [x] T086 [P] [US8] `app/(teacher)/attendance/page.tsx` + `lib/attendance.ts`: وسم «سجّله العريف» (FR-067).
- [x] T087 [US8] `tests/standalone/arif-matrix.test.ts`: بلا صلاحية/موقوف/محذوف/مفكوك/سحب ⇒ `403`؛ لا اعتماد ولا رؤية أوراد؛ منح المعلّم/الطالب مرفوض (SC-013–015، SC-017، FR-061–062).

---

## Phase 5: US9 + US10 — حسابات الولي والطالب (B10–B11)

### B10 — المنطق

- [x] T090 [P] [US9] `lib/parent-accounts.ts` + `.test.ts`: اسم الدخول، البريد الوهمي، قواعد الكلمة، `displayParentLogin`.
- [x] T091 [US9] `lib/parent-db.ts` + `.test.ts`: `createParentWithUsername`، `findParentByIdentifier`، `linkExistingParent`، `resetParentPassword`، `needsConsent` (FR-086–092).
- [x] T092 [P] [US9] `lib/identity-mapping.ts` و`lib/identity.ts` + اختبارات: ولي بلا بريد (`email: null`).
- [x] T093 [US9] `app/api/parent-auth/login/route.ts` + `components/parent-auth-form.tsx` + اختبارات: `identifier`، `409 consent_required` بلا كوكي (FR-089، D11).
- [x] T094 [US9] `app/api/students/parent-account/route.ts` و`reset/route.ts` و`link/route.ts` + اختبارات (FR-086–095، SC-023–024).
- [x] T095 [US10] `lib/db.ts` (`client?` لـ`upsertStudent` و`setStudentCredentials`) + `lib/student-create-with-login-db.ts` + `app/api/students/with-login/route.ts` + اختبارات (FR-096–100، D13).

### B11 — الواجهة والدعوات (US11)

- [x] T096 [P] [US10] `components/accounts/student-with-login-dialog.tsx` + زر في `app/(teacher)/students/page.tsx` (بطاقة تسليم من الذاكرة مرة واحدة) (SC-025).
- [x] T097 [P] [US9] `components/accounts/parent-account-dialog.tsx` + زر في `app/(teacher)/students/[id]/page.tsx` (إنشاء/ربط/إعادة تعيين، مولّد اقتراح في المتصفح) (SC-023).
- [x] T098 [P] [US9] `tests/standalone/accounts-audit.test.ts`: لا كلمة/اسم مستخدم/بريد في سجل الأمان أو الردود (SC-026، FR-093، FR-100).
- [x] T099 [P] [US11] `tests/standalone/invites.test.ts`: رمز واحد لكل نوع، التجديد يوقف القديم، المعلّم لا يرى رمز المعلّمين، الانضمام ⇒ معلّم بالمجموعة (FR-101–104، SC-027).
- [x] T100 [P] [US11] `components/invite-links-section.tsx` + `app/(teacher)/students/invites/page.tsx`: صياغة الأدوار والتوضيح (يتبع T074؛ لا يعمل معه في دفعة واحدة).
- [x] T101 [P] [US11] اختبار تجديد الرابطين `app/api/teacher/invite*/…test.ts` (انحدار).

---

## Phase 6: US12 + US13 — فارس الأسبوع/الشهر ولوحة المتميزين (B12–B13) *(تتوازى مع B10–B11 وB14)*

### B12 — المنطق والـAPI

- [x] T110 [P] [US12] `lib/knights/periods.ts` + `.test.ts` (أسبوع الأحد، شهر ميلادي، الرياض) (FR-111).
- [x] T111 [P] [US12] `lib/knights/score.ts` + `.test.ts`: الدرجة، كسر التعادل، مشتركون، `computeBoard` (نسبة الحضور بقاعدة `lib/attendance.ts` + `lateCount` منفصل؛ الفارس بلا أثر للحضور، قرار 31) (FR-111–113، 121–123، SC-030، SC-033).
- [x] T112 [US12] `lib/knights/knights-db.ts` + `.test.ts`: الاستعلامان المجمَّعان، `ensureClosedKnights`، السجل (FR-115، FR-124).
- [x] T113 [US12] `app/api/halaqah/knights/route.ts` و`board/route.ts` + اختبارات (عقد knights-api، FR-119، FR-125).
- [x] T114 [US12] `components/knights/knights-card.tsx` + `app/(teacher)/page.tsx`: بطاقة بجانب «نجوم الأسبوع» (FR-114).

### B13 — اللوحة والخصوصية

- [x] T115 [US13] `components/knights/board-table.tsx` + `app/(teacher)/knights/page.tsx`: محدّد أسبوع/شهر، فرز، عمود «التأخر»، بطاقات على 375px، «لا بيانات» (FR-120، FR-123، FR-126، SC-032).
- [x] T116 [NAV] [US13] `lib/teacher-nav.ts`: «لوحة المتميزين» `/knights` + اختبارات.
- [ ] T117 [US12] *(اختياري)* تثبيت يومي: استدعاء `ensureClosedKnights` للحلقات المفعّلة من `app/api/cron/student-reminder/route.ts` (فشله لا يُفشل التذكير).
- [x] T118 [US13] `tests/standalone/knights-privacy.test.ts`: مسح ساكن أن لا مسار `student|parent|v1|webhooks` يستورد `lib/knights/*`، وطلب طالب/ولي ⇒ `401/403` (FR-119، FR-127، SC-031).
- [x] T119 [US12] اختبار الأوزان: تعديلها في موضع واحد يغيّر الفترات التالية ولا يمسّ السجل (SC-033).

---

## Phase 7: US4 — ورد المعلّم الشخصي (B14) *(تتوازى مع B12)*

- [x] T120 [P] [US4] `lib/personal-ward.ts` + `.test.ts` (تحليل مدخل، انتقالات الحالة).
- [x] T121 [US4] `lib/personal-ward-db.ts` + `.test.ts` (FR-035، FR-039–040).
- [x] T122 [P] [US4] `app/api/teacher/my-wards/route.ts` + اختبار (FR-042).
- [x] T123 [P] [US4] `app/api/team/personal-wards/route.ts` + اختبار (FR-037–038، FR-053).
- [x] T124 [P] [US4] `app/(teacher)/my-ward/page.tsx` + إعادة استعمال `components/teacher-ward-form.tsx` بوضع «وردي».
- [x] T125 [P] [US4] `components/team/personal-wards-follow.tsx` وإدراجه في `app/(teacher)/team/page.tsx`.
- [x] T126 [NAV] [US4] `lib/teacher-nav.ts`: «وردي» `/my-ward` للمعلّم + اختبارات.
- [x] T127 [US4] `tests/standalone/personal-ward-isolation.test.ts`: مسح ساكن + صفر تسرّب لعدّادات الطلاب/لوحة الشرف/التقارير/واجهتي الطالب والولي/webhooks (SC-008، FR-036، FR-041).

---

## Phase 8: US5 — المميزات المكيَّفة (B15–B17)

### B15 — التسجيل العام (يتوازى مع B16)

- [x] T130 [US5] `lib/halaqah-registration-db.ts` + `.test.ts` (رمز، طلبات، قبول ذرّي) (FR-045، FR-107).
- [x] T131 [P] [US5] `app/r/[code]/page.tsx` + `app/api/public/halaqah-registration/route.ts` + اختبار (FR-046، FR-109).
- [x] T132 [P] [US5] `app/api/teacher/registration-requests/route.ts` + `app/api/halaqah/registration-link/route.ts` + اختبارات.
- [x] T133 [P] [US5] `app/(teacher)/students/requests/page.tsx` + عدّاد في `/team`.
- [x] T134 [US5] `app/api/teacher/notices/route.ts` + `lib/team/notices.ts` + اختبار (FR-108).
- [x] T135 [US5] شريط الإشعار في `app/(teacher)/layout.tsx` + `components/features/open-registration-notice.tsx` (SC-029).
- [x] T136 [US5] `tests/standalone/registration.test.ts` (إغلاق بضغطة، تكرار، لا طالب بلا قبول، معلّم بلا «إدارة الطلاب» مرفوض، تزامن) (FR-106).

### B16 — الإحصائيات ولوحة الشرف والتقارير

- [x] T140 [P] [US5] `app/api/teacher/stats/route.ts` + `app/(teacher)/stats/page.tsx` عبر `getHalaqahStats` (FR-044).
- [x] T141 [P] [US5] `app/api/teacher/honor/route.ts` + `app/(teacher)/honor/page.tsx` عبر `getHalaqahMetrics` ودوال `lib/mosque/honor-board.ts` (ترتيب طلاب فقط).
- [x] T142 [NAV] [US5] `lib/teacher-nav.ts`: `/stats` و`/honor` + اختبارات.
- [x] T143 [US5] اختبارات الثلاثة (ميزة معطّلة ⇒ مرفوضة، أرقام الحلقة فقط).

### B17 — الاختبارات والشهادات

- [x] T150 [US5] `lib/halaqah-exams-db.ts` + `.test.ts` (أنواع، ترشيح، نتيجة، نشر) (FR-043).
- [x] T151 [US5] تفريع `app/api/exam-nominations/route.ts` و`exam-results/route.ts` عند `mosqueId === null` + اختبارات.
- [x] T152 [P] [US5] `lib/halaqah-certificates.ts` + تعديل `app/api/verify/[code]/route.ts` (البحث في الجدولين) + اختبار.
- [x] T153 [P] [US5] `app/(teacher)/exams/page.tsx` وضع المستقلة (المشرف ممتحِن).
- [x] T154 [P] [US5] تفريع `app/api/student/exams/route.ts` و`app/api/parent/exams/route.ts` (المنشورة فقط) + اختبارات.
- [x] T155 [US5] سطر الجهة `issuer_line` بـ`supervisorNamesLine` (يعتمد T075؛ قرار T002-ب).
- [x] T156 [US5] `tests/standalone/exams.test.ts`.

### B18 — **مؤجَّلة (خارج 009 بقرار المالك 28، 2026-12-14)** تصميم الميزات الخمس `soon`

- [ ] T160 [OWNER] [P] ملحق تصميم `badges` للحلقة (جداول موازية، واجهة، خطر) في `research.md` §R19-أ.
- [ ] T161 [OWNER] [P] ملحق `weekly_evaluation`.
- [ ] T162 [OWNER] [P] ملحق `archive`.
- [ ] T163 [OWNER] [P] ملحق `weekly_schedule`.
- [ ] T164 [OWNER] [P] ملحق `agent`.

---

## Phase 9: US6 + US7 (B19)

- [x] T170 [US6] `tests/standalone/join-mosque.test.ts`: المميزات تتحول للجامع، الشاشة تختفي، الصلاحيات والأوراد الشخصية والعرفاء والمشرفون تبقى، العدّادات متطابقة، حلقة جامع أخرى لا تتغير (FR-047–049، FR-070، FR-079، SC-006).
- [x] T171 [P] [US6] `components/join-mosque-box.tsx` + `app/(teacher)/join-mosque/page.tsx`: توضيح الأثر قبل الانضمام.
- [x] T172 [P] [US6] `/features` و`/team` تتصرفان بعد الانضمام (شاشة الميزات مخفية، الفريق باقٍ) + اختبار واجهة.
- [x] T173 [US7] `tests/standalone/registry-extensibility.test.ts`: إضافة صلاحية وميزة تجريبيتين بحقن السجل تظهران وتُفرضان بلا تعديل موضع ثانٍ (SC-007، FR-016).
- [x] T174 [US6] اختبار «بدأت مستقلة»: `standalone_origin` يُضبط ولا يتأثر به غير الحلقة المنضمة.

---

## Phase 10: Polish وبوابة الإنتاج (B20)

- [x] T180 [P] سياسة الخصوصية `app/privacy/page.tsx`: الحلقة المستقلة ومشرفها (قرار T002-ز بشأن الإصدار).
- [x] T181 [P] نصوص المساعدة `app/(teacher)/help/page.tsx` و`app/(student)/student/help` و`app/(parent)/parent/help`: الكلمة تُعطى من المشرف وتبقى، العريف، الأدوار.
- [ ] T182 لقطات 375/1440 فاتح وداكن لكل صفحة جديدة وفحص `scrollWidth` (SC-011، الدستور V).
- [x] T183 البوابات من `web/`: `npx tsc --noEmit`، `npx eslint .`، `npx vitest run`، `npm run build` (+ سكل `nextjs-verify-gate`).
- [x] T184 `/delegate-review` على الفرق كله (مراجعة فقط؛ عرض High/Medium على أبوبكر والإصلاح بموافقته).
- [ ] T185 اختبار يدوي بسكل `neon-branch-qa` على `qa-009-standalone` (الملفان مطبَّقان عليه فقط، وجولة قبل التطبيق للتسامح) وفق `quickstart.md`.
- [ ] T186 تشغيل سيناريوهات quickstart الـ18 وتدوين النتائج.
- [ ] T187 تحديث الخزنة (`claude-to-saad.md`، ملاحظة المشروع، سكل جديد مقترح بعد موافقته، `style.md` للتصحيحات).
- [ ] T188 [OWNER-GATE] طلب موافقة أبوبكر على الـcommit (رسالة عربية).
- [ ] T189 [OWNER-GATE] **بموافقة صريحة منفصلة**: `node --experimental-strip-types scripts/migrate.mjs --status` ثم `--apply` للملفين على الإنتاج **قبل** الدمج.
- [ ] T190 [OWNER-GATE] push وPR ودمج بموافقة منفصلة (النشر تلقائي من `main`).
- [ ] T191 فحص النشر بـ`curl` كل دقيقة (لا استطلاع كثيف بـ`gh api`) وفحص دخول المعلّم والصفحات الأساسية.

---

## Dependencies & Execution Order

- B0 ← B1 ← B2 ← كل القصص. B3 تعتمد B2؛ B5 تعتمد B2 وT036؛ B6 بعد B5؛ B7 بعد B6؛ B8 بعد B7.
- B9 بعد B8 (يعدّل صفحة الفريق). B10 بعد B6. B11 بعد B10 (و T100 بعد T074).
- B12 بعد B2 (ملفات جديدة) وتتوازى مع B10/B11؛ B13 بعد B12، ومهمة `[NAV]` فيها (T116) بعد T073. B14 بعد B7 وتتوازى مع B12.
- B15 وB16 بعد B8، متوازيتان لكن T142 وT135 (`layout.tsx`/nav) لا تتزامنان مع مهام `[NAV]` أخرى. B17 بعد B15. B19 بعد B17. B20 آخر شيء.
- مهام `[NAV]`: T028، T039، T073، T116، T126، T142 — لا اثنتان في دفعة واحدة ولا بالتوازي.

## Parallel Examples

- B1: T010–T015 وT019 معاً، T017/T018 معاً.
- B5: T050–T057 معاً. B7: T064–T068 معاً. B12 مع B10 مع B14.

## Implementation Strategy

1. **MVP**: B0–B4 (US1) ثم B5–B8 (الأساس الكامل للفريق)؛ يمكن إطلاقهما مع الملف الأول فقط من المايقريشن.
2. ثم العرفاء والحسابات، ثم الفارس والورد الشخصي، ثم المكيَّفات (الملف الثاني)، ثم Polish.
3. بوابة مراجعة بعد كل دفعة، والـcommit بعد كل مرحلة بموافقة أبوبكر.

---

## Analysis (speckit-analyze، للقراءة فقط على spec.md)

### تعارضات في spec.md (لا تُغيَّر القرارات؛ للمالك)

- **C-1 (محسوم — قرار المالك 18)**: FR-032/SC-005 «صفر تغيير لمعلّمي المستقلة القائمين» ضد قرار 9/FR-017 «ربط أولياء الأمور للمشرف وحده»؛ الكود اليوم يسمح لأي معلّم بـ`POST /api/students/parent-link`. حسمه المالك: «خلها كلها على المشرف» (استثناء صريح، مسجَّل في spec.md قرار 18).
- **C-3 (محسوم — قرار المالك 27)**: كان FR-075 (المخفَّض بلا صلاحيات) ضد FR-082/US2-1؛ حسمه المالك: المخفَّض يبدأ **بمجموعة التدريس الافتراضية**، وعُدِّل FR-075 وD3 وresearch R5/R7 وdata-model وteam-api وquickstart وT022.
- **C-4 (محسوم — قرار المالك 30)**: صُحِّحت جمل المواصفة التي أفسدها استبدال نصي (قرار 11، FR-032، FR-081، المصطلحات، الكيانات): «معلّم مساعد» ← «معلّم» في واجهة المستقلة.
- **C-5 (LOW)**: قرارات الجولة الثانية 1 و4 و17 مشطوبة ومرجعها 11 و15 و21؛ FR-020 ما زال يذكر «مراسلة أولياء الأمور» ضمن الافتراضي مع تأجيلها (الخطة: مدخل مخفي).
- **C-6 (محسوم — قرار المالك 28)**: `badges/weekly_evaluation/archive/weekly_schedule/agent` تبقى `soon` للحلقة المستقلة (بياناتها مفهرسة بالجامع)، وB18 مؤجَّلة خارج 009.
- **C-7 (LOW)**: `juz_progress` و`reports` غير مفحوصتين في الكود (المواصفة تفترض أنهما مفاتيح تعمل).

### نتائج الفحص (بعد الإصلاح)

| الشدة | العدد | أُصلح في الوثائق |
|---|---|---|
| CRITICAL | 0 | — |
| HIGH | 1 | C-6 مفتوح للمالك (C-1 حُسم بقرار 18) |
| MEDIUM | 5 | 3 أُصلحت في الوثائق (عدد الأعمدة 6 في الخطة، نطاق B3 وB11 في جدول الدفعات، سطر اعتماد B13 الملتبس)، و2 للمالك (C-3، C-4) |
| LOW | 4 | أُصلح 2 (صياغة قرار العريف والترقية في research.md)، والباقي ملاحظات (C-5، C-7) |

**التغطية**: كل FR في 001–127 وSC في 001–033 مرتبط بمهمة واحدة على الأقل (انظر وسوم FR/SC في المهام). الفجوة الوحيدة المقصودة: FR-020 الشق «مراسلة أولياء الأمور» (مؤجَّل بقرار 7)، وبنود B18 (اختيارية).
