-- شعار الجامع: صورة WebP مُعاد ترميزها على الخادم (≤ ١ ميغابايت) تُخزَّن بجانب سجل الجامع،
-- وبجانب طلب التسجيل المعلّق لتنتقل إلى الجامع عند موافقة المطوّر.
-- إضافي بحت وقابل للتشغيل المتكرر. NULL = لا شعار، فيظهر الحرف الأول من اسم الجامع.

ALTER TABLE mosques ADD COLUMN IF NOT EXISTS logo_bytes BYTEA
  CHECK (logo_bytes IS NULL OR octet_length(logo_bytes) <= 1048576);
ALTER TABLE mosques ADD COLUMN IF NOT EXISTS logo_mime TEXT
  CHECK (logo_mime IS NULL OR logo_mime = 'image/webp');
ALTER TABLE mosques ADD COLUMN IF NOT EXISTS logo_updated_at TIMESTAMPTZ;

ALTER TABLE mosque_registration_requests ADD COLUMN IF NOT EXISTS logo_bytes BYTEA
  CHECK (logo_bytes IS NULL OR octet_length(logo_bytes) <= 1048576);
ALTER TABLE mosque_registration_requests ADD COLUMN IF NOT EXISTS logo_mime TEXT
  CHECK (logo_mime IS NULL OR logo_mime = 'image/webp');
