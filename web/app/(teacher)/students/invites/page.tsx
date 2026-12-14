"use client";

import Link from "next/link";
import { InviteLinksSection } from "@/components/invite-links-section";

/** صفحة روابط الدعوة — رابط الطلاب ورابط المعلّم المساعد وفريق الحلقة (انتقلت من صفحة الطلاب) */
export default function InvitesPage() {
  return (
    <div className="space-y-5 lg:space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">روابط الدعوة</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            شارك الرابط المناسب لينضم الطلاب أو المعلّمون المساعدون إلى حلقتك تلقائياً.
          </p>
        </div>
        <Link href="/students" className="inline-flex min-h-11 shrink-0 items-center text-[13px] font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          → كل الطلاب
        </Link>
      </header>
      <p className="rounded-2xl bg-muted px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
        عند التسجيل برابط الدعوة يكتب الطالب جواله (وسنة ميلاده يُفضَّل) ليُربط تلقائياً بسجله المستورد بدل إنشاء سجل مكرر.
      </p>
      <InviteLinksSection />
    </div>
  );
}
