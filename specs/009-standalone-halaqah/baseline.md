# خط الأساس (T001)

**التاريخ**: 2026-12-14 | **الفرع**: `009-standalone-halaqah` (worktree `D:\FromC\halaqat-009`) | **قبل أي تعديل في `web/`** (بعد `npm ci` فقط)

المساحة الحرة على C: قبل البناء 24.5 GB (المطلوب > 1.5 GB)؛ حُذف `web/.next` بعده.

| الفحص (من `web/`) | النتيجة |
|---|---|
| `npx tsc --noEmit` | نجح، 0 أخطاء |
| `npx eslint .` | نجح، **0 أخطاء و21 تحذيراً** سابقة (انظر أدناه) |
| `npx vitest run` | نجح: **250 ملف اختبار، 3103 اختباراً** كلها ناجحة (≈ 29 ث) |
| `npm run build` | نجح (Next.js 16.4.6 Turbopack): تجميع 23 ث، 236/236 صفحة |

## تحذيرات eslint السابقة (21، لا أخطاء)

- `@next/next/no-location-assign-relative-destination` (استعمال `window.location.href/assign` لمسارات داخلية) في عدة مكوّنات/صفحات عميل.
- `@typescript-eslint/no-unused-vars` لمعاملات بادئتها `_` في ملفات اختبار/محاكاة (مثل `_mosqueId`, `_featureKey`, `_callback`, `_url`, `_init`, `_args`) ولمتغيرات محاكاة جلسة (`clearSessionCookie`, `readSessionCookie`, `writeSessionCookie`).

قاعدة المقارنة لباقي الدفعات: **لا أخطاء جديدة، ولا تحذيرات جديدة في الملفات المضافة/المعدَّلة**، وعدد الاختبارات ≥ 3103 وكلها ناجحة.

## ملاحظات تثبيت

- `npm ci` يُنفَّذ بأداة PowerShell (Bash يفشل بالرمز 127). ظهر تحذير `allow-scripts` لحزمتين (`@sentry/cli`, `unrs-resolver`) وتحذيرات `npm audit` السابقة؛ بلا تأثير على الفحوص.
