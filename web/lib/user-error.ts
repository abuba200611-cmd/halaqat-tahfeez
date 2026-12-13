/**
 * خطأ مقصود رسالته موجّهة للمستخدم (تحقّق مدخلات/قاعدة عمل) — وحدها تُعاد للعميل بحالة 400.
 * أي Error آخر (قاعدة بيانات، قيد، عطل) يبقى داخلياً ويُسجَّل فقط (lib/error-response.ts).
 * ملف بلا اعتماديات عمداً ليُستورد من lib/db.ts دون دورة استيراد.
 */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}
