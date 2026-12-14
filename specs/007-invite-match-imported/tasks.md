---

description: "Task list — ربط الطالب المسجِّل بسجلّه المستورد"
---

# Tasks: ربط الطالب المسجِّل بسجلّه المستورد

**Input**: `specs/007-invite-match-imported/` (spec.md، plan.md، research.md، data-model.md، contracts/، quickstart.md) — بعد قرارات المالك 2026-12-13 (الجولتان الثانية والثالثة: O1–O7 محسومة).

**Prerequisites**: الدستور `.specify/memory/constitution.md` v1.0.0. **مايقريشن واحد فقط**: `20261213000000_student_login_sources` (T016) — **وافق المالك عليه (O1)**؛ يُكتب الملف ولا **يُطبَّق** في أي مهمة تنفيذية، والتطبيق على الإنتاج **بموافقة منفصلة من المالك وقت النشر** (T063)؛ وعلى نسخة QA المعزولة فقط في T058. الاستيراد (`commitImport`) والمطبِّعات (`normalizeText`، `duplicateKey`) **لا تُعدَّل**.

**Tests**: إلزامية للمنطق (الدستور IV): تُكتب مهمة الاختبار **قبل** التنفيذ وتفشل أولاً. الواجهة بفحص يدوي موثَّق (quickstart §ج).

## Format: `[ID] [P?] [Story] Description`

- **[P]** يمكن تنفيذها بالتوازي (ملفات مختلفة ولا اعتماد). **[Story]**: `US1`–`US5`؛ `SET`/`FND`/`POL` للمراحل العامة؛ **[EXT]** مهمة خارج المستودع؛ **[OWNER]** بيد المالك.
- المسارات نسبة إلى `web/` ما لم تبدأ بـ`specs/`. كل مهمة ≈ ١–٣ ملفات.
- **ممنوع** في أي مهمة: `lib/db.ts` **عدا T047 وحدها** وبعد دمج PR #7 (دالة واحدة؛ حراسة «حساب واحد» في مساري المشرف تقع في المسارين لا في `db.ts`)، ملفات `netlify/database/migrations/**` **عدا T016 وحدها**، `lib/mosque/enrollment-db.ts`، قراءة قيم `.env` أو طباعتها، اتصال بقاعدة بيانات الإنتاج، تطبيق أي مايقريشن على الإنتاج، وأي قيمة جوال/سنة/اسم حقيقية في اختبار أو لقطة.
- **تسامح غياب الجدول**: أي كود يقرأ/يكتب `student_login_sources` يكون بـtry/catch **منفصل** (لا داخل ترانزاكشن)، فغياب الجدول لا يفشل تسجيلاً ولا ربطاً (FR-028).
- البوابات قبل أي دمج (من `web/`): `npx tsc --noEmit` · `npx eslint .` · `npx vitest run` · `npm run build`.
- **بوابة النشر**: لا يُنشر 007 إلا بعد اكتمال **US1 + US2(الجانب الخادمي) + US3** معاً (حماية التخمين جزء من الميزة)، وبعد دمج PR #8 (plan §ترتيب الدمج). علامات المصدر الصريحة تحتاج T063 (تطبيق المايقريشن بموافقة المالك وقت النشر)؛ بدونه تعمل الميزة بعلامة محايدة.

---

## Phase 1: Setup (SET) — 5 مهام

- [x] T001 [SET] **قرارات المالك الثالثة مسجَّلة (2026-12-13)**: O1 المايقريشن مُوافَق عليه (التطبيق على الإنتاج بموافقة منفصلة وقت النشر: T063)، O2 اسم مستخدم لاتيني فريد لكل طالب بما فيه Google، O3+O4 سؤال «هذا رقمك أو رقم ولي أمرك؟» وحفظ الجوال في الخانة الصحيحة + حفظ سنة الميلاد والرقم الثاني، O5 صياغة الخصوصية كما صيغت (يراجعها المالك في T062)، O6 حساب واحد لكل طالب مع حراسة مساري المشرف، O7 تنسيق tasjeel (Claude ينفّذه في مستودعه بعد وصول الـAPI). لا يحجب شيئاً. **سؤال واحد متبقٍّ**: O8 — تصحيح الربط الخاطئ (plan §أسئلة مفتوحة).
- [x] T002 [SET] خط الأساس: من `web/` تنجح `npx tsc --noEmit` و`npx eslint .` و`npx vitest run` على الفرع قبل أي تعديل (يُدوَّن الناتج في وصف الكومت الأول).
- [ ] T003 [P] [SET] **حالة PR #7 و#8** (قراءة فقط، استدعاء `gh pr view` واحد لكل PR — لا استطلاع متكرر): تأكيد حالتهما وترتيب الدمج (#7 ← #8 ← 007) وتدوينه في أعلى `plan.md` §الاعتماد. **يغذّي T047 (لا يبدأ قبل دمج #7)** وT055.
- [ ] T004 [P] [SET] [EXT] **تسجيل تنسيق tasjeel-tullab (O7)**: تدوين أن **Claude هو من سيعدّل نموذج tasjeel-tullab في مستودعه** كمهمة منسَّقة منفصلة **بعد وصول واجهة هذا المستودع** (T026 على `main` أو فرع معاين)، مع عقد `specs/007-invite-match-imported/contracts/link-join.md` (جوال + `phoneOwner`، سنة، رقم ثانٍ، **اسم مستخدم لاتيني فريد**، ردّا 409/429). حتى ذلك مسار كلمة المرور يبقى على السلوك الحالي (D8).
- [ ] T005 [P] [SET] **خط أساس SC-008**: المالك ينفّذ استعلام `quickstart.md` §ب (قراءة فقط) على الإنتاج ويحفظ **العدد فقط** في الخزنة `mind/` خارج المستودع.

**Checkpoint**: القرارات محسومة، الخط الأساسي أخضر، ترتيب الدمج معروف.

---

## Phase 2: Foundational — الوحدات النقية وطبقة DB (FND) — 13 مهمة

**الهدف**: كل ما تحتاجه القصص كلها: مدخلات، مطابقة الاسم، قرار المطابقة (المرساة)، سجل الأمان، تحميل المرشّحين والربط الذرّي وحفظ الجوال، وطبقة مصدر الدخول المتسامحة. **يحجب كل القصص.**

- [x] T006 [P] [FND] اختبار `lib/invite-match-input.test.ts` (يفشل أولاً): الجوال إلزامي؛ **`phoneOwner` إلزامي ∈ {student, parent} (غائب/غير ذلك ⇒ خطأ عام)**؛ أرقام عربية/فارسية ⇒ لاتينية؛ حدود 7 و15 رقماً؛ `+966` وصفر بادئ ⇒ المفتاح نفسه؛ **المُخرَج يحمل `phoneKey` و`phoneDigits` و`phoneOwner` و`secondPhoneDigits` (للحفظ)**؛ **`parseUsername`: `^[a-z0-9._-]{3,40}$` بعد تحويل الأرقام العربية؛ الحروف الكبيرة/العربية/المسافات/الطول ⇒ خطأ اسم المستخدم**؛ الجوال الثاني فارغ/مطابق للأول ⇒ `null`؛ السنة: فارغة ⇒ `null`، «٢٠١٢» ⇒ 2012، خارج المدى/نص ⇒ خطأ؛ الاسم بلا كلمات ⇒ خطأ؛ رسائل الخطأ عامة (لا ذكر لسجلات).
- [x] T007 [P] [FND] اختبار `lib/invite-match-name.test.ts` (يفشل أولاً): `nameTokens` — «عبدالله» = «عبد الله»، «أبو بكر» = «ابو بكر» ⇒ كلمة واحدة، «مصطفى» = «مصطفي»، تشكيل وتطويل وهمزات، مسافات متعددة؛ `editDistanceAtMostOne` — إدراج/حذف/استبدال/صفر/اثنان؛ `compareNames` — جميع الأمثلة المقيسة في `research.md` §R3 (عمر/عمرو، يوسف/يونس، الأقصر ⊆ الأطول بالاتجاهين، كلمة غير موجودة، كلمة أولى فقط، تساوي العدد، طول < 3 لا تسامح معه).
- [x] T008 [P] [FND] اختبار `lib/invite-match.test.ts` (يفشل أولاً) **شامل**: كل قواعد `contracts/invite-match-module.md`؛ المطابقة بجوال الطالب وبجوال ولي الأمر؛ الفارغ لا يطابق الفارغ أبداً؛ **مرساة السنة (D1)**: سجل **بلا جوال** + سنة ⇒ يُربط بالاسم + سنة مساوية مكتوبة، ولا يُربط بلا سنة مكتوبة أو بسنة مخالفة، ولا يُقارَن الجوال المكتوب؛ سجل **اسم فقط** ⇒ لا ربط أبداً (FR-002)؛ سجلان بلا جوال بالاسم والسنة نفسيهما ⇒ `ambiguous`؛ سجل بجوال وسجل بلا جوال يطابقان معاً ⇒ `ambiguous`؛ `fuzzy-first` مع مرساة السنة (سنة متساوية) ⇒ يُقبل؛ الجوال الثاني (يطابق جوالاً آخر / لا يطابق / يُهمَل لسجل بجوال واحد)؛ السنة (متساوية/مختلفة/غائبة من أحد الطرفين)؛ أخوان بالجوال نفسه ⇒ `ambiguous`؛ `nearMiss` صحيح عند اسم متوافق + جوال/سنة خاطئ **وعند جوال مطابق + اسم مختلف** وخاطئ عند لا شيء؛ **`planContactSave` (يحلّ محل shouldSavePhone)**: الجوال يُوجَّه إلى `phone` أو `parent_phone` حسب `phoneOwner`، والرقم الثاني إلى الخانة الأخرى؛ لا حفظ لرقم يطابق قيمة موجودة (بالمفتاح) ولا لخانة موجودة غير فارغة؛ سنة الميلاد تُحفظ فقط إن كانت سنة السجل فارغة؛  **الموقوف ليس سبب استبعاد** (المرشّح لا يحمل `active` أصلاً)؛ `isInviteMatchEnabled` (`"1"` ⇒ معطّل).
- [x] T009 [P] [FND] `lib/student-import.ts`: تصدير الدالة `cleanPhone` فقط (إضافة `export`) — **لا تغيير في أي سلوك**؛ يتأكد `npx vitest run lib/student-import.test.ts` أنه ما زال أخضر.
- [x] T010 [P] [FND] `lib/audit-log-entry.ts`: إضافة `invite_match.linked` و`invite_match.ambiguous` و`invite_match.failed` إلى `SecurityEvent`؛ و`lib/audit-log.test.ts`: إضافتها لحلقة الأحداث وتأكيد أن مفتاح `reason` يبقى وأن لا مفتاح تفاصيل يطابق `SENSITIVE_KEY` (يُسقط تلقائياً).
- [x] T011 [P] [FND] اختبار `lib/login-source-db.test.ts` (محاكاة `@netlify/database`؛ يفشل أولاً): `recordLoginSource(halaqahId, studentId, source)` يُنفّذ `INSERT … ON CONFLICT (halaqah_id, student_id) DO NOTHING` (أول مصدر يبقى)؛ **خطأ «relation does not exist» (42P01) أو أي خطأ ⇒ يُبتلع ولا يرمي**؛ `readLoginSources(halaqahId)` يعيد `Map<studentId, source>` ويعيد **خريطة فارغة** عند أي خطأ؛ لا يستعملان ترانزاكشن مفتوحة؛ قيمة `source` خارج `{self, teacher, linked}` ⇒ لا تُكتب.
- [x] T012 [P] [FND] اختبار `lib/invite-match-db.test.ts` (محاكاة `@netlify/database` على نمط `lib/db-guards.test.ts`؛ يفشل أولاً): (أ) نص استعلام `loadMatchCandidates` يحوي شروط الأهلية: `deleted_at IS NULL`، `username IS NULL`، `NOT EXISTS` لـ`student_accounts` و`student_links`، ضمّ `student_profiles`، **وبلا أي شرط على `active` وبلا أي ذكر لـ`student_google_link_tokens`**؛ (ب) تسلسل `claimImportedStudent`: `BEGIN` ← `SELECT … FOR UPDATE` ← جملة فحص منفصلة (حساب/ربط) ← فحص تفرّد `lower(username)` عبر `student_links` و`students.username` (للمسارين) ← `INSERT` ← **مسار Google فقط: `UPDATE students SET username = $u WHERE … AND username IS NULL` (العمود الوحيد المكتوب في `students`)** ← **`UPDATE student_google_link_tokens SET expires_at = now() WHERE … used_at IS NULL`** ← **`UPDATE student_profiles` واحد: كل خانة جوال بـ`CASE` لا يستبدل غير الفارغ، و`birth_year = COALESCE(birth_year, $y)`، ولا يُنفَّذ إلا إن وُجد ما يُحفظ** ← `COMMIT`؛ صفر صفوف من القفل أو وجود حساب ⇒ `ROLLBACK` و`{status:"lost"}`؛ اسم مستخدم مأخوذ ⇒ `ROLLBACK` و`{status:"username_taken"}`؛ خطأ ⇒ `ROLLBACK` ثم رمي؛ الربط بكلمة المرور `INSERT INTO student_links` **بلا `ON CONFLICT`** (ولا `UPDATE students`)؛ Google يستدعي `ensureStudentIdentity` (بقيمة `active` الفعلية للسجل وباسم المستخدم)؛ **لا `INSERT INTO student_profiles` في مسار الربط**؛ (ج) `saveNewStudentContacts`: `INSERT INTO student_profiles (halaqah_id, student_id, phone, parent_phone, birth_year) … ON CONFLICT DO NOTHING`، ويبتلع الأخطاء؛ و`setNewStudentUsername` (Google): `UPDATE students SET username … WHERE username IS NULL` ويبتلع 23505؛ (د) `halaqahMatchAllowed`: يعدّ صفوف `ip = 'h:<id>'` خلال ساعة ويقارن بالحدّ؛ (هـ) `usernameInUse`: مقارنة `lower()` على الجدولين.
- [x] T013 [FND] تنفيذ `lib/invite-match-name.ts` (نقي): `nameTokens` (يستعمل `normalizeText` كما هو + ضمّ `COMPOUND_PREFIXES`)، `editDistanceAtMostOne` (خطّي، بلا مكتبة)، `compareNames`. يعتمد T007.
- [x] T014 [FND] تنفيذ `lib/invite-match-input.ts` (نقي) بحسب `contracts/invite-match-module.md`؛ يستورد `cleanPhone`/`phoneKey`/`digitsOnly` من `lib/student-import.ts` و`parseBirthYear` من `lib/enrollment.ts` و`nameTokens` من `invite-match-name`؛ يعيد `phoneDigits`/`phoneOwner`/`secondPhoneDigits` و`parseUsername`. يعتمد T006، T009، T013.
- [x] T015 [FND] تنفيذ `lib/invite-match.ts` (نقي): `matchImportedStudent` (المرساة: جوال أو سنة)، `planContactSave`، `INVITE_MATCH_LIMITS` (30/60/60)، `COMPOUND_PREFIXES`، `isInviteMatchEnabled`. لا استيراد لقاعدة بيانات. يعتمد T008، T013، T014.
- [x] T016 [P] [FND] **كتابة ملف المايقريشن (لا تطبيقه) — المالك وافق عليه (O1)** `netlify/database/migrations/20261213000000_student_login_sources/migration.sql` بمحتوى `data-model.md` §المايقريشن المقترح (`CREATE TABLE IF NOT EXISTS`، FK مركّب `ON DELETE CASCADE`، لا حذف ولا تعديل لشيء قائم)؛ ويتأكد `npx vitest run lib/migrations.test.ts` أخضر. التطبيق: T058 على نسخة QA فقط، وT063 على الإنتاج **بموافقة منفصلة من المالك وقت النشر**.
- [x] T017 [FND] تنفيذ `lib/login-source-db.ts` (`server-only`، متسامح): `recordLoginSource`، `readLoginSources` بحسب T011. يستورد `db()` فقط. يعتمد T011، T016.
- [x] T018 [FND] تنفيذ `lib/invite-match-db.ts` (`server-only`): `loadMatchCandidates` (يحوّل الصفوف إلى `MatchCandidate` بـ`nameTokens`/`phoneKeys`/`birthYear`)، `claimImportedStudent` (ترانزاكشن §R4: ربط + اسم مستخدم Google + إبطال الرموز + حفظ الجوال والسنة والرقم الثاني + فحص اسم المستخدم)، `saveNewStudentContacts`، `setNewStudentUsername`، `halaqahMatchAllowed`، `recordHalaqahMatchAttempt`، `usernameInUse`، `listLoginAccountIds` (معرّفات من لهم دخول). يستورد `db()` من `lib/db.ts` و`ensureStudentIdentity` من `lib/identity.ts` **دون تعديل `db.ts`**. يعتمد T012، T015.

**Checkpoint**: `npx vitest run` أخضر؛ لا مسار (route) تغيّر بعد؛ السلوك الحالي كما هو.

---

## Phase 3: User Story 1 — الطالب يسجّل ويجد سجلّه المستورد (P1) 🎯 MVP — 5 مهام

**Goal**: تسجيل Google ببيانات مطابقة (واسم مستخدم لاتيني يختاره الطالب) يربط بالسجل المستورد (بجوال، أو بسنة ميلاد لسجل بلا جوال) ولا يُنشئ مكرراً، ويُحفظ جواله وسنته ورقمه الثاني دون استبدال.

**Independent Test**: quickstart Q1، Q3، Q4، Q21–Q26: عدد طلاب الحلقة لا يزيد، الطالب يرى أوراده السابقة، ولا ربط عند غياب الشرط، والجوال محفوظ دون استبدال.

- [x] T019 [US1] اختبار `lib/invite-match-register.test.ts` (يفشل أولاً؛ يحاكي `invite-match-db` و`login-source-db` ودالتَي `db.ts`): (أ) رمز غير صحيح ⇒ `bad_code` ولا مطابقة؛ (ب) `match: null` أو علم التعطيل ⇒ يستدعي دالة «طالب جديد» القائمة فقط، ولا يقرأ مرشّحين ولا يمسّ الحدود ولا يحفظ جوالاً؛ (ج) `linked` ⇒ `claimImportedStudent` (مع خطة الحفظ `planContactSave` عند اللزوم فقط، واسم مستخدم Google) ثم `outcome:"linked"` **بلا استدعاء دالة الإنشاء** + `recordLoginSource("linked")` **بعد** الربط؛ (د) `none`/`ambiguous` ⇒ الإنشاء مرة واحدة ثم `saveNewStudentContacts` (جوال في الخانة الصحيحة حسب `phoneOwner`، السنة، الرقم الثاني) ثم `setNewStudentUsername` (Google) ثم `recordLoginSource("self")`؛ (هـ) فشل `saveNewStudentContacts` أو `recordLoginSource` لا يُفشل التسجيل؛ **واسم مستخدم Google مكرر ⇒ `username_taken` قبل أي إنشاء**؛ (و) **موقوف**: مرشّح موقوف يُربط وتُنشأ الجلسة؛ لا استدعاء لأي دالة تغيّر `active`؛ (ز) **سجل بلا جوال** + سنة مساوية ⇒ يُربط وتُمرَّر خطة حفظ الجوال حسب `phoneOwner`؛ بلا سنة ⇒ طالب جديد؛ (ح) لا تُمرَّر قيم المطابقة (جوال/سنة) إلى أي دالة تدقيق/عدّاد.
- [x] T020 [US1] تنفيذ `lib/invite-match-register.ts` (`server-only`): `registerWithInviteMatch` بحسب plan §تدفّق القرار (الخطوات 1–8)؛ يستدعي `createGoogleStudentAccount` أو `joinHalaqahByInviteCode` لمسار «طالب جديد»؛ يسجّل `logSecurityEvent` للأحداث الثلاثة بلا قيم؛ يحتسب «شبه التطابق» على حدّ الـIP والحلقة (يُفصَّل اختباره في T032). يعتمد T010، T017، T018، T019.
- [x] T021 [US1] اختبار `app/api/student-auth/google/complete-invite/route.test.ts` (يفشل أولاً، نمط `app/api/register/route.test.ts`): الجوال ناقص/غير صالح أو `phoneOwner` ناقص أو اسم مستخدم غير لاتيني ⇒ 400 برسالة عامة؛ اسم مستخدم مكرر (بحالة أحرف مختلفة) ⇒ 409 قبل أي ربط/إنشاء؛ ربط ⇒ `{ok:true}` + ضبط جلسة الطالب على **معرّف السجل المربوط** + `recordPrivacyConsent` بنفس المعرّف + **لا** `student.created`؛ إنشاء ⇒ `{ok:true}` + `student.created` مرة واحدة؛ الجسمان متطابقان؛ `rate_limited` ⇒ 429 + `Retry-After`؛ `bad_code` ⇒ 404 وحدّ رمز الدعوة كما اليوم؛ الكوكي المعلّقة تُمسَح قبل أي تفرّع.
- [x] T022 [US1] `app/api/student-auth/google/complete-invite/route.ts`: قراءة `phone`/`phoneOwner`/`secondPhone`/`birthYear`/`username` والتحقق بـ`parseMatchInput` و`parseUsername` (400 لغير الصالح، 409 لاسم مستخدم مكرر)، واستدعاء `registerWithInviteMatch` بدل `createGoogleStudentAccount` مباشرة؛ `student.created` عند `created` فقط؛ تبقى بقية المسار (الكوكي، الإقرار، `recordLogin`، حدّ رمز الدعوة) كما هي حرفياً. يعتمد T020، T021.
- [x] T023 [US1] `app/student-join/page.tsx` — `CompleteInviteForm`: إضافة «اسم المستخدم» (إلزامي، إنجليزي صغير، `dir="ltr"`، تحقق فوري، رسالة تفرّد 409)، «رقم الجوال» (إلزامي) **وسؤال إلزامي «هذا رقمك أو رقم ولي أمرك؟» (خياران)**، «رقم ثانٍ» و«سنة الميلاد» (اختياريان؛ تلميح: «سنة ميلادك تساعدنا في إيجاد سجلك»)؛ الجملة الشارحة (FR-010) والتنبيه بصيغة **«يُحفظ رقمك في ملفك لدى معلّمك»** (لا «لا يُحفظ»)؛ تحقق شكلي قبل الإرسال بـ`parseMatchInput`؛ `inputMode="tel"`/`dir="ltr"`؛ تحديث نصوص الترويسة («اكتب اسمك فقط…» لم تعد صحيحة)؛ رموز الهوية فقط (الدستور V). يعتمد T014. الصياغة كما صيغت (O5) ويراجعها المالك في T062.

**Checkpoint**: مسار Google يعمل من النهاية للنهاية محلياً؛ لا نشر قبل US3.

---

## Phase 4: User Story 2 — المساران بالقاعدة نفسها (P1) — 5 مهام

**Goal**: مسار كلمة المرور (خادم لخادم) يمرّ بالمنسِّق نفسه ويعطي النتيجة نفسها، ويفرض اسم مستخدم لاتينياً فريداً ويحفظ الجوال بحسب `phoneOwner`.

**Independent Test**: quickstart Q2، Q27 + اختبار التكافؤ (10 مجموعات بيانات ⇒ نتيجة متطابقة بين المسارين: SC-006).

- [x] T024 [US2] اختبار `lib/invite-match-parity.test.ts` (يفشل أولاً): 10 مجموعات بيانات (مطابق تام، جوال ولي، مركّب، عمر/عمرو بسنة وبلا سنة، يوسف/يونس، التباس، **سجل بلا جوال بسنة**، سجل اسم فقط، موقوف، سجل محذوف/له دخول…) تمرّ على `registerWithInviteMatch` بـ`path` من نوع `google` ثم `link` (مع محاكاة الطبقة السفلى نفسها) فتكون `outcome` متطابقة في الاثنين.
- [x] T025 [US2] اختبار `app/api/link/join/route.test.ts` (يفشل أولاً): بلا `match` ⇒ دالة `joinHalaqahByInviteCode` القديمة (+ `recordLoginSource("self")` متسامح)؛ مع `match` صالح ⇒ المنسِّق مع `path="link"`؛ `match` غير صالح (بما فيه `phoneOwner` ناقص) ⇒ 400؛ **`linkUsername` غير لاتيني أو بحروف كبيرة أو أقصر من 3 أو أطول من 40 ⇒ 400 برسالة اسم المستخدم**؛ **اسم مكرر (بغضّ النظر عن حالة الأحرف، في `students.username` أو `student_links.link_username`) ⇒ 409**؛ الفحص يسبق المطابقة والعدّ؛ `clientIp` يُمرَّر مفتاحاً ويُقصّ؛ بلا `clientIp` ⇒ `ip:null`؛ 429 عند `rate_limited`؛ الرد `{ok:true}` متطابق الشكل في ربط/إنشاء؛ `student.created` عند `created` فقط؛ 401 للسرّ الخاطئ كما اليوم.
- [x] T026 [US2] `app/api/link/join/route.ts`: تحليل `match` و`clientIp` بحسب `contracts/link-join.md`، فرض قاعدة اسم المستخدم (FR-027) عند وجود `match`، واستدعاء `registerWithInviteMatch` عند وجود `match`، والإبقاء على المسار القديم دونه (+ `recordLoginSource("self")` متسامح)؛ `student.created` عند `created` فقط؛ ردّ `409` للاسم المكرر. يعتمد T020، T025.
- [ ] T027 [US2] [EXT] **تعديل نموذج tasjeel-tullab — ينفّذه Claude في مستودع tasjeel-tullab (O7)** كمهمة منسَّقة منفصلة **بعد وصول واجهة هذا المستودع** (T026): حقول الجوال و`phoneOwner` والسنة والثاني، تمرير `match` و`clientIp`، **اسم مستخدم لاتيني صغير الحروف فريد قبل الإرسال**، معالجة 429 و409 (عقد link-join §المطلوب). **لا يعطّل نشر 007** (التوافق محفوظ). معيار القبول: تنفيذ quickstart Q2 وQ27 فعلياً من نموذجهم على بيئة تجريبية. تُراعى قواعد المستودع الآخر (لا push/نشر دون موافقة المالك).
- [x] T028 [US2] مطابقة `contracts/link-join.md` و`contracts/google-complete-invite.md` للتنفيذ النهائي (أي فرق ⇒ يُصحَّح الملف) وإرسال النسخة النهائية لمالك tasjeel. يعتمد T022، T026.

**Checkpoint**: المساران يعتمدان مُنسِّقاً واحداً؛ التكافؤ مختبَر؛ قاعدة اسم المستخدم مفروضة.

---

## Phase 5: User Story 3 — لا اختراق بالتخمين ولا كشف (P1) — 5 مهام

**Goal**: لا ربط بالتخمين، لا تسريب، لا قيم في السجلات، حدود معدّل فعّالة (بما فيها خطر مرساة السنة الأضعف).

**Independent Test**: quickstart Q10، Q11، Q17، Q18 + اختبارات هذه المرحلة.

- [x] T029 [P] [US3] اختبار `lib/invite-match-security.test.ts` (يفشل أولاً): مصفوفة **50 محاولة تخمين** (اسم فقط، اسم + جوال خاطئ، اسم + جوال صحيح + سنة خاطئة، جوال الأخ + اسم خاطئ، الاسم الأول وحده مع جوال خاطئ، **اسم صحيح لسجل بلا جوال مع سنة خاطئة أو غائبة**، **اسم زميل بسنة ميلاد مخمَّنة**، أسماء كلها من الحلقة…) على حلقة نموذجية ⇒ **صفر ربط** (SC-002)؛ + بيانات صحيحة كاملة (بجوال، وبسنة لسجل بلا جوال) ⇒ ربط (تحقق من عدم الإفراط في الرفض: SC-001 بـ20 حالة صحيحة من 20).
- [x] T030 [P] [US3] إضافة تأكيدات الخصوصية إلى `app/api/student-auth/google/complete-invite/route.test.ts` و`app/api/link/join/route.test.ts` (نفس الملفين، بعد T021/T025): جسم الرد وترويساته **متطابقة تماماً** بين «ربط» و«إنشاء» و«لا تطابق» و«التباس»؛ لا يحوي أي من الحقول: `studentId`، اسماً، جوالاً، سنة، عدد مرشّحين (FR-013/FR-014، SC-003).
- [x] T031 [P] [US3] اختبار `lib/invite-match-register.test.ts` (إضافة): كل استدعاء لـ`logSecurityEvent` وكل كتابة في `invite_attempts` لا تحوي أي قيمة من `phone`/`secondPhone`/`birthYear`/اسم الإدخال (بحث نصي في `JSON.stringify` لكل الاستدعاءات)؛ **الاستثناء الوحيد المسموح: وسائط حفظ الملف (`planContactSave`/`saveNewStudentContacts`) في دوال كتابة ملف الطالب، واسم المستخدم في دوال كتابة `students.username`**؛ مفاتيح التفاصيل ضمن `{halaqahId, path, reason, candidates}` فقط (FR-016، FR-018).
- [x] T032 [P] [US3] اختبار حدود المعدّل (في `lib/invite-match-register.test.ts`): (أ) بعد 30 «شبه تطابق» من IP واحد ⇒ التالية `rate_limited` ولم يُنشأ ولم يُربط شيء؛ (ب) الحالة «لا سجل له أصلاً» **لا تُحتسب**؛ (ج) 60 على حلقة واحدة من عناوين مختلفة ⇒ الحجب؛ (د) `ip:null` ⇒ حدّ الحلقة وحده؛ (هـ) التحقق قبل المطابقة وبعد التحقق من الرمز؛ (و) مسار الربط الناجح لا يُحتسب فشلاً؛ (ز) **اسم متوافق لسجل بلا جوال مع سنة خاطئة يُحتسب «شبه تطابق»**؛ (ح) اسم المستخدم المكرر/غير الصالح **لا يُحتسب** محاولة تخمين.
- [x] T033 [US3] تنفيذ أي ثغرة تكشفها T029–T032 في `lib/invite-match-register.ts` و`lib/invite-match.ts` (حتى تنجح)؛ إن لم تُكشف ثغرة تُعلَّم المهمة منتهية بلا تغيير. يعتمد T029–T032.

**Checkpoint**: بوابة الأمان اكتملت؛ يُسمح بالنشر من جهة الأمان بعد #8.

---

## Phase 6: User Story 4 — المعلّم يعرف ماذا حدث ومن أنشأ الدخول (P2) — 8 مهام

**Goal**: علامة مصدر الدخول («سجّل بنفسه» / «أعطاه المعلّم» / «ربط حسابه بسجله» / «لديه حساب») + إشعار ربط/التباس.

**Independent Test**: quickstart Q1 (العلامة والإشعار)، Q8 (إشعار الالتباس)، Q28–Q29 (العلامات الأربع وغياب الجدول).

- [x] T034 [P] [US4] اختبار `lib/invite-match-notify.test.ts` (يفشل أولاً): `notifyInviteLinked` يستدعي `sendPushToHalaqah(halaqahId, …)` بنص يحوي اسم السجل (لا اسماً من إدخال الطالب)؛ `notifyInviteAmbiguous` بلا أي اسم مرشّح؛ فشل الإرسال لا يرمي؛ استعمال `after()`.
- [x] T035 [US4] تنفيذ `lib/invite-match-notify.ts` على نمط `lib/ward-notify.ts` (`after()` + سقف 3 ثوانٍ + try/catch). يعتمد T034.
- [x] T036 [US4] ربط الإشعار بالمسارين: `app/api/student-auth/google/complete-invite/route.ts` و`app/api/link/join/route.ts` — عند `outcome:"linked"` ⇒ `notifyInviteLinked`؛ عند `ambiguous` ⇒ `notifyInviteAmbiguous`؛ وإضافة تأكيدات لاختباري المسارين. يعتمد T022، T026، T035.
- [x] T037 [P] [US4] اختبار `app/api/students/accounts/route.test.ts` (يفشل أولاً) وإضافة اختبار `listLoginAccountIds` في `lib/invite-match-db.test.ts`: 401 بلا جلسة؛ النطاق بحلقة الجلسة؛ استثناء المحذوف؛ الرد `{accounts:[{studentId, source}]}` فقط، `source ∈ {"self","teacher","linked",null}`؛ **غياب جدول المصدر ⇒ كل `source` = `null` ولا خطأ**؛ دمج معرّفات «لهم دخول» مع خريطة المصدر.
- [x] T038 [US4] `app/api/students/accounts/route.ts` (GET، بحسب `contracts/students-accounts.md`) — يستدعي `listLoginAccountIds` و`readLoginSources`. يعتمد T018، T017، T037.
- [x] T039 [P] [US4] اختبارات تسجيل المصدر في المسارين اليدويين (تفشل أولاً): `app/api/students/credentials/route.test.ts` — بعد نجاح `setStudentCredentials` يُستدعى `recordLoginSource(…,"teacher")`؛ فشل التسجيل لا يغيّر الرد؛ ولا يُستدعى عند فشل الحفظ. وتأكيد مماثل لمسار `app/api/student-account-link/complete` (نجاح الاستهلاك ⇒ `teacher`؛ فشله ⇒ لا تسجيل).
- [x] T040 [US4] تنفيذ تسجيل المصدر: `app/api/students/credentials/route.ts` و`app/api/student-account-link/complete/route.ts` — سطر `await recordLoginSource(…, "teacher")` متسامح **بعد** النجاح فقط ولا يمسّ بقية المسار. يعتمد T017، T039. **(الملف الثاني: بعد دمج #7 لتفادي التعارض؛ وإلا تُؤجَّل نصفه مع T047.)**
- [x] T041 [US4] `app/(teacher)/students/page.tsx`: جلب `/api/students/accounts` مرة واحدة ورسم علامة **حسب المصدر** (مع اسم المستخدم المعروض لكل طالب له واحد، بما فيه طلاب Google) («سجّل بنفسه» / «أعطاه المعلّم» / «ربط حسابه بسجله»، و«لديه حساب» حين `null`) برموز الهوية؛ تعمل داكن/فاتح و375px؛ فشل الجلب بصمت؛ و`app/(teacher)/students/invites/page.tsx`: سطر يشرح أن الطالب يكتب جواله (وسنة ميلاده يُفضَّل) ليُربط بسجله المستورد. يعتمد T038.

**Checkpoint**: المعلّم يرى الأثر ومصدر الدخول دون أي طالب مكرر.

---

## Phase 7: User Story 5 — السجل لا يُستولى عليه مرتين، وحساب واحد لكل طالب (P2) — 12 مهمة

**Goal**: حصرية السجل: مأخوذ، محذوف، له دخول، سباق؛ إبطال رمز الربط عند الربط ورفضه لأي طالب له دخول؛ اسم مستخدم لاتيني فريد لكل طالب؛ **حساب واحد لكل طالب: المشرف لا يعيّن بيانات دخول ولا يصدر رمز ربط لطالب له أي دخول (رسالة «هذا الطالب لديه حساب»)، ويُسمح فقط بإعادة تعيين كلمة مرور من له اسم مستخدم/كلمة مرور (O6).**

**Independent Test**: quickstart Q12–Q16 (منها Q15 الرمز)، Q27 + الاختبارات أدناه.

- [x] T042 [P] [US5] اختبار `lib/invite-match-db.test.ts` (إضافة): محاكاة طلبَين على السجل نفسه: الأول ينجح؛ الثاني يجد الحساب في جملة الفحص ⇒ `lost` ولا إدراج؛ تأكيد أن جملة الفحص **منفصلة** عن `FOR UPDATE` (ترتيب الاستدعاءات) وأن `ROLLBACK` يُستدعى عند الخسارة (FR-007/FR-008)؛ **ولا يُبطَل رمز ولا يُكتب جوال عند الخسارة**.
- [x] T043 [P] [US5] اختبار `lib/invite-match-db.test.ts` (إضافة): حراسة نصّ SQL لكل من الاستعلامين (المرشّحين وإعادة الفحص) على نمط `lib/soft-delete-filters.test.ts` — محذوف، اسم مستخدم، حساب Google، ربط tasjeel؛ **وبلا شرط `active` وبلا شرط رمز**؛ وأن `UPDATE students` الوحيد في الربط هو `SET username` (مسار Google) بشرط `username IS NULL`، ولا `INSERT INTO student_profiles` في الربط، وأن `UPDATE student_profiles` محصور بـ`phone`/`parent_phone`/`birth_year` بشرط `CASE`/`COALESCE` لا يستبدل غير الفارغ (FR-018/FR-024).
- [x] T044 [US5] اختبار `lib/invite-match-register.test.ts` (إضافة): `claimImportedStudent ⇒ lost` ⇒ يُنشأ طالب جديد **مرة واحدة** (`outcome:"created"`)، ولا `invite_match.linked` في السجل، ولا يُحتسب فشلاً، ولا يُسجَّل مصدر `linked`؛ `username_taken` ⇒ `{status:"username_taken"}` ولا إنشاء.
- [x] T045 [US5] إصلاح ما تكشفه T042–T044 في `lib/invite-match-db.ts` و`lib/invite-match-register.ts` (أو إغلاق المهمة بلا تغيير). **أُغلقت بلا تغيير: لم تكشف T042–T044 خللاً.** يعتمد T042–T044.
- [x] T046 [P] [US5] اختبار `lib/db-guards.test.ts` (إضافة، بعد دمج #7): `consumeStudentGoogleLinkToken` يُرجع `student_already_linked` ويعيد الاستهلاك (`ROLLBACK`) عندما للطالب **أي** من: `students.username IS NOT NULL`، صف في `student_accounts` (أي `provider`)، صف في `student_links`؛ ولا يرفض طالباً بلا دخول؛ والفحص بجملة منفصلة داخل الترانزاكشن نفسها بعد `UPDATE … RETURNING`. يعتمد T003 (دمج #7).
- [x] T047 [US5] **الاستثناء الوحيد على `lib/db.ts`** (بعد دمج #7 فقط): توسيع الفحص في `consumeStudentGoogleLinkToken` ليشمل الدخول الثلاثي (يعدّل شرط `student_accounts WHERE provider='google'` إلى «أي دخول» + `students.username` + `student_links`)، وتعديل رسالة `app/api/student-account-link/complete/route.ts` إلى «لهذا الطالب حساب دخول بالفعل — اطلب من معلّمك المشرف إعادة التعيين». لا تغيير في أي دالة أخرى. يعتمد T040، T046.
- [x] T048 [P] [US5] اختبار `app/api/students/credentials/route.test.ts` (يفشل أولاً): **(أ) انحدار قاعدة الاسم**: اسم عربي ⇒ 400؛ أرقام عربية تُحوَّل؛ «Ali1» يُصغَّر؛ أقل من 3 أو أكثر من 40 ⇒ 400؛ تكرار بحالة أحرف مختلفة ⇒ خطأ «مستخدم من قبل»؛ غير المشرف ⇒ 403. **(ب) حراسة حساب واحد (O6/FR-030)**: طالب بلا أي دخول ⇒ يُسمح؛ طالب له حساب Google أو ربط tasjeel أو (username بلا password) ⇒ **409 «هذا الطالب لديه حساب»** ولا يُستدعى `setStudentCredentials`؛ طالب له username+password ⇒ يُسمح **فقط** إن كان `username` المرسل هو نفسه (إعادة تعيين كلمة المرور)، وإلا 409.

- [x] T049 [P] [US5] اختبار `lib/student-login-state-db.test.ts` (محاكاة DB؛ يفشل أولاً): `getStudentLoginState(halaqahId, studentId)` يعيد `{ kind: "none" | "password" | "google" | "link", username: string | null }` — `password` ⇔ `username` و`password_hash` غير فارغين؛ `google` ⇔ صف `student_accounts` (حتى لو له `username` بلا كلمة مرور)؛ `link` ⇔ صف `student_links`؛ الأسبقية عند التعدد: `google` ثم `link` ثم `password`؛ طالب محذوف/غير موجود ⇒ `none`؛ دالة نقية `canSetCredentials(state, requestedUsername)`: `none` ⇒ مسموح؛ `password` ⇒ مسموح فقط عند تطابق الاسم (بلا حساسية حالة)؛ غير ذلك ⇒ ممنوع؛ و`canIssueLinkCode(state)` ⇒ `none` فقط.
- [x] T050 [US5] تنفيذ `lib/student-login-state-db.ts` (`server-only`، قراءة فقط) + الدالتين النقيّتين؛ يستعمله T051 وT053. يعتمد T049.
- [x] T051 [US5] `app/api/students/credentials/route.ts`: استدعاء `getStudentLoginState` + `canSetCredentials` قبل `setStudentCredentials`، وإعادة `409 { "error": "هذا الطالب لديه حساب" }` عند المنع؛ لا تغيير على بقية المسار. يعتمد T040 (ملف المسار نفسه)، T048، T050.
- [x] T052 [P] [US5] اختبار `app/api/students/link-code/route.test.ts` (إضافة، بعد دمج #7 لأنه يضيف الملف): طالب له أي دخول (`google`/`link`/`password`) ⇒ **409 «هذا الطالب لديه حساب»** ولا يُستدعى `createStudentGoogleLinkToken`؛ طالب بلا دخول ⇒ كما اليوم. يعتمد T003.
- [x] T053 [US5] `app/api/students/link-code/route.ts` (بعد دمج #7): حراسة `canIssueLinkCode` قبل إصدار الرمز، ورسالة «هذا الطالب لديه حساب». يعتمد T050، T052.

**Checkpoint**: حصرية الربط مختبَرة في طبقة الكود؛ السباق الحقيقي يُختبر في T058.

---

## Phase 8: Polish & Cross-Cutting (POL) — 11 مهمة

- [x] T054 [POL] `app/privacy/page.tsx`: تحديث سطر «تقليل البيانات» ليذكر أن **جوال الطالب أو ولي أمره وسنة ميلاده ورقمه الثاني (إن كتبها) تُحفظ في ملفه لدى المعلّم** عند التسجيل بالدعوة، بالصياغة المسوّدة (O5: تبقى كما صيغت ويراجعها المالك في T062)؛ ويُراجع `scripts/verify-copy.mjs` إن كان يفحص هذا النص.
- [x] T055 [POL] **إعادة التأسيس بعد PR #8** (إن دُمج): `git rebase`/دمج `main`؛ حلّ تعارض فرع `catch` في `complete-invite/route.ts` باستعمال `errorResponse("student-auth:google-complete-invite", error)`، واستعمال `UserError` حيث تُرمى أخطاء تحقق؛ إعادة تشغيل اختبارات المسارين. إن لم يُدمج بعد: يُدوَّن في وصف الـPR أن 007 لا يُنشر قبله. يعتمد T003. **ملاحظة: `main` يضمّ #8 أصلاً (8674b8d)؛ `complete-invite` يستعمل `errorResponse("student-auth:google-complete-invite", error)`.**
- [ ] T056 [POL] `/delegate-review` (Open Code Review، وضع التفويض، **مراجعة فقط**) على كامل التغييرات؛ يُعرض كل High/Medium بـfile:line والإصلاح المقترح على المالك؛ لا تعديل ولا كومت قبل موافقته (قاعدة المالك 2026-11-21).
- [ ] T057 [POL] البوابات الكاملة من `web/`: `npx tsc --noEmit` · `npx eslint .` · `npx vitest run` · `npm run build` ثم سكل `nextjs-verify-gate` و`verify-before-done`؛ **لا اختبار محذوف** (الدستور IV).
- [ ] T058 [POL] **QA اليدوي على نسخة Neon معزولة** بسكل `neon-branch-qa` (`C:\Users\Aisha\.claude\skills\neon-branch-qa\SKILL.md`): السيناريوهات Q1–Q30 من `quickstart.md` §ج، **بما فيها الطلبان المتزامنان الفعليان (Q16)** وحدّ الـIP والحلقة (Q17–Q18) والموقوف (Q23) والعلامات (Q28–Q29) وما قبل المايقريشن (Q29) و`EXPLAIN` §د. **تُجرَّب مرتين**: (أ) قبل تطبيق المايقريشن على النسخة (التسامح: لا أخطاء، علامات محايدة)، (ب) بعد تطبيقه على النسخة **وحدها** (`scripts/migrate.mjs --apply` بـ`DATABASE_URL` النسخة). أي `UPDATE` مباشر على النسخة يُدوَّن في التقرير. يعتمد T057 **لا لمس لقاعدة الإنتاج.**
- [ ] T059 [POL] **عدّ البيانات قبل/بعد (SC-005/SC-009)** على النسخة: عدد الطلاب والحضور والأوراد لكل حلقة تجريبية قبل التسجيلات وبعدها (لا نقص؛ الطلاب لا يزيدون عند الربط)؛ وفحص أن ملف الطالب لم يُستبدل منه شيء (SC-011)؛ واختبار علم التعطيل (Q19: `INVITE_MATCH_DISABLED=1` محلياً ⇒ السلوك القديم). يعتمد T058.
- [ ] T060 [POL] لقطات النموذج `CompleteInviteForm` (و`/students` بالعلامات الأربع) على 1440 و375 داكن/فاتح (الدستور V)، وفحص `scrollWidth ≤ innerWidth`، وسكل `mobile-preview-check` إن شُغِّل خادم معاينة محلي، وسكل `website-qa-checklist`. تُعرض على المالك. يعتمد T023، T041.
- [ ] T061 [POL] تسجيل الدروس في الخزنة `mind/` (ملخّص الجلسة، قرارات D1–D9 وما حسمه المالك، ملاحظات tasjeel، تقرير اشتقاق المصدر)، وأي تصحيح من المالك ⇒ سطر مؤرَّخ في `style.md` المناسب أو السكل المعني (قاعدة «سجّل كل خطأ»)؛ وإن تكرّرت خطوات الفحص ثلاثاً يُقترح سكل (بعد موافقته).
- [ ] T062 [POL] **مراجعة المالك** (بوابة الكومت): يراجع الفرق + تقرير T058/T059 + لقطات T060 + نتيجة T056؛ يقرّ: (أ) **المايقريشن الوحيد** (موافَق عليه مسبقاً) **وموعد تطبيقه على الإنتاج بموافقة منفصلة**، ولا تغيير بيئة، (ب) ترتيب الدمج #7 ← #8 ← 007، (ج) حالة تنسيق tasjeel (Claude ينفّذها في مستودعها بعد API هذا المستودع)، (د) **صياغة الخصوصية في النموذج وصفحة الخصوصية (O5، تُراجَع هنا)**، (هـ) الاستمرار للنشر. **لا commit/push/deploy قبل موافقته الصريحة.** الكومت بالعربي ويُختم بسطر المساهمة المطلوب.
- [ ] T063 [POL] [OWNER] **تطبيق المايقريشن على الإنتاج** `20261213000000_student_login_sources` (`node --experimental-strip-types scripts/migrate.mjs --status` ثم `--apply` بيد المالك، أو يوافق صراحةً على أن يشغّله غيره). **الموافقة على المايقريشن حُسمت (O1)، لكن التطبيق على الإنتاج يحتاج موافقة منفصلة وقت النشر** (بعد T062). **ليس شرطاً لعمل الكود** (متسامح) لكنه شرط ظهور العلامات الصريحة وحفظ مصدر الدخول؛ والتطبيق قبل النشر أفضل.
- [ ] T064 [POL] بعد النشر (بموافقة المالك): فحص النشر على Vercel بـ`curl` كل دقيقة (لا استطلاع `gh api` كثيف)، ثم تسجيل أول ربط حقيقي دون ذكر بيانات؛ وجدولة قياس SC-008 بعد 4 أسابيع (T005 هو الأساس).

---

## Dependencies & Execution Order

```text
Phase 1 (SET) ──► Phase 2 (FND) ──┬─► US1 (P1) ──┬─► US2 (P1) ──► US3 (P1) ──┐
                                  │               │                          ├──► Phase 8 (POL)
                                  │               ├─► US4 (P2) ──────────────┤
                                  │               └─► US5 (P2) ──────────────┘
```

- **FND يحجب كل القصص.** داخل FND: T006‖T007‖T008‖T009‖T010‖T011‖T012 معاً؛ ثم T013 ← T014 ← T015 ← T018؛ ومسار المايقريشن: T016 ← T017 (ويحتاج T011). T020 (المنسِّق) يحتاج T017 وT018 معاً.
- **US1** نواة (MVP): T019 ← T020 ← T021 ← T022؛ T023 مستقل عن المسار بعد T014.
- **US2** يعتمد T020 (المنسِّق) ويُنفَّذ بعد US1 أو بالتوازي مع T022 (ملفان مختلفان). **T027 خارجي** بلا اعتماد حاجب.
- **US3** اختباراتها [P] تُكتب بعد وجود مسارَي T021/T025؛ تحتاج T020.
- **US4**: T034‖T037‖T039 معاً؛ T036 يحتاج المسارين (T022، T026)؛ T041 يحتاج T038؛ T040 (الشق الثاني) بعد دمج #7.
- **US5**: T042‖T043‖T046‖T048‖T049 معاً؛ T050 ← T051 (بعد T040 وT048)؛ **T046/T047/T052/T053 بعد دمج PR #7 حصراً**، وT047 بعد T040 (ملف المسار نفسه)، وT053 بعد T050 وT052.
- **بوابة النشر**: US1 + US2 (الخادمي T026) + US3 + T055 قبل T062؛ T063 قبل النشر مفضّل لا إلزامي.

## Parallel Execution Examples

```text
FND:             T006 + T007 + T008 + T009 + T010 + T011 + T012   ← سبع مهام معاً (ملفات مختلفة)
US3:             T029 + T031 + T032                                ← ثلاث مهام اختبار معاً
US4:             T034 + T037 + T039                                ← ثلاثة اختبارات معاً
US5:             T042 + T043 + T046 + T048 + T049 + T052           ← ستة اختبارات معاً (T046 وT052 بعد #7)
Setup:           T003 + T004 + T005
```

## Implementation Strategy

1. **MVP (US1)**: FND ثم T019–T023 ⇒ تسجيل Google يربط محلياً. **لا يُنشر منفرداً**.
2. **P1 كاملة (US1+US2+US3)** هي أصغر وحدة قابلة للنشر (الأمان جزء منها).
3. **US4/US5** إضافات P2 تُسلَّم معها أو بعدها مباشرة؛ US5 في أغلبها اختبارات تتحقق من حصرية بُنيت في FND، وT047 بعد #7.
4. **تدرّج الإطلاق**: يُنشر الكود ومسار Google يعمل فوراً (والعلامات «لديه حساب» حتى تطبيق المايقريشن)؛ مسار كلمة المرور يبقى على السلوك الحالي حتى يُنشر تعديل tasjeel (T027)، وعلم `INVITE_MATCH_DISABLED=1` جاهز للتراجع الفوري دون نشر.

## عدد المهام لكل مرحلة

| المرحلة | قبل | بعد | الجديد/المُلغى |
|---|---|---|---|
| Setup | 5 | 5 | T001 صارت تسجيلاً لقرارات المالك (منجزة)؛ T004 تسجّل أن Claude ينفّذ tasjeel |
| Foundational | 10 | 13 | +T011 (login-source اختبار)، +T016 (ملف المايقريشن)، +T017 (login-source تنفيذ) |
| US1 | 5 | 5 | موسَّعة (سجل بلا جوال، موقوف، حفظ الجوال والسنة والثاني، اسم مستخدم Google، سؤال صاحب الرقم) |
| US2 | 5 | 5 | T025/T026 تضيف قاعدة اسم المستخدم و409؛ T027 ينفّذه Claude في مستودع tasjeel |
| US3 | 5 | 5 | المصفوفة تضيف تخمين مرساة السنة |
| US4 | 6 | 8 | +T039/T040 (تسجيل المصدر في المسارين اليدويين)، T037–T041 للعلامة بالمصدر |
| US5 | 4 | 12 | +T046/T047 (رفض الرمز لأي دخول)، +T048 (انحدار الاسم + حراسة حساب واحد)، +T049–T053 (حالة الدخول وحراسة مساري المشرف: credentials وlink-code) |
| Polish | 9 | 11 | +T054 (الخصوصية)، +T063 (تطبيق المايقريشن بموافقة منفصلة)؛ T041 القديمة صارت T055 |
| **المجموع** | **49** | **64** | **+15** |

## مراجعة الاتساق (نتيجة speckit-analyze، بعد التحديث)

| الفئة | الموجود | المعالجة |
|---|---|---|
| تغطية FR | FR-001…FR-030 كلها لها مهمة (plan §تتبّع المتطلبات) | — |
| تغطية SC | SC-001/002 ← T029؛ SC-003 ← T030؛ SC-004 ← T032 وQ17؛ SC-005/009 ← T059؛ SC-006 ← T024؛ SC-007 ← quickstart §د؛ SC-008 ← T005/T064؛ SC-010 ← T008/T019/T029؛ SC-011 ← T012/T059؛ SC-012 ← T046/T058؛ SC-013 ← T037/T039/T058؛ SC-014 ← T021/T025/T048؛ SC-015 ← T048/T052 | — |
| تعارض داخل المواصفة | FR-002 (مرساة جوال أو سنة) ⇄ FR-003 (الجوال إلزامي) | حُسم بقرار المالك: الجوال للمقارنة عند وجوده في السجل وإلا السنة (D1) |
| فراغ في المواصفة | حدث ربط webhook؛ موقوف؛ رمز معلّق؛ أرقام الحدود؛ مصدر الدخول؛ اسم مستخدم Google؛ صاحب الجوال؛ حساب واحد | D5، D2، D3، D6، D4 (حُسمت بقرارات المالك) |
| ترتيب | لا مهمة مسار تسبق وحدتها؛ `student-import.ts` (T009) قبل `invite-match-input` (T014)؛ T047 بعد #7 وT040 | — |
| تعارض ملفات | `student-account-link/complete/route.ts` تلمسه T040 وT047 ⇒ متسلسلتان؛ `credentials/route.ts` تلمسه T040 وT051؛ `link-code/route.ts` تلمسه #7 وT053 (بعده)؛ `lib/db.ts` تلمسه T047 وحدها | مُدوَّن في الاعتماد |
| دستور | III: مايقريشن واحد إضافي (وافق المالك عليه O1) لا يُطبَّق بالنشر بل بموافقة منفصلة وقت النشر (plan §Constitution Check)؛ اختيارات «التعقيد» مبرَّرة | لا مخالفة |
| مخاطرة مقبولة | مرساة السنة أضعف من الجوال | موثّقة في spec §Assumptions وتخفّفها T029/T032 |
| فراغ مفتوح | تصحيح ربط خاطئ: المشرف لا يستطيع استبدال دخول طالب له حساب (O6) | سؤال O8 في plan؛ خارج النطاق (لا «فكّ ربط») |
