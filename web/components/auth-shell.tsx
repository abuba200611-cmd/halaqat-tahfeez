import Link from "next/link";
import { AuthBackLink } from "./auth-back-link";

/**
 * الغلاف البصري المشترك لصفحات الدخول/إنشاء الحساب/استرجاع كلمة المرور
 * — هوية «أثر» الفاتحة (مثل صفحة الترحيب): خلفية `bg-background`، بطاقة بيضاء `bg-surface`
 * بحدّ وظل ناعم، وكرتان خفيفتان من `bg-accent-soft`. كله tokens فيتبع الفاتح/الداكن.
 * شكل فقط: لا منطق مصادقة هنا. الثوابت المصدَّرة أدناه مشتركة بين نماذج الدخول والتسجيل.
 */

/** حقل إدخال: ٤٨px، نص ١٦px، حدّ وسطح بالـtokens، حلقة تركيز */
export const authField =
  "mt-1.5 block min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-foreground outline-none transition-colors duration-200 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 read-only:bg-muted";
/** تسمية فوق الحقل */
export const authLabel = "text-sm font-medium text-foreground";
/** رابط نصّي بلون الهوية */
export const authLink =
  "cursor-pointer rounded-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** رابط مستقل بمساحة لمس ≥٤٤px */
export const authLinkBlock = `${authLink} inline-flex min-h-11 items-center`;
/** سطر مساعد خافت */
export const authMuted = "text-sm leading-relaxed text-muted-foreground";
/** أيقونة داخل حقل */
export const authFieldIcon = "pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground";
/** زر إظهار/إخفاء كلمة المرور داخل الحقل (مساحة لمس ٤٤px) */
export const authEyeButton =
  "absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** رسالة خطأ (مع role="alert" عند الاستخدام) */
export const authError = "rounded-xl bg-destructive-soft px-3 py-2.5 text-sm leading-relaxed text-destructive";
/** رسالة نجاح (مع role="status") */
export const authSuccess = "rounded-xl bg-success-soft px-3 py-2.5 text-sm leading-relaxed text-success";
/** صندوق معلومة محايد */
export const authNote = "rounded-xl border border-border bg-muted px-3 py-2.5 text-sm leading-relaxed text-foreground";
/** زر ثانوي بعرض كامل (رابط أو زر) */
export const authSecondaryBtn =
  "flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";
/** إضافة لـ Button الأساسي: ٤٨px بعرض كامل */
export const authPrimary = "min-h-12 w-full rounded-xl text-base font-bold";
/** رابط بشكل الزر الأساسي (٤٨px، بعرض كامل) */
export const authPrimaryLink =
  "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-3 text-base font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** فاصل «أو» */
export const authDivider = "my-4 flex items-center gap-3 text-xs text-muted-foreground";
export const authDividerLine = "h-px flex-1 bg-border";
/** عنوان الصفحة */
export const authH1 = "font-display pb-[0.3em] text-center text-[28px] font-bold leading-[1.4] text-foreground sm:text-[34px]";

export function AuthShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-background px-4 py-10">
      <AuthBackground />
      <div className={`relative z-10 w-full ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="mb-3">
          <AuthBackLink />
        </div>
        {children}
        <p className="mt-5 text-center text-xs text-muted-foreground">
          <Link href="/privacy" className="inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline">
            سياسة الخصوصية
          </Link>
        </p>
      </div>
    </div>
  );
}

export function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative rounded-3xl border border-border bg-surface p-6 shadow-[0_30px_60px_-36px_color-mix(in_srgb,var(--color-primary)_40%,transparent)] sm:p-8">
      {children}
    </div>
  );
}

function AuthBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <span className="absolute -left-40 -top-36 h-[420px] w-[420px] rounded-full bg-accent-soft opacity-70 blur-3xl" />
      <span className="absolute -bottom-36 -right-32 h-[340px] w-[340px] rounded-full bg-accent-soft opacity-60 blur-3xl" />
    </div>
  );
}
