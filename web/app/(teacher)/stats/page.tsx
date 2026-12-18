import type { Metadata } from "next";
import { HalaqahStats } from "@/components/standalone/halaqah-stats";

export const metadata: Metadata = { title: "إحصائيات الحلقة — المعلم" };

/** إحصائيات حلقتي (009، FR-044): أرقام هذه الحلقة وحدها؛ الخادم يرفض إن كانت الميزة مطفأة. */
export default function TeacherStatsPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">إحصائيات الحلقة</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">طلابك النشطون وصفحاتهم ومتوسط إتقانهم.</p>
      </header>
      <HalaqahStats />
    </div>
  );
}
