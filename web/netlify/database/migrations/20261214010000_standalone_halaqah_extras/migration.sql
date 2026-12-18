-- 009 الحلقة المستقلة — الملف الثاني (المميزات المكيَّفة: التسجيل العام والاختبارات والشهادات).
-- إضافي فقط (IF NOT EXISTS) ويأتي بعد الملف الأول (20261214000000). (halaqah_id, student_id) يطابق
-- students(teacher_id, id). يُكتب كملف فقط ولا يُطبَّق إلا بموافقة صريحة من المالك.

-- ب.1 رمز التسجيل العام: غير قابل للتخمين، يُولَّد كسولاً من الكود، ولا يُكشف رقم الحلقة في أي رابط عام.
ALTER TABLE halaqahs ADD COLUMN IF NOT EXISTS public_registration_code TEXT UNIQUE;

CREATE TABLE IF NOT EXISTS halaqah_registration_requests (
  id           SERIAL      PRIMARY KEY,
  halaqah_id   INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  student_name TEXT        NOT NULL,
  phone        TEXT        NOT NULL DEFAULT '',
  birth_year   SMALLINT,
  level        TEXT,
  status       TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  consent_at   TIMESTAMPTZ NOT NULL,
  decided_by   INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  decided_at   TIMESTAMPTZ,
  student_id   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS halaqah_registration_requests_idx
  ON halaqah_registration_requests (halaqah_id, status, created_at DESC);

-- ب.2 الاختبارات والشهادات: جداول موازية لجداول الجامع، بلا لجنة ولا جلسات (المشرف هو الممتحِن).
CREATE TABLE IF NOT EXISTS halaqah_exam_types (
  id          SERIAL      PRIMARY KEY,
  halaqah_id  INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL,
  juz_count   INTEGER     NOT NULL DEFAULT 1 CHECK (juz_count BETWEEN 1 AND 30),
  max_score   INTEGER     NOT NULL DEFAULT 100 CHECK (max_score BETWEEN 1 AND 1000),
  pass_mark   INTEGER     NOT NULL DEFAULT 60 CHECK (pass_mark BETWEEN 1 AND 1000),
  error_rules JSONB       NOT NULL DEFAULT '{}',
  active      BOOLEAN     NOT NULL DEFAULT true,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (pass_mark <= max_score),
  UNIQUE (halaqah_id, name)
);

CREATE TABLE IF NOT EXISTS halaqah_exam_nominations (
  id           SERIAL      PRIMARY KEY,
  halaqah_id   INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  exam_type_id INTEGER     NOT NULL REFERENCES halaqah_exam_types(id) ON DELETE CASCADE,
  student_id   TEXT        NOT NULL,
  juz_from     INTEGER     NOT NULL CHECK (juz_from BETWEEN 1 AND 30),
  juz_to       INTEGER     NOT NULL CHECK (juz_to BETWEEN 1 AND 30),
  nominated_by INTEGER     NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  status       TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'withdrawn')),
  note         TEXT        NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (juz_from <= juz_to),
  FOREIGN KEY (halaqah_id, student_id) REFERENCES students(teacher_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS halaqah_exam_nominations_active_unique
  ON halaqah_exam_nominations (halaqah_id, student_id, exam_type_id, juz_from, juz_to) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS halaqah_exam_results (
  id            SERIAL      PRIMARY KEY,
  nomination_id INTEGER     NOT NULL UNIQUE REFERENCES halaqah_exam_nominations(id) ON DELETE CASCADE,
  halaqah_id    INTEGER     NOT NULL,
  student_id    TEXT        NOT NULL,
  exam_date     DATE        NOT NULL DEFAULT CURRENT_DATE,
  juz_from      INTEGER     NOT NULL,
  juz_to        INTEGER     NOT NULL,
  max_score     INTEGER     NOT NULL,
  pass_mark     INTEGER     NOT NULL,
  errors        JSONB       NOT NULL DEFAULT '{}',
  score         INTEGER     NOT NULL CHECK (score >= 0),
  passed        BOOLEAN     NOT NULL,
  examiner_id   INTEGER     NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  notes         TEXT        NOT NULL DEFAULT '',
  published_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (halaqah_id, student_id) REFERENCES students(teacher_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS halaqah_exam_results_student_idx
  ON halaqah_exam_results (halaqah_id, student_id, published_at DESC);

-- holder_name: لقطة اسم الطالب (الاسم الرئيسي في الشهادة)؛ issuer_line: «اسم الحلقة — أسماء المشرفين» لقطة وقت الإصدار.
CREATE TABLE IF NOT EXISTS halaqah_certificates (
  id          SERIAL      PRIMARY KEY,
  code        TEXT        NOT NULL UNIQUE,
  halaqah_id  INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  student_id  TEXT,
  holder_name TEXT        NOT NULL,
  issuer_line TEXT        NOT NULL,
  title       TEXT        NOT NULL DEFAULT '',
  result_id   INTEGER     REFERENCES halaqah_exam_results(id) ON DELETE SET NULL,
  payload     JSONB       NOT NULL DEFAULT '{}',
  issued_at   DATE        NOT NULL DEFAULT CURRENT_DATE,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
