/*
  بريد رمز استرجاع كلمة المرور — عربي بهوية «أثر»، بلا أي رابط.
  البريد لا يقرأ متغيرات CSS، فالألوان هنا قيم حرفية من رموز الهوية في globals.css
  (النص #0e2433، accent-ink #0a6a9e، accent-soft #e3f4fc، background #f3f9fd، border #e2eef5).
*/

export const RESET_CODE_SUBJECT = "رمز استعادة كلمة المرور — أثر";

export function resetCodeEmailHtml(code: string): string {
  const spaced = code.split("").join(" ");
  return `<div dir="rtl" style="background:#f3f9fd;padding:24px 12px;font-family:Tahoma,Arial,sans-serif;color:#0e2433">
<div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e2eef5;border-radius:16px;padding:24px;text-align:center">
<p style="margin:0 0 4px;font-size:20px;font-weight:bold;color:#0e2433">أثر</p>
<p style="margin:0 0 16px;font-size:14px;color:#4a6070">رمز استعادة كلمة المرور</p>
<p style="margin:0 0 8px;font-size:14px">اكتب هذا الرمز في صفحة الاسترجاع:</p>
<p dir="ltr" style="margin:12px 0;font-size:36px;font-weight:bold;letter-spacing:6px;color:#0a6a9e;background:#e3f4fc;border-radius:12px;padding:14px 8px">${spaced}</p>
<p style="margin:0 0 8px;font-size:14px">صالح لمدة ١٠ دقائق</p>
<p style="margin:0;font-size:12px;color:#4a6070">إذا ما طلبته تجاهل الرسالة</p>
</div></div>`;
}
