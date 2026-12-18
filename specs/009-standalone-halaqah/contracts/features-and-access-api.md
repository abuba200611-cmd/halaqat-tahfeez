# العقد: `/api/halaqah/features` و`/api/halaqah/access`

الحلقة من الجلسة حصراً. CSRF المركزي. كل التغييرات تمنع «عرض كـ» (`guardImpersonation`).

## `GET /api/halaqah/access` (أي معلّم)
```jsonc
{
  "role": "supervisor" | "assistant",
  "permissionScoped": true,            // false ⇒ حلقة جامع أصلية: الواجهة لا تُصفّي
  "features": { "discipline": true, "reports": true, "knights": true },    // حالة فعلية لكل ميزة متاحة للحلقة
  "permissions": { "wards.record": true, "wards.review": false },          // فعّالة (المشرف: كلها true)
  "mosque": { "id": 1, "name": "…" } | null
}
```
`401` بلا جلسة. لا بيانات شخصية.

## `GET /api/halaqah/features` (مشرف الحلقة فقط)
`200 { cards: [{ key, nameAr, descriptionAr, status: "ready"|"soon", enabled: boolean, toggleable: boolean }] }` بترتيب السجل؛ **لا** تظهر `mosque_only`/`deferred`.
- `403` لغير المشرف (`halaqah.features`)؛ `404 { error: "إعدادات الميزات تتولاها إعدادات الجامع" }` لحلقة بجامع.

## `PATCH /api/halaqah/features` (مشرف)
جسم: `{ key: string, enabled: boolean }`.
- `200 { ok: true, enabled }` · `400` مفتاح غير معروف · `409 { code: "FEATURE_SOON" }` لميزة `soon` · `404` لميزة `mosque_only/deferred` أو حلقة جامع · `403` لغير المشرف · `429` حدّ المعدّل `halaqah-features:<teacherId>` 60/ساعة.
- الأثر: `halaqah_features` upsert؛ لا مساس ببيانات الميزة (FR-008)؛ حدث `halaqah.feature_change` + صف في `halaqah_team_events` (`feature.enable|disable`).
- يسري عند الطلب التالي لأي عضو (لا ذاكرة مؤقتة عبر الطلبات).
