import Link from "next/link";
import { BrandLockup } from "@/components/brand";
import { INK_PRESS } from "@/components/ds/press";

/*
  صفحة «غير موجودة» عامة — عربية ومرتبطة بالهوية بدل صفحة Next الإنجليزية.
  تُعرض داخل الـ root layout (RTL) لكل مسار غير معروف.
*/
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10 text-center">
      <div className="mb-6 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className="mb-2 text-xl font-bold text-foreground">الصفحة غير موجودة</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        الرابط الذي فتحته غير صحيح أو لم يعد متاحاً.
      </p>
      <Link
        href="/welcome"
        className={`${INK_PRESS} inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover ${FOCUS}`}
      >
        الصفحة الرئيسية
      </Link>
    </main>
  );
}
