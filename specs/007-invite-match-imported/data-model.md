# Data Model: ربط الطالب المسجِّل بسجلّه المستورد

**Feature**: `007-invite-match-imported` | **Date**: 2026-12-13 (حُدِّث بقرارات المالك — الجولة الثانية)

**مايقريشن واحد إضافي (جدول جديد بحت) — وافق عليه المالك (O1)؛ تطبيقه على الإنتاج بموافقة منفصلة وقت النشر.** لا عمود ولا فهرس ولا تعديل على جدول قائم. هذا الملف يصف الكيانات المنطقية والجداول القائمة التي نقرؤها/نكتبها، والحالات، وما يُخزَّن وما **لا** يُخزَّن.

## 0. المايقريشن — `student_login_sources` *(موافَق عليه O1؛ يُكتب ملفه في T016؛ التطبيق على الإنتاج بموافقة منفصلة T062/T063)*

الملف المقترح: `web/netlify/database/migrations/20261213000000_student_login_sources/migration.sql` (يُكتب في T016 ولا يُطبَّق بالنشر؛ المشغّل اليدوي `scripts/migrate.mjs --apply`):

```sql
-- مصدر دخول الطالب: من أنشأ أول دخول له (FR-028). جدول جديد بحت — لا مساس بجداول قائمة.
-- (halaqah_id, student_id) يطابق students(teacher_id, id) كما في student_profiles/student_accounts،
-- ويُحذف الصف تلقائياً مع الطالب.
-- source: 'self' (سجّل بنفسه) | 'teacher' (أعطاه المعلّم) | 'linked' (ربط حسابه بسجله). نص حرّ لقيم لاحقة.
CREATE TABLE IF NOT EXISTS student_login_sources (
  halaqah_id  INTEGER     NOT NULL,
  student_id  TEXT        NOT NULL,
  source      TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (halaqah_id, student_id),
  FOREIGN KEY (halaqah_id, student_id) REFERENCES students(teacher_id, id) ON DELETE CASCADE
);
```

- إضافي بالكامل (`IF NOT EXISTS`)، يبقى فارغاً بعد التطبيق، ولا يحوي أي بيانات شخصية (لا اسم ولا جوال).
- **تسامح الكود مع غيابه**: `lib/login-source-db.ts` يقرأ ويكتب كلاً بـtry/catch **منفصل** ولا يستعمله داخل ترانزاكشن؛ غياب الجدول ⇒ خريطة فارغة ⇒ علامة «لديه حساب» ولا يفشل تسجيل ولا ربط (نمط `lib/teacher-avatar-db.ts` في الفرع الآخر).
- **أول مصدر يبقى** (`ON CONFLICT DO NOTHING`).
- لا backfill للحسابات القديمة (مجهولة المصدر).
- لا فهرس إضافي: كل الاستعلامات بالمفتاح الأساسي `(halaqah_id, student_id)` (قراءة حلقة كاملة بمسح بادئة المفتاح).

## 1. جداول قائمة نقرؤها

| الجدول | الأعمدة المستعملة | الاستعمال |
|---|---|---|
| `students` | `teacher_id` (= معرّف الحلقة)، `id`، `name`، `deleted_at`، `username`، `active` | مصدر المرشّحين وقفل الربط (الموقوف مؤهَّل) |
| `student_profiles` | `halaqah_id`، `student_id`، `phone`، `parent_phone`، `birth_year` | بيانات المقارنة (تُكتب من الاستيراد، وتُكتب الآن أيضاً جوالاً من الربط/الإنشاء) |
| `student_accounts` | `halaqah_id`، `student_id`، `provider`، `provider_subject` | «لديه دخول Google» + هدف الإدراج في مسار Google |
| `student_links` | `teacher_id`، `student_id`، `link_username` | «لديه ربط tasjeel» + هدف الإدراج في مسار كلمة المرور + فحص تفرّد الاسم |
| `halaqahs` | `id`، `invite_code` | تحديد نطاق البحث |
| `student_login_sources` *(جديد، اختياري)* | `halaqah_id`، `student_id`، `source` | علامة المعلّم |

> `student_google_link_tokens` **لم يعد يُقرأ** في المطابقة (الرمز لا يستثني السجل). يُكتب فقط (إبطال، §2).

## 2. جداول قائمة نكتب فيها

| الجدول | الكتابة | متى |
|---|---|---|
| `student_accounts` | `INSERT` صف `provider='google'` | ربط ناجح عبر Google |
| `students` | `UPDATE … SET username = $u WHERE … AND username IS NULL` (**العمود الوحيد**) | ربط ناجح عبر Google (داخل الترانزاكشن)، وبعد إنشاء طالب Google جديد (`setNewStudentUsername`، متسامح) |
| `student_links` | `INSERT` صف | ربط ناجح عبر كلمة المرور (INSERT صريح، **لا** `ON CONFLICT`) |
| `student_google_link_tokens` | `UPDATE … SET expires_at = now() WHERE … used_at IS NULL AND expires_at > now()` | داخل ترانزاكشن الربط: إبطال أي رمز فعّال للسجل (FR-026-أ) |
| `student_profiles` | **(أ)** `UPDATE` واحد: كل من `phone`/`parent_phone` بـ`CASE` للفارغة فقط، و`birth_year = COALESCE(birth_year, $y)`؛ **(ب)** `INSERT … ON CONFLICT DO NOTHING` بالجوال والثاني والسنة لطالب جديد | **(أ)** ربط ناجح بحسب `contactPlan` (FR-024)؛ **(ب)** بعد إنشاء طالب جديد (FR-025) |
| `students` (حراسة قراءة) | قراءة فقط بـ`getStudentLoginState` | مسارا المشرف (FR-030) |
| `student_login_sources` | `INSERT … ON CONFLICT DO NOTHING` (بعد COMMIT، متسامح) | `linked` بعد الربط، `self` بعد إنشاء طالب جديد، `teacher` بعد نجاح credentials أو استهلاك رمز المعلّم |
| `invite_attempts` | `INSERT (ip, endpoint)` | محاولة «شبه تطابق» فاشلة: بصفّ لـIP وصفّ لـ`ip='h:<halaqahId>'` |
| `dev_audit_log` | عبر `logSecurityEvent` | `security.invite_match.{linked,ambiguous,failed}` |
| `privacy_consents` | عبر `recordPrivacyConsent` | كما اليوم عند أي تسجيل ناجح (يشمل الربط) |

**لا كتابة** على `students` عند الربط عدا `username` (Google)، ولا إنشاء صف `student_profiles` عند **الربط** (يجب أن يكون موجوداً أصلاً)، ولا تعديل لاسم السجل أو بياناته المستوردة غير ما ورد في (أ).

## 3. كيانات منطقية (في الذاكرة فقط)

### MatchInput (مُخرَج `parseMatchInput`)

| الحقل | النوع | القواعد |
|---|---|---|
| `phoneKey` | `string` | مفتاح آخر 9 أرقام من الجوال الإلزامي؛ طول الأرقام 7–15 (قاعدة `cleanPhone` نفسها)؛ لا يقبل فارغاً |
| `phoneDigits` | `string` | الرقم المنظَّف (أرقام فقط، بقاعدة `cleanPhone`) — **يُحفظ** في الملف عند اللزوم (FR-024/FR-025) ولا يدخل سجلاً آخر |
| `phoneOwner` | `"student" \| "parent"` | جواب «هذا رقمك أو رقم ولي أمرك؟» (إلزامي) — يحدّد خانة الحفظ: `phone` أو `parent_phone`؛ ولا يؤثر في المقارنة (تُقارَن بالخانتين) |
| `username` | `string` | اسم المستخدم المختار (Google؛ ومسار كلمة المرور يستلمه من `linkUsername`)؛ `^[a-z0-9._-]{3,40}$` |
| `secondPhoneKey` / `secondPhoneDigits` | `string \| null` | اختياري بالقواعد نفسها؛ إن طابق الأول يُهمَل؛ يُقارَن (مرساة الجوال) **ويُحفظ** في الخانة الأخرى |
| `birthYear` | `number \| null` | اختياري؛ عبر `parseBirthYear(raw, currentYear)`؛ أرقام عربية مقبولة؛ خارج المدى ⇒ خطأ تحقق؛ **لازم عملياً لربط سجل بلا جوال**؛ **يُحفظ** في `birth_year` إن كانت فارغة |
| `nameTokens` | `string[]` | من `studentName` عبر `nameTokens` (يجب ≥ 1 كلمة) |

**الخطأ**: رسالة عربية عامة واحدة لكل فشل شكلي («أدخل رقم جوال صحيح»، «سنة الميلاد غير صحيحة»)؛ لا تذكر شيئاً عن السجلات.

### MatchCandidate (مُخرَج `loadMatchCandidates`، لكل سجل مؤهَّل)

| الحقل | المصدر | ملاحظة |
|---|---|---|
| `studentId` | `students.id` | داخلي — لا يُرجَع للعميل أبداً |
| `nameTokens` | `students.name` عبر `nameTokens` | |
| `phoneKeys` | `student_profiles.phone`، `parent_phone` | يستبعد الفارغ؛ مصفوفة 0–2 |
| `birthYear` | `student_profiles.birth_year` | قد يكون `null` |
| `displayName` | `students.name` | يُستعمل **لإشعار المعلّم فقط** |

> لا حقل `active` ولا حقل رموز: الموقوف وذو الرمز مؤهَّلان بلا تمييز.

**المرساة** (مشتقّة في `matchImportedStudent`): `phoneKeys.length ≥ 1` ⇒ مرساة جوال؛ وإلا `birthYear != null` ⇒ مرساة سنة؛ وإلا (اسم فقط) ⇒ لا يطابق أبداً.

### MatchOutcome (مُخرَج `matchImportedStudent`)

```text
{ kind: "linked",    studentId, displayName, contactPlan: { phone: string|null, parentPhone: string|null, birthYear: number|null } }   // planContactSave: ما يُكتب في كل خانة (null = لا كتابة)
{ kind: "ambiguous", count }                       // count ≥ 2، داخلي فقط
{ kind: "none",      nearMiss: boolean }           // nearMiss = وُجد مرشّح اسمه متوافق أو جواله مطابق ولم يُربط
```

لا يُخزَّن ولا يُرجَع للعميل أي حقل منه (FR-013/FR-014).

### RegistrationResult (مُخرَج المُنسِّق، للمسار فقط)

```text
{ status: "bad_code" }
{ status: "invalid_username" }                      // مسار كلمة المرور فقط (FR-027)
{ status: "username_taken" }                        // مسار كلمة المرور فقط (FR-027)
{ status: "rate_limited" }
{ status: "ok", halaqahId, studentId, outcome: "created" | "linked", ambiguous: boolean, recordName?: string }
```

المسار يستعمل `outcome` لقرار حدث `student.created` (عند `created` فقط) ولإشعار المعلّم، ثم يعيد للعميل `{ ok: true }` **بلا** أي منها. (`invalid_username` ⇒ 400 و`username_taken` ⇒ 409، وكلاهما خاص بالاسم المكتوب نفسه.)

## 4. أهلية السجل المستورد للربط (FR-004 + D2 + D3)

السجل **مؤهَّل** ⇔ كل ما يلي صحيح:

1. `students.deleted_at IS NULL`
2. `students.username IS NULL`
3. لا صف في `student_accounts` له `(halaqah_id, student_id)`
4. لا صف في `student_links` له `(teacher_id, student_id)`
5. له صف `student_profiles`
6. له **مرساة**: جوال واحد غير فارغ على الأقل، **أو** سنة ميلاد (شرط تطبيقي للمطابقة، D1). سجل الاسم وحده لا يطابق.

**لا شرط** على `active` (D2: الموقوف يُربط ويبقى موقوفاً) **ولا** على رموز ربط Google (D3: الرمز لا يستثني السجل ويُبطَل عند الربط).

## 5. حالات السجل المستورد (انتقال واحد جديد)

```text
[مستورد، بلا دخول]  --(ربط ذاتي ناجح)-->  [له دخول (حساب Google أو ربط tasjeel) + مصدر "linked" + جوال محفوظ إن لزم + رموزه الفعّالة مُبطَلة]
        ^                                           |
        |------ لا رجوع آلي (تصحيح الخطأ يدوي بأدوات المشرف الحالية) ----|
```

- الانتقال ذرّي (قفل صف + إعادة فحص + إدراج + إبطال رموز + حفظ جوال + COMMIT)؛ المصدر بعد COMMIT.
- من حالة «له دخول» لا يعود مؤهَّلاً أبداً، ولا يُستهلك له رمز ربط (يمنع حسابين لسجل واحد، US5).
- الموقوف يبقى موقوفاً بعد الانتقال.
- السجل المحذوف ناعماً لا يدخل الحالة (US5-2).

### حالة دخول الطالب (`getStudentLoginState`، FR-030)

```text
none      لا username ولا حساب ولا ربط        → المشرف يستطيع تعيين دخول/إصدار رمز
password  username + password_hash            → إعادة تعيين كلمة المرور فقط (بالاسم نفسه)
google    صف student_accounts (+username بلا كلمة مرور) → ممنوع (409 «هذا الطالب لديه حساب»)
link      صف student_links                      → ممنوع (409)
```

## 6. مفاتيح حدّ المحاولات (في `invite_attempts`)

| المفتاح | `ip` | `endpoint` | الحدّ | من يضيف الصف |
|---|---|---|---|---|
| لكل مصدر | عنوان الطالب | `invite-match:google` أو `invite-match:link` | 30/ساعة (مشترك مع فشل رمز الدعوة) | `recordFailedInviteAttempt` القائمة |
| لكل حلقة | `h:<halaqahId>` | `invite-match` | 60/ساعة | `recordHalaqahMatchAttempt` الجديدة |

نافذة العدّ: ساعة؛ التنظيف: 7 أيام (قاعدة `invite_attempts` في `lib/retention-rules.ts`).

## 7. ما يُخزَّن وما لا يُخزَّن (FR-016/FR-018/FR-024/FR-025)

**يُخزَّن (بقرار المالك)**: الجوال المنظَّف والرقم الثاني وسنة الميلاد، **في `student_profiles` فقط** (الخانة بحسب «رقمك أم ولي أمرك»، دون استبدال غير الفارغ؛ وللطالب الجديد صف جديد)؛ واسم المستخدم في `students.username`؛ و`student_login_sources.source` (لا بيانات شخصية).

**لا يُخزَّن أبداً**:
- الاسم المكتوب عند الربط (الاسم يبقى كما كتبه المعلّم)؛ ولا أي من القيم أعلاه خارج `student_profiles`/`students.username`.
- أي قيمة مُدخَلة في `dev_audit_log` أو `invite_attempts` أو أي سجل خادم (لا `identifier` لجوال).
- نتيجة المطابقة التفصيلية (أي حقل فشل) — فقط `reason: "near_miss"`.

## 8. مشتقّ للمعلّم

`GET /api/students/accounts` ⇒ `{ accounts: [{ studentId, source }] }` حيث `studentId` من طلاب الحلقة غير المحذوفين الذين يتحقق لهم أي من: `username IS NOT NULL` أو صف في `student_accounts` أو صف في `student_links`؛ و`source ∈ "self"|"teacher"|"linked"|null` من `student_login_sources` (متسامح؛ `null` للمجهول أو عند غياب الجدول). معرّفات ومصدر فقط، بلا أسماء ولا بيانات.

| `source` | نص العلامة |
|---|---|
| `self` | «سجّل بنفسه» |
| `teacher` | «أعطاه المعلّم» |
| `linked` | «ربط حسابه بسجله» |
| `null` | «لديه حساب» |
