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
