# Data Model: الحلقة المستقلة

**Feature**: `009-standalone-halaqah` | **Date**: 2026-12-14

**مايقريشنان إضافيان فقط، يُكتبان ملفين ولا يُطبَّقان بالنشر** (`scripts/migrate.mjs --apply` بموافقة المالك، T189). **لا حذف، لا إعادة تسمية، لا `DROP NOT NULL`، لا `UPDATE`/`INSERT` لبيانات قائمة.** كل التعليمات `IF NOT EXISTS`. هذا الملف يصف الكيانات والقيود والحالات والجداول القائمة التي نقرؤها/نكتبها. مفاتيح `(halaqah_id, student_id)` تطابق `students(teacher_id, id)` (العمود `teacher_id` يحمل معرّف الحلقة).

## 0. لمحة الملفين

| الملف | يضيف |
|---|---|
| `20261214000000_standalone_halaqah_core` | `halaqahs.standalone_origin` · `attendance.recorded_by_student` · `parents.username/email_is_placeholder/created_by_teacher_id` · `halaqah_features` · `halaqah_permission_grants` · `halaqah_team_events` · `teacher_notice_dismissals` · `teacher_ward_logs` · `halaqah_knights` |
| `20261214010000_standalone_halaqah_extras` | `halaqahs.public_registration_code` · `halaqah_registration_requests` · `halaqah_exam_types` · `halaqah_exam_nominations` · `halaqah_exam_results` · `halaqah_certificates` |

## A. الملف الأول — الأساس

```sql
-- أ.1 علامة «بدأت مستقلة»: تُضبط true داخل attachHalaqahToMosque فقط (D4). الافتراضي false: لا مساس بصف قائم.
ALTER TABLE halaqahs ADD COLUMN IF NOT EXISTS standalone_origin BOOLEAN NOT NULL DEFAULT false;

-- أ.2 وسم من سجّل الحضور من الطلاب (العريف). recorded_by (المعلّم) يبقى NULL لهذه الصفوف.
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS recorded_by_student TEXT;

-- أ.3 حسابات الأولياء التي ينشئها المشرف
ALTER TABLE parents ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE parents ADD COLUMN IF NOT EXISTS email_is_placeholder BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE parents ADD COLUMN IF NOT EXISTS created_by_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS parents_username_key ON parents (lower(username)) WHERE username IS NOT NULL;
```

- `parents.username`: يطابق `^[a-z0-9._-]{3,40}$` (يفرضه الكود؛ لا CHECK لتفادي فشل المايقريشن)، لا يحوي `@` فلا يلتبس بالبريد. فريد بلا حساسية حالة.
- `email_is_placeholder = true` ⇒ `email` قيمة اصطناعية `<username>@parent.invalid` تُخفى من كل واجهة ولا يُرسَل إليها شيء. **أول دخول بلا إقرار** يُشتق من: `created_by_teacher_id IS NOT NULL AND NOT EXISTS (privacy_consents WHERE subject_kind='parent' AND subject_ref=id::text)` (لا عمود إضافي).
- `attendance.recorded_by_student` يحمل `students.id` للعريف؛ ويُضبط معه `checkin_source = 'arif'`.

### أ.4 `halaqah_features` — حالة الميزة وإعدادها لحلقة بلا جامع

```sql
CREATE TABLE IF NOT EXISTS halaqah_features (
  halaqah_id  INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  feature_key TEXT        NOT NULL,
  enabled     BOOLEAN     NOT NULL,
  config      JSONB       NOT NULL DEFAULT '{}',
  updated_by  INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (halaqah_id, feature_key)
);
```

- **لا صف = «مفعّلة» للميزة التي `standalone.status = 'ready'`** (قرار 15، FR-010)؛ والصف يكسر الافتراض (الاختيار المحفوظ يتقدّم دائماً). لا backfill: الحلقات القائمة تُفعَّل لها المتاحات تلقائياً بغياب الصفوف.
- ميزة `soon/deferred/mosque_only` لا تُفعَّل حتى لو وُجد صف (الحلّال يتجاهله).
- بعد الانضمام لجامع: الصفوف تبقى (FR-048) وتُتجاهل لميزات نطاق `both`، وتبقى سارية لميزة `standalone`-فقط (`knights`).
- `config` يحمل إعدادات الميزات (review_tracks، discipline، error_grading، `knights.weights`) بالصيغة نفسها لإعداداتها عند الجامع (الدستور III).

### أ.5 `halaqah_permission_grants` — تجاوزات الصلاحيات (معلّم/طالب)

```sql
CREATE TABLE IF NOT EXISTS halaqah_permission_grants (
  halaqah_id     INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  subject_kind   TEXT        NOT NULL CHECK (subject_kind IN ('teacher', 'student')),
  subject_id     TEXT        NOT NULL,          -- teachers.id::text | students.id
  permission_key TEXT        NOT NULL,
  granted        BOOLEAN     NOT NULL,
  granted_by     INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (halaqah_id, subject_kind, subject_id, permission_key)
);
CREATE INDEX IF NOT EXISTS halaqah_permission_grants_subject_idx
  ON halaqah_permission_grants (halaqah_id, subject_kind, subject_id);
```

- **صف = تجاوز صريح فقط.** القيمة الفعّالة = `granted` إن وُجد الصف وإلا `baseline` من السجل: معلّم ← `defaultForTeacher`، طالب ← `defaultForStudent` (false لكل صلاحيات الطالب).
- `subject_id` متعدد الأشكال بلا مفتاح أجنبي (معلّم أو طالب)؛ سلامته بالكود: المنح لا يمرّ إلا بعد التحقق أن الهدف ينتمي لحلقة المنفّذ (`teachers.halaqah_id` / `students.teacher_id`) وأن الطالب فعّال غير محذوف وله حساب دخول.
- **التنظيف عند فكّ دخول الطالب** (008): `DELETE FROM halaqah_permission_grants WHERE halaqah_id=$1 AND subject_kind='student' AND subject_id=$2` داخل `unlinkStudentLogin` (T084). الإيقاف/الحذف الناعم لا يمسح الصفوف: الحلّال يفحص `students.active AND deleted_at IS NULL` ووجود الدخول لحظة الطلب (FR-064).
- **عدد العرفاء** = عدد `DISTINCT subject_id` لطلاب لهم `granted=true` على أي صلاحية طالب **وفعّالين** الآن (غير محذوفين، `active`، لهم دخول) — يُحسب تحت قفل الحلقة (D7).
- **التخفيض إلى معلّم**: تُحذف (`DELETE` وقت التشغيل داخل الترانزاكشن) صفوف `subject_kind='teacher'` لذلك المعلّم، فيرجع إلى `defaultForTeacher` (مجموعة التدريس) كأي معلّم جديد (D3، قرار المالك 27).

### أ.6 `halaqah_team_events` — سجل الفريق الذي يراه المشرف

```sql
CREATE TABLE IF NOT EXISTS halaqah_team_events (
  id               BIGSERIAL   PRIMARY KEY,
  halaqah_id       INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  actor_teacher_id INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  kind             TEXT        NOT NULL,
  subject_kind     TEXT,                  -- 'teacher' | 'student' | 'parent' | 'feature' | NULL
  subject_id       TEXT,
  detail           JSONB       NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS halaqah_team_events_halaqah_idx ON halaqah_team_events (halaqah_id, created_at DESC);
```

- `kind` ∈ {`permission.grant`, `permission.revoke`, `supervisor.promote`, `supervisor.demote`, `feature.enable`, `feature.disable`, `account.parent_create`, `account.parent_reset`, `account.parent_link`, `account.student_create`, `registration.accept`, `registration.reject`}. الأسماء في ثابت واحد `TEAM_EVENT_KINDS` (`lib/team/events-db.ts`).
- `detail` بلا بيانات شخصية: مفاتيح (`permissionKey`، `featureKey`، `halaqahId`…) ومعرّفات؛ **لا** اسم طالب/مستخدم/كلمة/بريد (FR-052).

### أ.7 `teacher_notice_dismissals` — إشعار «مرة واحدة» (FR-108)

```sql
CREATE TABLE IF NOT EXISTS teacher_notice_dismissals (
  teacher_id   INTEGER     NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  notice_key   TEXT        NOT NULL,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (teacher_id, notice_key)
);
```

مفتاح الإشعار الأول: `open_registration_2026_12`. المشرف الجديد/الحلقة الجديدة يرى الإشعار تلقائياً لغياب صف الإغلاق.

### أ.8 `teacher_ward_logs` — الورد الشخصي للمعلّم

```sql
CREATE TABLE IF NOT EXISTS teacher_ward_logs (
  id               SERIAL      PRIMARY KEY,
  halaqah_id       INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  teacher_id       INTEGER     NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  date             TEXT        NOT NULL CHECK (date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  hifz_from        INTEGER, hifz_to INTEGER, review_from INTEGER, review_to INTEGER,
  hifz_from_surah  INTEGER, hifz_from_ayah INTEGER, hifz_to_surah INTEGER, hifz_to_ayah INTEGER,
  review_segments  JSONB,                       -- [{fromSurah,fromAyah,toSurah,toAyah,fromPage,toPage}] أو NULL
  note             TEXT        NOT NULL DEFAULT '',
  status           TEXT        NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'approved', 'needs_revision')),
  review_note      TEXT,
  reviewed_by      INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teacher_ward_logs_teacher_idx ON teacher_ward_logs (teacher_id, date DESC);
CREATE INDEX IF NOT EXISTS teacher_ward_logs_follow_idx  ON teacher_ward_logs (halaqah_id, status, created_at DESC);
```

- **انتقالات الحالة**: `new → approved | needs_revision`؛ `needs_revision → (المعلّم يعدّل ويعيد) new`؛ `approved` نهائية (لا إعادة فتح في هذه النسخة). الاعتماد للمشرف وحده (FR-038).
- **لا يُقرأ أي استعلام قائم** (`ward_logs`، لوحة الشرف، التقارير، `/api/v1`، webhooks، الإشعارات) هذا الجدول (SC-008/FR-041). يُثبَّت باختبار ساكن يمسح مراجع `teacher_ward_logs` خارج الملفات المسموحة.
- بقاؤه عند إيقاف المعلّم/حذف طالب/تعطيل ميزة: لا شيء يحذفه (FR-040). الحذف الوحيد بـ`ON DELETE CASCADE` عند حذف حساب المعلّم نفسه (حذف بيانات مطلوب نظامياً).

### أ.9 `halaqah_knights` — سجل الفرسان (تاريخي لا يُحذف)

```sql
CREATE TABLE IF NOT EXISTS halaqah_knights (
  halaqah_id    INTEGER      NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  period_kind   TEXT         NOT NULL CHECK (period_kind IN ('week', 'month')),
  period_start  TEXT         NOT NULL CHECK (period_start ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  period_end    TEXT         NOT NULL CHECK (period_end   ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  student_id    TEXT         NOT NULL,
  student_name  TEXT         NOT NULL,                -- لقطة: تبقى ولو غُيّر/حُذف الطالب
  score         NUMERIC(10,2) NOT NULL,
  hifz_pages    INTEGER      NOT NULL,
  review_pages  INTEGER      NOT NULL,
  active_days   INTEGER      NOT NULL,
  weights       JSONB        NOT NULL,                -- {hifz, review} وقت الحساب (FR-115)
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (halaqah_id, period_kind, period_start, student_id)
);
CREATE INDEX IF NOT EXISTS halaqah_knights_history_idx ON halaqah_knights (halaqah_id, period_kind, period_start DESC);
```

- بلا مفتاح أجنبي إلى `students` عمداً (سجل تاريخي لا يتأثر بحذف الطالب؛ `replaceStudents` قد يعيد بناء الصفوف).
- **فرسان مشتركون** = أكثر من صف لنفس `(halaqah, kind, period_start)`.
- **ثابت بعد الكتابة**: `INSERT … ON CONFLICT DO NOTHING`؛ تعديل الأوزان لاحقاً لا يعيد كتابة صف (FR-115/SC-033).
- فترة بلا ورد معتمد ⇒ لا صفوف (لا فارس)، والحلّال يعرف أنها «حُسبت» بأن الفترة مغلقة بغير حاجة لصف علامة: **تُعاد حسابتها عند كل قراءة** (استعلام مجمَّع رخيص) إلى أن يوجد فائز.

## B. الملف الثاني — المميزات المكيَّفة

```sql
ALTER TABLE halaqahs ADD COLUMN IF NOT EXISTS public_registration_code TEXT UNIQUE;
```

رمز عام غير قابل للتخمين (≥ 10 محارف `base64url`، يُولَّد كسولاً عند أول تفعيل، ويتجدد من المشرف فيتوقف القديم فوراً). **لا يُكشف رقم الحلقة** في أي رابط عام.

```sql
CREATE TABLE IF NOT EXISTS halaqah_registration_requests (
  id               SERIAL      PRIMARY KEY,
  halaqah_id       INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  student_name     TEXT        NOT NULL,
  phone            TEXT        NOT NULL DEFAULT '',
  birth_year       SMALLINT,
  level            TEXT,
  status           TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  consent_at       TIMESTAMPTZ NOT NULL,                       -- إقرار الخصوصية بوقته (الدستور II)
  decided_by       INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  decided_at       TIMESTAMPTZ,
  student_id       TEXT,                                       -- الطالب المنشأ عند القبول
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS halaqah_registration_requests_idx ON halaqah_registration_requests (halaqah_id, status, created_at DESC);
```

- `pending → accepted | rejected` بتحديث شرطي `WHERE status='pending'` ⇒ المعالجة المتزامنة تنجح مرة وتُرجع «عولج سابقاً» (حالة الحافة).
- بقاء الطلبات عند إغلاق الرابط/تعطيل الميزة (FR-106).

### ب.2 الاختبارات والشهادات (موازية لجداول الجامع، بلا لجنة ولا جلسات)

```sql
CREATE TABLE IF NOT EXISTS halaqah_exam_types (
  id SERIAL PRIMARY KEY,
  halaqah_id INTEGER NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  juz_count INTEGER NOT NULL DEFAULT 1 CHECK (juz_count BETWEEN 1 AND 30),
  max_score INTEGER NOT NULL DEFAULT 100 CHECK (max_score BETWEEN 1 AND 1000),
  pass_mark INTEGER NOT NULL DEFAULT 60 CHECK (pass_mark BETWEEN 1 AND 1000),
  error_rules JSONB NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (pass_mark <= max_score),
  UNIQUE (halaqah_id, name)
);
CREATE TABLE IF NOT EXISTS halaqah_exam_nominations (
  id SERIAL PRIMARY KEY,
  halaqah_id INTEGER NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  exam_type_id INTEGER NOT NULL REFERENCES halaqah_exam_types(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  juz_from INTEGER NOT NULL CHECK (juz_from BETWEEN 1 AND 30),
  juz_to INTEGER NOT NULL CHECK (juz_to BETWEEN 1 AND 30),
  nominated_by INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'withdrawn')),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (juz_from <= juz_to),
  FOREIGN KEY (halaqah_id, student_id) REFERENCES students(teacher_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS halaqah_exam_nominations_active_unique
  ON halaqah_exam_nominations (halaqah_id, student_id, exam_type_id, juz_from, juz_to) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS halaqah_exam_results (
  id SERIAL PRIMARY KEY,
  nomination_id INTEGER NOT NULL UNIQUE REFERENCES halaqah_exam_nominations(id) ON DELETE CASCADE,
  halaqah_id INTEGER NOT NULL,
  student_id TEXT NOT NULL,
  exam_date DATE NOT NULL DEFAULT CURRENT_DATE,
  juz_from INTEGER NOT NULL, juz_to INTEGER NOT NULL,
  max_score INTEGER NOT NULL, pass_mark INTEGER NOT NULL,
  errors JSONB NOT NULL DEFAULT '{}',
  score INTEGER NOT NULL CHECK (score >= 0),
  passed BOOLEAN NOT NULL,
  examiner_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  notes TEXT NOT NULL DEFAULT '',
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (halaqah_id, student_id) REFERENCES students(teacher_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS halaqah_exam_results_student_idx ON halaqah_exam_results (halaqah_id, student_id, published_at DESC);
CREATE TABLE IF NOT EXISTS halaqah_certificates (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  halaqah_id INTEGER NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  student_id TEXT,
  holder_name TEXT NOT NULL,            -- لقطة اسم الطالب (الاسم الرئيسي، قرار 8)
  issuer_line TEXT NOT NULL,            -- «اسم الحلقة + أسماء المشرفين» لقطة وقت الإصدار
  title TEXT NOT NULL DEFAULT '',
  result_id INTEGER REFERENCES halaqah_exam_results(id) ON DELETE SET NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  issued_at DATE NOT NULL DEFAULT CURRENT_DATE,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

- **المشرف هو الممتحِن**؛ لا جلسات ولا لجنة (FR-043). النتيجة مسوّدة حتى `published_at` فتصل للطالب وولي الأمر.
- `GET /api/verify/[code]` يتحقق في `certificates` أولاً ثم `halaqah_certificates` (نفس شكل الرد).

## C. جداول قائمة نقرؤها/نكتبها

| الجدول | الاستعمال | القراءة/الكتابة |
|---|---|---|
| `halaqahs` | `mosque_id`, `standalone_origin`, `public_registration_code`, `name` | قراءة؛ كتابة `standalone_origin` في `attachHalaqahToMosque`، والرمز العام |
| `teachers` | `role`, `deactivated_at`, `session_version`, `created_at` | كتابة `role` + `session_version` في الترقية/التخفيض فقط |
| `memberships` | `role` للمعلّم | كتابة (مزامنة الدور) في الترانزاكشن نفسها |
| `students` | `active`, `deleted_at`, `username` | قراءة؛ إدراج/تحديث عبر `upsertStudent`/`setStudentCredentials` |
| `ward_logs` + `ward_review_segments` | درجة الفارس (معتمد فقط) | قراءة فقط |
| `attendance` | أيام الانعقاد، انضباط الحضور، تسجيل العريف | قراءة + كتابة العريف عبر دالة منفصلة |
| `parents` + `parent_children` + `privacy_consents` | حساب الولي وربطه وإقراره | كتابة |
| `users` | هوية الولي (بريد `NULL`) | كتابة عبر `ensureParentIdentity` |
| `student_login_sources` | مصدر `teacher` للطالب الذي أنشأه المشرف | كتابة عبر `recordLoginSource` |
| `dev_audit_log` | حدث الأمان `security.*` | كتابة عبر `logSecurityEvent` (بلا كلمات/أسماء) |

## D. ثوابت وإعدادات (ليست جداول)

| الثابت | الموضع الواحد | القيمة |
|---|---|---|
| `MAX_SUPERVISORS` | `lib/team/limits.ts` | 3 (قابل للتأكيد 2/3) |
| `MAX_ARIFS` | `lib/team/limits.ts` | 3 |
| `DEFAULT_KNIGHT_WEIGHTS` | `lib/knights/score.ts` | `{ hifz: 1, review: 1 }` — تجاوز اختياري بالحلقة: `halaqah_features.config.weights` للمفتاح `knights` |
| `OPEN_REGISTRATION_NOTICE_KEY` | `lib/team/notices.ts` | `open_registration_2026_12` |

## E. الحالات والانتقالات

| الكيان | الحالات | قواعد |
|---|---|---|
| ميزة الحلقة | مفعّلة/معطّلة (أو غياب = افتراضي) | التعطيل لا يحذف بيانات؛ الانضمام لجامع يوقف أثر الصفوف (لميزات `both`) |
| تجاوز صلاحية | granted true/false (أو غياب) | يسري عند الطلب التالي؛ يُسجَّل في `halaqah_team_events` |
| دور المعلّم | `assistant` ⇄ `supervisor` | ترقية: قفل الحلقة + سقف 3؛ تخفيض: ≥ مشرف واحد يبقى + إبطال جلسات + مسح تجاوزاته (يبدأ بمجموعة التدريس) |
| ورد شخصي | new → approved \| needs_revision؛ needs_revision → new | الاعتماد للمشرف فقط |
| طلب تسجيل عام | pending → accepted \| rejected | تحديث شرطي ذرّي |
| فارس الفترة | مكتوب مرة واحدة (غير قابل للتغيير) | مشتركون = عدة صفوف |
