-- صورة المعلّم الشخصية (رابط صورة حساب جوجل). إضافي بحت وقابل للتشغيل المتكرر.
-- NULL = لا صورة، فتظهر الصورة الرمادية الافتراضية.

ALTER TABLE teachers ADD COLUMN IF NOT EXISTS avatar_url TEXT;
