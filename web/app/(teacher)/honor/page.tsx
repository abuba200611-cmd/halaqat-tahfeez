import type { Metadata } from "next";
import { HalaqahHonor } from "@/components/standalone/halaqah-honor";

export const metadata: Metadata = { title: "لوحة الشرف — المعلم" };

/** لوحة الشرف لحلقتي (009، US5): ترتيب طلاب هذه الحلقة فقط؛ الخادم يرفض إن كانت الميزة مطفأة. */
export default function TeacherHonorPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">لوحة الشرف</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">ترتيب طلاب حلقتك بالتفاعل والحضور لفترة مختارة.</p>
      </header>
      <HalaqahHonor />
    </div>
  );
}
