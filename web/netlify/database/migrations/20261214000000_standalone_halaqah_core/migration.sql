-- 009 الحلقة المستقلة — الملف الأول (الأساس). إضافي فقط: جداول وأعمدة جديدة بـIF NOT EXISTS،
-- بلا حذف ولا إعادة تسمية ولا تعديل لبيانات قائمة. (halaqah_id, student_id) يطابق students(teacher_id, id)
-- كما في student_login_sources؛ halaqahs.id من نوع INTEGER.
-- يُكتب كملف فقط: لا يُطبَّق إلا على نسخة QA المعزولة، وعلى الإنتاج بموافقة صريحة من المالك.

-- أ.1 علامة «بدأت مستقلة»: تُضبط true داخل attachHalaqahToMosque فقط. الافتراضي false فلا يُمسّ صف قائم.
ALTER TABLE halaqahs ADD COLUMN IF NOT EXISTS standalone_origin BOOLEAN NOT NULL DEFAULT false;

-- أ.2 وسم من سجّل الحضور من الطلاب (العريف). recorded_by (المعلّم) يبقى NULL لهذه الصفوف.
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS recorded_by_student TEXT;

-- أ.3 حسابات الأولياء التي ينشئها المشرف: اسم دخول لاتيني (يفرضه الكود) + علامة البريد الاصطناعي + من أنشأه.
ALTER TABLE parents ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE parents ADD COLUMN IF NOT EXISTS email_is_placeholder BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE parents ADD COLUMN IF NOT EXISTS created_by_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS parents_username_key ON parents (lower(username)) WHERE username IS NOT NULL;

-- أ.4 حالة الميزة وإعدادها لحلقة بلا جامع. لا صف = «مفعّلة» للميزة الجاهزة؛ الصف يكسر الافتراض.
CREATE TABLE IF NOT EXISTS halaqah_features (
  halaqah_id  INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  feature_key TEXT        NOT NULL,
  enabled     BOOLEAN     NOT NULL,
  config      JSONB       NOT NULL DEFAULT '{}',
  updated_by  INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (halaqah_id, feature_key)
);

-- أ.5 تجاوزات الصلاحيات الفردية (معلّم/طالب). صف = تجاوز صريح فقط؛ غيابه = القيمة الأساسية من السجل.
-- subject_id متعدد الأشكال (teachers.id::text | students.id) بلا مفتاح أجنبي؛ سلامته بالكود.
CREATE TABLE IF NOT EXISTS halaqah_permission_grants (
  halaqah_id     INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  subject_kind   TEXT        NOT NULL CHECK (subject_kind IN ('teacher', 'student')),
  subject_id     TEXT        NOT NULL,
  permission_key TEXT        NOT NULL,
  granted        BOOLEAN     NOT NULL,
  granted_by     INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (halaqah_id, subject_kind, subject_id, permission_key)
);
CREATE INDEX IF NOT EXISTS halaqah_permission_grants_subject_idx
  ON halaqah_permission_grants (halaqah_id, subject_kind, subject_id);

-- أ.6 سجل الفريق الذي يراه المشرف. detail بلا بيانات شخصية (معرّفات ومفاتيح فقط).
CREATE TABLE IF NOT EXISTS halaqah_team_events (
  id               BIGSERIAL   PRIMARY KEY,
  halaqah_id       INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  actor_teacher_id INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  kind             TEXT        NOT NULL,
  subject_kind     TEXT,
  subject_id       TEXT,
  detail           JSONB       NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS halaqah_team_events_halaqah_idx ON halaqah_team_events (halaqah_id, created_at DESC);

-- أ.7 إشعار «مرة واحدة» (يُغلقه المشرف فلا يتكرر).
CREATE TABLE IF NOT EXISTS teacher_notice_dismissals (
  teacher_id   INTEGER     NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  notice_key   TEXT        NOT NULL,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (teacher_id, notice_key)
);

-- أ.8 الورد الشخصي للمعلّم: جدول منفصل تماماً عن ward_logs (لا استعلام قائم يقرؤه).
-- انتقالات الحالة: new → approved | needs_revision؛ needs_revision → new؛ approved نهائية.
CREATE TABLE IF NOT EXISTS teacher_ward_logs (
  id               SERIAL      PRIMARY KEY,
  halaqah_id       INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  teacher_id       INTEGER     NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  date             TEXT        NOT NULL CHECK (date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  hifz_from        INTEGER,
  hifz_to          INTEGER,
  review_from      INTEGER,
  review_to        INTEGER,
  hifz_from_surah  INTEGER,
  hifz_from_ayah   INTEGER,
  hifz_to_surah    INTEGER,
  hifz_to_ayah     INTEGER,
  review_segments  JSONB,
  note             TEXT        NOT NULL DEFAULT '',
  status           TEXT        NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'approved', 'needs_revision')),
  review_note      TEXT,
  reviewed_by      INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teacher_ward_logs_teacher_idx ON teacher_ward_logs (teacher_id, date DESC);
CREATE INDEX IF NOT EXISTS teacher_ward_logs_follow_idx  ON teacher_ward_logs (halaqah_id, status, created_at DESC);

-- أ.9 سجل الفرسان التاريخي (أسبوع/شهر). بلا مفتاح أجنبي إلى students عمداً: لقطة لا تتأثر بحذف الطالب.
-- ثابت بعد الكتابة (INSERT ... ON CONFLICT DO NOTHING من الكود).
CREATE TABLE IF NOT EXISTS halaqah_knights (
  halaqah_id    INTEGER       NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  period_kind   TEXT          NOT NULL CHECK (period_kind IN ('week', 'month')),
  period_start  TEXT          NOT NULL CHECK (period_start ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  period_end    TEXT          NOT NULL CHECK (period_end   ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  student_id    TEXT          NOT NULL,
  student_name  TEXT          NOT NULL,
  score         NUMERIC(10,2) NOT NULL,
  hifz_pages    INTEGER       NOT NULL,
  review_pages  INTEGER       NOT NULL,
  active_days   INTEGER       NOT NULL,
  weights       JSONB         NOT NULL,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
  PRIMARY KEY (halaqah_id, period_kind, period_start, student_id)
);
CREATE INDEX IF NOT EXISTS halaqah_knights_history_idx ON halaqah_knights (halaqah_id, period_kind, period_start DESC);
