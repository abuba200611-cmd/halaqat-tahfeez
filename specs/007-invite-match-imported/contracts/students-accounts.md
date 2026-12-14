# العقد: `GET /api/students/accounts` (مسار جديد للقراءة)

**الملف**: `web/app/api/students/accounts/route.ts` | **المستدعي**: صفحة الطلاب للمعلّم `web/app/(teacher)/students/page.tsx`.

**الحماية**: جلسة معلّم (`currentTeacher()`)؛ النطاق `teacher.halaqahId` من الجلسة فقط (لا معاملات من العميل). بلا جلسة ⇒ `401` بالنمط القائم (`unauthorized()` في `app/api/students/route.ts`).

## الرد

```json
{ "accounts": [
  { "studentId": "a1b2…", "source": "linked" },
  { "studentId": "c3d4…", "source": "teacher" },
  { "studentId": "e5f6…", "source": "self" },
  { "studentId": "0a1b…", "source": null }
] }
```

- `studentId`: طلاب الحلقة **غير المحذوفين** الذين لهم دخول (`username` أو `student_accounts` أو `student_links`).
- `source`: **من أنشأ الدخول** من جدول `student_login_sources` (مايقريشن مقترح، `data-model.md` §0): `"self"` سجّل بنفسه، `"teacher"` أعطاه المعلّم، `"linked"` ربط حسابه بسجله، `null` مجهول (حسابات قديمة، أو الجدول غير موجود بعد، أو تعذّرت القراءة).
- لا أسماء، لا جوالات. قراءة فقط بلا آثار جانبية؛ مخزَّن مؤقتاً `no-store`.
- **التسامح**: قراءة المصدر بـtry/catch منفصل عن قراءة «من لهم دخول»؛ فشلها (مثل غياب الجدول) يعيد `source: null` للجميع ولا يغيّر رمز الحالة 200.

## لماذا مسار منفصل

`GET /api/students` يُستهلك في `lib/store.ts` ويعيد `Student[]` وهو أيضاً أصل `GET /api/v1/students` عبر نفس النوع؛ تغيير شكله يخاطر بكسر العملاء (الدستور VI). المسار الجديد إضافة بلا أثر.

## الاستعمال في الواجهة

الصفحة تجلبه مرة عند التحميل ثم ترسم علامة بجانب اسم كل طالب معرّفه في القائمة:

| `source` | نص العلامة |
|---|---|
| `"self"` | «سجّل بنفسه» |
| `"teacher"` | «أعطاه المعلّم» |
| `"linked"` | «ربط حسابه بسجله» |
| `null` | «لديه حساب» (محايدة، بلا ادّعاء مصدر) |

فشل الجلب كلياً ⇒ لا علامات ولا خطأ ظاهر (تحسين لا يعطّل الصفحة).

## من يكتب `source` (للإحاطة)

- `self`: المنسِّق بعد إنشاء طالب جديد (Google أو كلمة المرور، بما فيه نداء `/api/link/join` بلا `match`).
- `linked`: المنسِّق بعد COMMIT ربط ناجح.
- `teacher`: `POST /api/students/credentials` بعد النجاح، و`POST /api/student-account-link/complete` بعد استهلاك رمز المعلّم.
- أول مصدر يبقى (`ON CONFLICT DO NOTHING`).

## الاختبار

`app/api/students/accounts/route.test.ts` (T037): 401 بلا جلسة؛ النطاق بالحلقة؛ لا حقول غير `studentId` و`source`؛ نص SQL يستثني المحذوف؛ غياب الجدول ⇒ `source: null` ولا خطأ.
