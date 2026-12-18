# العقد: فارس الأسبوع/الشهر ولوحة المتميزين

للمعلّم والمشرف فقط (`open` للمعلّم النشط) بعد ميزة `knights` مفعّلة. الحلقة من الجلسة. **لا مسار** للطالب/الولي/`/api/v1`/webhooks (FR-119، FR-127).

## `GET /api/halaqah/knights`
`200 { current: { week: KnightPeriod|null, month: KnightPeriod|null }, history: { week: KnightPeriod[], month: KnightPeriod[] } }`
حيث `KnightPeriod = { periodStart, periodEnd, knights: [{ studentName, score, hifzPages, reviewPages, activeDays }], closed: boolean }`.
- «الحالي» = آخر فترة **انتهت تقويمياً**؛ قبل انقضاء **٣ أيام** بعد `periodEnd` يظهر الفارس في `current` بـ`closed:false` (**مؤقت**) ولا يُكتب في السجل؛ بعد المهلة يُثبَّت في السجل ويُقرأ منه (`closed:true`).
- يفعّل الاستدعاء `ensureClosedKnights`: يملأ كسولاً **آخر ١٢ فترة نهائية** (بعد مهلة السماح) لكل من أسبوع/شهر، ولا قبل أول ورد معتمد في الحلقة، ولا فترة بلا ورد معتمد.
- `404 { code:"FEATURE_DISABLED" }` للميزة المعطّلة؛ `409`/`404` لمن ليس بحلقة `permissionScoped`.

## `GET /api/halaqah/knights/board?period=week|month&start=YYYY-MM-DD`
`200 { periodStart, periodEnd, classDays: number, rows: [{ studentId, name, score, hifzPages, reviewPages, activeDays, attendanceRate: number|null, lateCount: number, recitationRegularity: number|null }], empty: boolean }`.
- `start` افتراضه الفترة الحالية؛ تنسيق صارم وإلا `400`. الفرز يتم في العميل.
- نسبة الحضور = (حاضر+متأخر) ÷ الأيام المحسوبة للطالب بقاعدة `summarizeAttendance` في `lib/attendance.ts` (الأيام المحسوبة = يوم بصفّ مخزَّن (أي من الحالات الأربع) أو حضور ضمني (يوم فيه ورد بلا صفّ)؛ المستأذن يُحسب يوماً بلا حضور ولا غياب)، و`lateCount` عدد أيام «متأخر» منفصلاً (قرار 31)؛ لا أثر للحضور على اختيار الفارس.
- نسبة الحضور وانتظام التسميع `null` عند `classDays = 0` (واجهة: «لا بيانات»).
- لا يُحتسب موقوف/محذوف/ورد غير معتمد (FR-124).