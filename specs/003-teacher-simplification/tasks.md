---

description: "Task list — تبسيط تجربة المعلّم"
---

# Tasks: تبسيط تجربة المعلّم

**Input**: `specs/003-teacher-simplification/` (spec.md، plan.md) — **لا data-model ولا contracts** (لا تغيير في البيانات).

**Prerequisites**: الدستور `.specify/memory/constitution.md` v1.0.0. 001 مدموجة (ملف الفئة وصفحة `/record`). 002 **غير منفَّذ** — مهامه هنا مشروطة بثابت `QUEUE_ROUTE_READY`.

**Tests**: إلزامية للمنطق النقي (vitest). الواجهة بفحص يدوي موثَّق (375px، داكن/فاتح، RTL). تُكتب مهمة الاختبار قبل التنفيذ وتفشل أولاً.

## Format: `[ID] [P?] [Story] Description`

- **[P]** يمكن تنفيذها بالتوازي (ملفات مختلفة ولا اعتماد). **[Story]**: `US1`–`US5` أو `SET`/`FND`/`POL`.
- المسارات نسبة إلى `web/` ما لم تبدأ بـ`specs/`. كل مهمة ≈ ١–٣ ملفات.
- **لا مايقريشن في أي مهمة.** أي مهمة تلمس `DROP`/`DELETE`/`ALTER`/`TRUNCATE` أو `replaceStudents` أو `/api/students` **ممنوعة**.
- البوابات قبل أي دمج (من `web/`): `npx tsc --noEmit` · `npx eslint .` · `npx vitest run` · `npm run build`.
- لا تُذكر قيم `.env` ولا بيانات طلاب حقيقية في أي ملف أو اختبار أو لقطة.

---

## Phase 1: Setup (SET)

- [ ] T001 [SET] **المالك يحسم الأسئلة المفتوحة** في `specs/003-teacher-simplification/plan.md` (§ أسئلة مفتوحة): مصير «مسح البيانات»، إدراج «روابط الدعوة» بالمزيد، بيانات SEO بالترحيب، قائمة المصطلحات النهائية. **يحجب**: T017، T031، T039، T043، T044، T046.
- [ ] T002 [SET] تأكيد الخط الأساسي: من `web/` تنجح `npx tsc --noEmit` و`npx eslint .` و`npx vitest run` على الفرع قبل أي تعديل (يُسجَّل الناتج في وصف الكومت الأول).
- [ ] T003 [P] [SET] قراءة فقط: تأكيد أسماء جداول وأعمدة الحضور والأوراد (`attendance`، `ward_logs`، `students.teacher_id`، `teachers.created_at`) من `lib/attendance-db.ts` و`lib/db.ts` و`netlify/database/migrations/**` وتدوينها في تعليق أعلى `lib/onboarding-db.ts` عند إنشائه (T034). لا اتصال بقاعدة بيانات.
- [ ] T004 [P] [SET] قراءة فقط: تتبّع ما يُحذف بالتتالي (FK `ON DELETE CASCADE`) عند `DELETE FROM students WHERE teacher_id` في `replaceStudents` (`lib/db.ts`)، وتدوين النتيجة في `plan.md` §6 (جدول «ما يُحذف مع المسح»). يغذّي نص التأكيد في T032.
- [ ] T005 [P] [SET] **لقطة الأعداد قبل الإطلاق (SC-005)**: سكربت قراءة فقط خارج المستودع (أو تعليمات) ينفّذه المالك/مستخدم DB على نسخة إنتاج يعدّ لكل حلقة: عدد الطلاب والحضور والأوراد **بلا أسماء ولا معرّفات طلاب**، ويحفظ الناتج في `mind/` خارج المستودع. تُقارَن في T060.

**Checkpoint**: القرارات محسومة والخط الأساسي أخضر.

---

## Phase 2: Foundational — السجل النقي والسياق (FND)

**الهدف**: مصدر الحقيقة الواحد للقائمة والمزيد والتبويبات والعناوين. **يحجب كل القصص.**

- [ ] T006 [P] [FND] اختبار `lib/teacher-nav.test.ts`: (أ) `PRIMARY_KEYS` خمسة بالضبط وبينها `attendance` (FR-006)؛ (ب) `wardsEntryHref` و`wardsTabsFor` لكل فئة (ابتدائي/متوسط/ثانوي/جامعي/null) بحسب جدول plan §2، والطابور يظهر للجامعي **فقط** عند `queueReady`؛ (ج) `primaryKeyForPath` لكل مسار قديم وللصفحات الفرعية (`/students/invites`، `/students/import`، `/students/abc`، `/discipline/sheet`، `/cases/1`، `/exams/2`، `/join-mosque`) ولمسار مجهول ⇒ `more`، والأطول مطابقة أولاً؛ (د) **اختبار «لا مسار يضيع»**: كل عنصر في `ALL_TEACHER_HREFS` (الثمانية عشر + `/record`) يصل إليه المعلّم إما أساسياً أو تبويباً أو عنصراً بـ`MORE_GROUPS(ctx)` — لكل الفئات و`hasMosque` صح/خطأ (مع استثناء `/visits` للمستقل)؛ (هـ) مجموعة «الجامع» غائبة كلياً حين `hasMosque=false`؛ (و) `titleForPath` لكل مسار.
- [ ] T007 [FND] تنفيذ `lib/teacher-nav.ts` (بلا React): `TeacherNavCtx`، `PRIMARY_KEYS`، `ALL_TEACHER_HREFS`، `wardsEntryHref`، `wardsTabsFor`، `MORE_GROUPS`، `primaryKeyForPath`، `titleForPath`، وثابت `QUEUE_ROUTE_READY = false` (تعليق: يُقلب عند دمج 002). يستورد `profileFor` من `lib/halaqah-stage.ts`. يعتمد T006.
- [ ] T008 [P] [FND] `components/teacher-nav-context.tsx`: `TeacherNavProvider` + `useTeacherNav()` (عميل) يحمل `{ stage, hasMosque, queueReady, role }`؛ القيمة الافتراضية آمنة (`stage:null, hasMosque:false, queueReady:false`).
- [ ] T009 [P] [FND] تعديل **اختياري-الخصائص فقط** في `components/role-shell-nav.tsx`: `RoleBottomNav` يقبل `isActive?(item)` و`breakpoint?: "md" | "lg"` (افتراضي `"md"`)؛ الكلاسات حرفية ثابتة (`md:hidden`/`lg:hidden`). **لا تغيير سلوكي** للطالب وولي الأمر عند عدم تمرير الخصائص. اختبار يدوي بعد التعديل: شريط الطالب وشريط ولي الأمر كما كانا على 375px.

**Checkpoint**: `npx vitest run` أخضر؛ شريطا الطالب وولي الأمر لم يتغيّرا.

---

## Phase 3: User Story 1 — «اليوم» (Priority: P1) 🎯 MVP

**الهدف**: ثلاثة أزرار يومية بنقرة واحدة، و«من يسمّع الآن» بلا جدول، و«مسح البيانات» خارج الرئيسية — **بلا تغيير في القائمة بعد**.

**Independent Test**: معلّم جديد يفتح الرئيسية بلا شرح فيسجّل حضور اليوم بنقرة واحدة من الرئيسية.

### Tests for US1 ⚠️

- [ ] T010 [P] [US1] اختبار `lib/today-progress.test.ts`: `summarizeToday({ present, total, pendingWards })` يعطي «سجّلت حضور 8 من 12» / «لم تسجّل حضور اليوم بعد» (total>0، present=0) / «لا طلاب بعد» / «3 أوراد تنتظر اعتمادك» / «لا أوراد تنتظرك» (0)؛ أرقام عربية/لاتينية كما تفعل الواجهة الحالية؛ مدخلات غير صالحة (سالب/NaN) لا تكسر.
- [ ] T011 [P] [US1] اختبار `lib/today-pairing.test.ts`: `resolveTodayPairs` — (أ) `savedToday` موجود ⇒ يُرجَع كما هو `source:"saved"`؛ (ب) بلا جدول ⇒ `source:"instant"` وأزواج من النشطين؛ (ج) من سُجّل غائباً يُستثنى؛ (د) لا حضور مسجّل بعد ⇒ كل النشطين؛ (هـ) أقل من طالبين ⇒ `pairs:[]` و`reason:"too_few"`؛ (و) عدد فردي ⇒ واحد في `unmatched`؛ (ز) لا طالب يتكرر في زوجين.

### Implementation for US1

- [ ] T012 [P] [US1] تنفيذ `lib/today-progress.ts`. يعتمد T010.
- [ ] T013 [US1] تنفيذ `lib/today-pairing.ts` فوق `generatePairs`/`DEFAULT_SETTINGS` من `lib/pairing.ts` (بلا تعديل عليه)، وأنواع `SavedScheduleRecord` من `lib/schedule.ts`. يعتمد T011.
- [ ] T014 [US1] `components/teacher-today.tsx` (عميل): عنوان «اليوم» + تحية باسم المعلّم + **ثلاثة أزرار كبيرة** (≥56px، أيقونة + عنوان + سطر فرعي، `Link`): الحضور `/attendance`، الورد `wardsEntryHref(ctx)`، من يسمّع الآن `/pairing?today=1` (أو `/queue` للجامعي حين `queueReady`). تحتها `summarizeToday` من `GET /api/attendance` و`newCount` في `/api/wards` (مساران قائمان؛ فشلهما لا يكسر الأزرار). رموز الهوية فقط، RTL، وحالة تحميل هادئة. يعتمد T007، T008، T012.
- [ ] T015 [US1] تعديل `app/(teacher)/page.tsx`: يُرسم `TeacherToday` أولاً (بعد بطاقة البداية إن ظهرت)، ثم Hero، ثم بطاقات الإحصاء، ثم «نجوم الأسبوع» و«حلقة اليوم/القادمة»، ثم «أوراد بانتظار المراجعة» (FR-003: لا حذف). حذف «مطابقة حلقة» و«مسح البيانات» من `QuickActions` وحذف تمرير `clearAction`. **يبقى** تصدير `IslamicPattern` (يستورده `app/(student)/student/page.tsx`). يعتمد T014.
- [ ] T016 [US1] وضع «اليوم» في `app/(teacher)/pairing/page.tsx`: عند `?today=1` يجلب حضور اليوم (`GET /api/attendance`) والجدول المحفوظ (`/api/schedules` القائم) ثم يستدعي `resolveTodayPairs` تلقائياً ويعرض الأزواج بخط كبير (اسمان لكل زوج) وقائمة «بلا شريك» وزري «أعد الترتيب» و«إعدادات متقدمة» (المنزلقات القائمة)؛ ثبات الترتيب عند التحديث بـ`sessionStorage["pairs:<halaqahId>:<تاريخ الرياض>"]` مع `try/catch`؛ **بلا أي كتابة للقاعدة**. بلا `?today` تبقى الصفحة كما هي. حالة فارغة: أقل من طالبين ⇒ جملة سبب + زر «أضف طالباً» (يعتمد T013).
- [ ] T017 [US1] `components/data-reset-card.tsx` (عميل): «منطقة الخطر» — يعرض عدد الطلاب الحالي، تحذير «لا رجوع بعد المسح» (يستعمل نتيجة T004)، حقل يكتب فيه «مسح» حرفياً قبل تفعيل الزر؛ يستدعي `useStudents().clear` **نفسه** دون تغيير في الخلفية؛ يُخفى لغير المشرف وأثناء «عرض كـ». يعتمد T001.
- [ ] T018 [US1] تعديل `app/(teacher)/settings/page.tsx`: إدراج `DataResetCard` **آخر الصفحة** بعد `DataDeletionCard` بعنوان «منطقة الخطر». يعتمد T017.
- [ ] T019 [P] [US1] فحص يدوي موثَّق (يُسجَّل في وصف الدمج): (1) على 375px من الرئيسية: الحضور/الورد/من يسمّع الآن كلٌّ بنقرة واحدة؛ (2) حلقة ابتدائية ⇒ الورد يفتح `/record`؛ حلقة متوسطة/افتراضية ⇒ `/inbox`؛ (3) بلا جدول شهري ⇒ «من يسمّع الآن» يعرض أزواجاً فوراً؛ (4) لا زر «مسح البيانات» بالرئيسية؛ (5) داكن وفاتح؛ (6) RTL؛ (7) لقطات 1440 و375.

**Checkpoint**: US1 تعمل مستقلة على القائمة القديمة؛ يمكن إطلاقها وحدها.

---

## Phase 4: User Story 2 — قائمة من 5 عناصر و«المزيد» (Priority: P1)

**الهدف**: خمسة عناصر ثابتة (الجوال والحاسوب)، «المزيد» بخمس مجموعات، «الأوراد» بتبويبات على المسارات القائمة، وكل المسارات القديمة تفتح.

**Independent Test**: عدّ عناصر القائمة (≤5)، ثم فتح كل رابط من القائمة القديمة والوصول إليه من «المزيد» بنقرتين.

### Tests for US2 ⚠️

- [ ] T020 [US2] (تغطيتها في T006) تأكيد أن اختبارات `lib/teacher-nav.test.ts` الخاصة بـ«لا مسار يضيع» و«أطول مطابقة» تشمل `/record` للابتدائي و`/queue` عند `queueReady`. أضف الحالات الناقصة إن وُجدت.

### Implementation for US2

- [ ] T021 [P] [US2] `components/wards-tabs.tsx` (عميل): شريط تبويبات من `wardsTabsFor(useTeacherNav())` كروابط `Link` بتمييز نشط من `usePathname()` و`aria-current="page"`؛ شارة `NewWardBadge` على «أوراد الطلاب» و`PendingRecitationsBadge` على «التلاوات»؛ يتمرّر أفقياً بلا تمرير للصفحة على 375px؛ رموز الهوية فقط.
- [ ] T022 [P] [US2] `components/teacher-bottom-nav.tsx`: يغلّف `RoleBottomNav` بخمسة عناصر، `breakpoint="lg"` (الشريط الجانبي من `lg`)، `isActive` من `primaryKeyForPath`، وخانة «المزيد» **رابط** `/more` بشارة الرسائل. `sheetId="teacher-more-sheet"`. يعتمد T007، T009.
- [ ] T023 [US2] تعديل `app/(teacher)/layout.tsx`: حذف `NAV` و`RECORD_ITEM` والتعديل الشرطي القديم؛ قراءة `teacher` و`getHalaqahStage` و`findHalaqahMosque` (`lib/mosque/db.ts`)؛ بناء `ctx` والعناصر الخمسة (ربط الأيقونات من `components/icons`: HomeIcon، ClipboardIcon، BookIcon، UsersIcon، MenuIcon) والشارات (`NewWardBadge` على الأوراد، `MessagesBadge role="teacher"` على المزيد)؛ تمرير `items` و`bell={<NewWardBadge/>}` و`ctx` إلى `AuthGate` ولفّ الأبناء بـ`TeacherNavProvider`. يبقى `ImpersonationBannerBar`. يعتمد T007، T008.
- [ ] T024 [US2] تعديل `components/auth-gate.tsx`: (أ) `AuthGate` يستقبل `items`/`bell`؛ (ب) `Sidebar` يعرض الخمسة مباشرة بلا `GroupedNav` والتمييز النشط من `primaryKeyForPath` بدل `bestNavMatch`؛ (ج) `TopBar` يستعمل `titleForPath(pathname)` للعنوان والوصف ويأخذ شارة الجرس من `bell` بدل `nav.find("/inbox")`؛ (د) رسم `TeacherBottomNav` تحت `lg` وإضافة `pb-20 lg:pb-0` لحاوية المحتوى؛ (هـ) الدرج الجوّال يبقى (الخروج داخله) ويعرض الخمسة. **لا حذف** لـ`grouped-nav.tsx` ولا `nav-groups.ts`. يعتمد T022، T023.
- [ ] T025 [US2] `app/(teacher)/more/page.tsx` (خادمي): قراءة المعلّم والفئة والجامع ثم رسم `MORE_GROUPS(ctx)` بطاقات مجمّعة بعناوين (أيقونة + اسم + سطر وصف؛ شارة الرسائل)؛ عمود واحد على 375px وعمودان من `sm`؛ عنوان الصفحة «المزيد». يعتمد T007.
- [ ] T026 [P] [US2] إضافة `<WardsTabs/>` أعلى `app/(teacher)/inbox/page.tsx` و`app/(teacher)/recitations/page.tsx` و`app/(teacher)/record/page.tsx` (سطر واحد لكل صفحة، **بلا مساس بأجسامها**) وتغيير عنوان `/inbox` المعروض إلى «أوراد الطلاب». يعتمد T021.
- [ ] T027 [US2] رسالة «القائمة اختُصرت، وكل أقسامك تحت المزيد» لمرة واحدة: مكوّن صغير داخل `AuthGate` يقرأ/يكتب `localStorage["teacher-nav-v2-notice"]` بـ`try/catch` ويظهر فقط لمن لديهم طلاب (عبر `useStudents`)؛ زر «حسناً» يُخفيه؛ رمز الهوية، يسقط بأمان بلا تخزين.
- [ ] T028 [US2] تحديث `app/(teacher)/help/page.tsx` بما يخص القائمة فقط: نصوص «الوارد» ⇒ «أوراد الطلاب» وروابط الخطوات إلى مواضعها الجديدة (يُكمَل بقية الصفحة في T038 وT050).
- [ ] T029 [P] [US2] **اختبار فتح كل المسارات القديمة** (SC-004، FR-009): سكربت `web/scripts/check-teacher-routes.mjs` (أو قائمة يدوية موثَّقة إن تعذّر) يفتح بحساب اختباري محلي كل مسار في `ALL_TEACHER_HREFS` + `/students/import` + `/join-mosque` ويتأكد من حالة 200 وغياب خطأ الكونسول؛ لا يُنفَّذ ضد إنتاج بحساب حقيقي.
- [ ] T030 [P] [US2] فحص يدوي موثَّق: (1) 375px: خمس خانات والحضور بينها؛ الأوراد والمزيد يعملان؛ لا تمرير أفقي؛ (2) صفحة فرعية (`/exams`، `/discipline/sheet`) ⇒ خانة «المزيد» نشطة والعنوان الصحيح؛ (3) رابط مباشر `/inbox` ⇒ «الأوراد» نشط؛ (4) شارة الجرس تعمل؛ (5) لكل فئة (ابتدائي/متوسط/جامعي/افتراضي) التبويبات حسب الجدول؛ (6) 1440: الشريط الجانبي بخمسة عناصر؛ (7) داكن/فاتح وRTL؛ (8) بعد T009: شريط الطالب وولي الأمر بلا تغيير؛ (9) لقطات 1440 و375.
- [ ] T031 [US2] مراجعة المالك لصفحة «المزيد» وأسماء المجموعات (لقطة 375px) قبل دمج المرحلة. يعتمد T001.

**Checkpoint**: US1 + US2 تعملان معاً؛ كل المسارات القديمة تفتح.

---

## Phase 5: User Story 3 — بداية موجّهة (Priority: P1)

**الهدف**: شاشة بداية من ثلاث خطوات محسوبة من بيانات المعلّم، وترحيب/دخول يخاطبان المعلّم. **لا عمود جديد.**

**Independent Test**: حساب جديد فارغ يسجّل أول حضور بلا مساعدة؛ حساب قديم لا يرى الشاشة إطلاقاً.

### Tests for US3 ⚠️

- [ ] T032 [P] [US3] اختبار `lib/onboarding.test.ts`: `deriveOnboarding` — (أ) حساب بلا أي بيانات ⇒ `show:true` وخطوة 1 هي «التالية»؛ (ب) أضاف طلاباً ⇒ الخطوة 2 مكتملة وتتقدّم الثالثة؛ (ج) `hasAttendance && hasWard` ⇒ `show:false`؛ (د) حساب أُنشئ **قبل** `ONBOARDING_CUTOFF` وله طلاب بلا حضور ⇒ `show:false` (سيناريو 4)؛ (هـ) حساب قديم **بلا بيانات إطلاقاً** ⇒ `show:true`؛ (و) حساب أُنشئ بعد القطع لكن عمره >14 يوماً ⇒ `show:false`؛ (ز) `role:"assistant"` ⇒ `show:false` دائماً؛ (ح) `dismissed:true` ⇒ `show:false`؛ (ط) أوراد/حضور بلا طلاب ⇒ `hasAnyData` صح؛ (ي) `createdAt` غير صالح ⇒ لا يظهر لحساب له بيانات ولا يكسر.

### Implementation for US3

- [ ] T033 [US3] تنفيذ `lib/onboarding.ts`: `deriveOnboarding`، النوع `OnboardingFacts`، `ONBOARDING_WINDOW_DAYS = 14`، وثابت `ONBOARDING_CUTOFF` (قيمة مؤقتة صريحة التعليق: «تُضبط عند الإطلاق» — T058). يعتمد T032.
- [ ] T034 [P] [US3] `lib/onboarding-db.ts` (`server-only`): `getOnboardingFacts(halaqahId)` بثلاثة استعلامات `SELECT` فقط (`COUNT(*)` الطلاب، `EXISTS` الحضور، `EXISTS` الأوراد) + `teachers.created_at` للمعلّم الحالي؛ تعليق أعلى الملف بأسماء الأعمدة المؤكّدة (T003). اختبار بمحاكاة `db()` على نمط `lib/fees-db.test.ts` أو اختبار نصّي للاستعلامات (لا `INSERT/UPDATE/DELETE`). يعتمد T003.
- [ ] T035 [US3] `app/api/teacher/onboarding/route.ts`: `GET` فقط؛ `currentTeacher()` ⇒ 401 بلا جلسة؛ `checkRateLimit` سخي (`onboarding:${teacher.id}`)؛ الحلقة من الجلسة حصراً؛ الاستجابة `{ stage, students, hasAttendance, hasWard, createdAt, role }` بلا أسماء ولا معرّفات. اختبار مسار على نمط `app/api/teacher/wards/route.test.ts`: 401، شكل الاستجابة، عدم قبول معامل حلقة من الاستعلام. يعتمد T034.
- [ ] T036 [US3] `components/teacher-onboarding.tsx` (عميل): بطاقة بثلاث خطوات مرقّمة وعلامات ✓ وزر رئيسي واحد للخطوة التالية: (1) اختيار «مستوى الحلقة» مع سطر يشرح المعنى (يستدعي `PATCH /api/teacher/settings { stage }` القائم؛ للمشرف فقط)، (2) «أضف طلابك» `/students` (+ استيراد `/students/import` كما كان يظهر)، (3) «سجّل أول حضور» `/attendance` ثم «أول ورد» `wardsEntryHref`. زر «لاحقاً» يكتب `localStorage["teacher-onboarding-dismissed"]` بـ`try/catch`. رموز الهوية، 375px، RTL. يعتمد T033، T035.
- [ ] T037 [US3] تعديل `app/(teacher)/page.tsx`: حذف `OnboardingBanner` (وطلب `/api/teacher/mosque` منه) وعرض `TeacherOnboarding` أعلى «اليوم» حين `show`. بعد الاكتمال أو «لاحقاً» تُرسم «اليوم» العادية فقط. لا تكسر تصدير `IslamicPattern`. يعتمد T036، T015.
- [ ] T038 [US3] `app/(teacher)/help/page.tsx`: زر «أعد فتح البداية» (يمسح مفتاح التأجيل ويعيد التوجيه إلى `/`)، ويُترك التوافق مع T028. يعتمد T036.
- [ ] T039 [P] [US3] `app/welcome/page.tsx`: الزر الأبرز `CTA_PRIMARY` ⇒ «أنا معلّم — ابدأ» → `/signup`؛ «دخول المنصة» ثانوي؛ «سجّل جامعك» (`SignupCta`) يتحوّل إلى رابط نصي ثانوي في السطر السفلي مع «أنا طالب/أنا ولي أمر»؛ إعادة صياغة عنوان الهيرو والـeyebrow لمخاطبة المعلّم؛ **لا حذف** لأي رابط (`/register-mosque`، `/mosque-login`، `/student-join`، `/parent/login`) ولا لبيانات SEO إلا بقرار T001؛ تعديل مماثل لبطاقة الدعوة السفلية (السطر ~470). يعتمد T001. الصفحة ثابتة (SSG) فلا اعتماد على جلسة.
- [ ] T040 [P] [US3] `components/landing/client.tsx`: أولوية `LandingNav` ورابط الشريط العلوي للمعلّم (زر «ابدأ كمعلّم» أبرز من «تسجيل جامع») — فقط إن لزم بعد T039 دون كسر `SignupCta` (يُستعمل في مواضع أخرى).
- [ ] T041 [P] [US3] `app/login/page.tsx`: تقديم سطر «معلّم جديد؟ أنشئ حساباً» على سطر «مدير جامع؟ …»؛ روابط الجامع تبقى كلها بنص ثانوي.
- [ ] T042 [P] [US3] فحص يدوي موثَّق: (1) حساب تجربة جديد محلي فارغ ⇒ الخطوات الثلاث وخطوة واحدة مميّزة؛ (2) إضافة طالب ⇒ الخطوة 2 ✓ والخطوة التالية تتقدم؛ (3) «لاحقاً» ثم إعادة التحميل ⇒ لا تظهر؛ «أعد فتح البداية» ⇒ تظهر؛ (4) حساب قائم بطلاب وبيانات ⇒ لا تظهر أبداً؛ (5) `/join-mosque?code=…` تعمل بلا عرقلة؛ (6) ترحيب/دخول: الزر الأبرز للمعلّم على 1440 و375؛ (7) قياس الزمن من إنشاء الحساب حتى أول حضور (SC-001) على جهاز حقيقي؛ (8) داكن/فاتح وRTL.

**Checkpoint**: US1–US3 (كلها P1) جاهزة للإطلاق.

---

## Phase 6: User Story 4 — حالات فارغة ولغة بسيطة (Priority: P2)

**Independent Test**: لا كلمة ممنوعة في الواجهة الأساسية؛ كل صفحة فارغة تشرح السبب بزر واحد؛ معلّمان يشرحان القائمة بلا مساعدة.

- [ ] T043 [P] [US4] اختبار `lib/teacher-terms.test.ts` (يقرأ ملفات الواجهة الأساسية نصّياً بـ`node:fs`): غياب الكلمات الممنوعة («الوارد»، «مطابقة»، «ثنائيات»، «دراسة الحالة»، «الفئة») من النصوص **الظاهرة** في `lib/teacher-nav.ts`، `components/teacher-today.tsx`، `components/wards-tabs.tsx`، `components/teacher-onboarding.tsx`، `app/(teacher)/more/page.tsx` (تستثنى التعليقات والمسارات/المعرّفات). يعتمد T001 (القائمة النهائية).
- [ ] T044 [P] [US4] استبدال العناوين الظاهرة فقط بالقائمة المعتمدة: `app/(teacher)/pairing/page.tsx` («من يسمّع مع من»، «أزواج التسميع»)، `app/(teacher)/cases/page.tsx` («طلاب يحتاجون متابعة»)، `app/(teacher)/inbox/page.tsx`، `components/halaqah-settings.tsx` («مستوى الحلقة» بدل «الفئة» في واجهة المعلّم)، وبطاقة المستخدم في `components/auth-gate.tsx` («معلّم»/«معلّم مساعد» بدل «مشرف/مساعد مشرف»). **الأسماء الداخلية والمسارات والتعليقات ورسائل الخادم لا تتغيّر.** يعتمد T001.
- [ ] T045 [P] [US4] حالات فارغة (FR-015) بـ`Empty` من `components/ui.tsx` (جملة سبب + `action` زر واحد): الطلاب `app/(teacher)/students/page.tsx` («أضف أول طالب»)، الحضور `app/(teacher)/attendance/page.tsx` (بلا طلاب ⇒ «أضف أول طالب»)، أوراد الطلاب `app/(teacher)/inbox/page.tsx` («لا توجد أوراد تنتظرك» + سطر كيف تصل الأوراد)، «من يسمّع الآن» (T016). لا تغيير في منطق الصفحات.
- [ ] T046 [US4] مراجعة المالك لقائمة المصطلحات النهائية ونصوص الحالات الفارغة (لقطات). يعتمد T044، T045.
- [ ] T047 [P] [US4] فحص يدوي موثَّق: معلّمان على الأقل يفتحان القائمة الجديدة ويشرحان وظيفة كل عنصر بلا مساعدة (SC-006)؛ تُسجَّل ملاحظاتهما في `mind/`. الفصحى المبسّطة، لا لهجة ولا مصطلح إنجليزي ظاهر (FR-017).

**Checkpoint**: US4 تعمل مستقلة (نصوص فقط).

---

## Phase 7: User Story 5 — المعلّم المستقل لا يرى نظام الجامع (Priority: P2)

**الهدف**: كل ما يخص الجامع يظهر فقط عند `halaqah.mosque_id`. **لا مفتاح «أقسام متقدمة» (ملغى بقرار المالك).**

**Independent Test**: حساب مستقل بلا جامع لا يرى أي نص عن الجامع/المشرف في القائمة والرئيسية والإعدادات والمساعدة؛ حساب منضمّ يراها كلها.

- [ ] T048 [P] [US5] (تغطيتها في T006(هـ)) إضافة حالات `hasMosque` إلى اختبارات `lib/teacher-nav.test.ts` إن لم تكتمل: مجموعة «الجامع» و`/visits` غائبان للمستقل وحاضران للمنضمّ.
- [ ] T049 [US5] `app/(teacher)/settings/page.tsx`: قسم «الجامع» + `JoinMosqueBox` يُرسمان فقط حين `useTeacherNav().hasMosque`؛ للمستقل لا قسم ولا عنوان ولا نص. اختبار يدوي للحالتين. يعتمد T008.
- [ ] T050 [US5] `app/(teacher)/help/page.tsx`: الخطوة السادسة «انضم لجامعك» تُعرض فقط حين `hasMosque` (الصفحة خادمية ⇒ تقرأ المعلّم والجامع أو تُحوَّل لمكوّن عميل صغير يقرأ السياق). يعتمد T008.
- [ ] T051 [US5] التحقق من عدم بقاء أي تذكير بالانضمام: بحث `grep` في `app/(teacher)/**` و`components/**` (تحت واجهة المعلّم) عن «انضم لجامع»/«ما زالت مستقلة»/«زيارات المشرف» والتأكد أنها إما محذوفة أو مشروطة بـ`hasMosque`؛ تُسجَّل النتيجة في وصف الدمج. (بطاقة الرئيسية حُذفت أصلاً في T037.) **مسار `/join-mosque` وصفحة `/visits` لا يُمسّان.**
- [ ] T052 [P] [US5] فحص يدوي موثَّق: (1) حلقة مستقلة (`mosque_id` NULL): لا «زيارات المشرف» بالمزيد، لا قسم الجامع بالإعدادات، لا بطاقة انضمام بالرئيسية، لا خطوة جامع بالمساعدة؛ (2) حلقة منضمّة (حساب تجريبي محلي): كل ذلك ظاهر؛ (3) `/join-mosque?code=` و`/visits` يفتحان مباشرة؛ (4) الاختبارات والانضباط ودراسة الحالة وروابط الدعوة ظاهرة دائماً بالمزيد (FR-020).

**Checkpoint**: كل القصص تعمل.

---

## Phase 8: Polish & Cross-Cutting (POL)

- [ ] T053 [P] [POL] مراجعة إمكانية الوصول: لوحة المفاتيح (Tab على الشريط السفلي/التبويبات/«المزيد»)، `aria-current`، تباين الشارات، `prefers-reduced-motion` — كما هي اليوم (FR-023).
- [ ] T054 [P] [POL] لقطات الدمج (الدستور V) للصفحات: اليوم، المزيد، الأوراد (ابتدائي + غير ابتدائي)، البداية، الإعدادات، الترحيب — 1440 و375 × داكن وفاتح (أداة اللقطات القائمة `~/.claude/tools/shot.mjs` إن تعذّرت لوحة المتصفح).
- [ ] T055 [P] [POL] بوابة الجوال (`mobile-preview-check`): فتح الموقع المحلي فعلياً من الجوال قبل التسليم.
- [ ] T056 [POL] البوابات الأربع من `web/`: `npx tsc --noEmit`، `npx eslint .` (صفر أخطاء)، `npx vitest run`، `npm run build`.
- [ ] T057 [P] [POL] تحديث `specs/ANALYZE.md` أو ملاحظة موجزة في `specs/003-teacher-simplification/plan.md` بتصحيح افتراض المواصفة عن «الشريط السفلي» (لا وجود له للمعلّم اليوم) وبالنتائج النهائية.
- [ ] T058 [POL] **عند الإطلاق**: ضبط `ONBOARDING_CUTOFF` في `lib/onboarding.ts` على تاريخ/وقت الدمج الفعلي (ISO) ثم إعادة البوابات. (بوابة: لا تُدمج دفعة US3 بقيمة مؤقتة.)
- [ ] T059 [POL] **عند اكتمال 002**: قلب `QUEUE_ROUTE_READY` إلى `true` في `lib/teacher-nav.ts` وإضافة `<WardsTabs/>` أعلى `app/(teacher)/queue/page.tsx`، وتوصيل «من يسمّع الآن» الجامعي بـ`/queue` (T014)؛ واختبار الفئة الجامعية. **لا تُنفَّذ قبل دمج 002.**
- [ ] T060 [POL] **التحقق النهائي من سلامة البيانات (SC-005، SC-004)** — قراءة فقط: (أ) يعيد المالك/مستخدم DB تنفيذ استعلامات T005 بعد الإطلاق ويقارن لكل حلقة أعداد الطلاب والحضور والأوراد بالتي قبل (يجب التطابق التام؛ أي فرق يوقف الإطلاق ويُحقَّق فيه)؛ (ب) تنفيذ `scripts/check-teacher-routes.mjs` (T029) على نسخة الإنتاج بحساب اختباري يخصّنا فتفتح كل المسارات القديمة؛ (ج) تأكيد عدم وجود أي ملف جديد تحت `netlify/database/migrations/` في الدفعة (`git diff --stat` للمجلد فارغ).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (1)**: يبدأ فوراً. T001 يحجب مهام المصطلحات والترحيب ومراجعات المالك.
- **Foundational (2)**: بعد T002 — **يحجب كل القصص** (السجل والسياق).
- **US1 (3)** ← Foundational فقط. **US2 (4)** ← Foundational (+ ينسجم مع US1 لكن لا يتطلبها). **US3 (5)** ← Foundational + T015 (الرئيسية). **US4 (6)** ← T001 + نتائج US1/US2 (نصوصها). **US5 (7)** ← Foundational (+ T023 للمزيد).
- **Polish (8)**: بعد القصص المطلوبة. T058 قبل إطلاق US3، T059 بعد دمج 002 فقط، T060 بعد الإطلاق.

### Parallel Opportunities

- داخل Foundational: T006 ∥ T008 ∥ T009 (T007 بعد T006).
- داخل US1: T010 ∥ T011 ثم T012 ∥ T013؛ T019 في الأخير.
- داخل US2: T021 ∥ T022 ∥ T025 بعد T007؛ T026 بعد T021.
- US3: T032 ∥ T034 ∥ T039 ∥ T040 ∥ T041.
- US4: T043 ∥ T044 ∥ T045. US5: T048 ∥ T052.

### Implementation Strategy

1. **MVP = Foundational + US1** (يغيّر الانطباع الأول بلا مساس بالقائمة).
2. ثم US2 (القائمة) ثم US3 (البداية) — الثلاث P1 تُطلَق متتالية، كل دفعة قابلة لـ`git revert` منفرداً (FR-022).
3. US4 وUS5 (P2) بعدها. عدم دمج أي دفعة قبل بوابات T056 ولقطاتها T054.
4. التفويض البرمجي بحسب الدستور: كل مهمة ≈ ١–٣ ملفات؛ مراجعة وفحوصات البوابات على Claude؛ المالك وحده يحسم T001 و T031 و T046 ويُقرّ الإطلاق.

---

## Notes

- **عدد المهام: 60** (Setup 5 · Foundational 4 · US1 10 · US2 12 · US3 11 · US4 5 · US5 5 · Polish 8).
- **لا مايقريشن.** العمود الاختياري `teachers.onboarding_dismissed_at` (إن طلبه المالك لاحقاً: إضافي، قابل لـNULL، بلا افتراضي، يطبّقه المالك بنفسه) **ليس** ضمن هذه المهام.
- كل مهمة تلمس `web/` تذكر ملفاتها؛ لا تُعدَّل `lib/nav-groups.ts` ولا `components/grouped-nav.tsx` ولا `lib/bottom-nav.ts` (يبقيان لاستعمالات أخرى؛ `bottom-nav.ts` يستعمله الطالب وولي الأمر).
