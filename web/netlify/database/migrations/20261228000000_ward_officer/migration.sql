-- 009: «مسؤول الأوراد» (قرار المالك 2026-12-28): طالب يختاره المشرف يسجّل ورد زميل نسيه فيُحفظ معتمداً فوراً،
-- ثم يراجعه المعلّم. صف لكل ورد سجّله مسؤول: من سجّله ومن راجعه. إضافي فقط؛ ward_logs لا تُمسّ.
CREATE TABLE IF NOT EXISTS ward_officer_records (
  ward_log_id        INTEGER     PRIMARY KEY REFERENCES ward_logs(id) ON DELETE CASCADE,
  halaqah_id         INTEGER     NOT NULL REFERENCES halaqahs(id) ON DELETE CASCADE,
  -- بلا مفتاح أجنبي: حذف الطالب المسؤول لا يمحو أثر من سجّل ورد زميله
  officer_student_id TEXT        NOT NULL,
  officer_name       TEXT        NOT NULL,
  recorded_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  checked_by         INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  checked_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ward_officer_records_halaqah_idx
  ON ward_officer_records (halaqah_id, checked_at);
