"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ParentAuthForm } from "@/components/parent-auth-form";
import { ParentHowToCard } from "@/components/parent-how-to";
import { BrandLockup } from "@/components/brand";

export default function ParentLoginPage() {
  const router = useRouter();
  return (
    <Suspense fallback={null}>
      <ParentLoginInner onDone={() => router.replace("/parent")} />
    </Suspense>
  );
}

/** يقرأ ?email= (تعبئة مسبقة من مبدّل الأدوار عند تحويل المستخدم لإثبات كلمة مرور الولي) */
function ParentLoginInner({ onDone }: { onDone: () => void }) {
  const searchParams = useSearchParams();
  return (
    <div className="mx-auto max-w-sm space-y-4">
      <BrandLockup tone="onLight" href="/welcome" />
      <h1 className="font-display mt-3 text-[34px] font-bold leading-[1.4] pb-[0.3em] text-foreground">دخول ولي الأمر</h1>
      <p className="text-[13px] text-muted-foreground">تابع حفظ ومراجعة أبنائك.</p>
      <ParentHowToCard id="how-to" />
      <ParentAuthForm initialEmail={searchParams.get("email") ?? ""} onDone={onDone} />
    </div>
  );
}
