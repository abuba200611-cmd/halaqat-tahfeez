import type { Metadata } from "next";
import { ProductivityTable } from "@/components/productivity-table";

export const metadata: Metadata = { title: "الإنتاجية — المعلم" };

/** الإنتاجية: للمشرف فقط (الرفض من الخادم يُعرض رسالة) */
export default function TeacherProductivityPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الإنتاجية</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">صفحات الحفظ والمراجعة المعتمدة لكل طالب.</p>
      </header>
      <ProductivityTable />
    </div>
  );
}
