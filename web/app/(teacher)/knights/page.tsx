import type { Metadata } from "next";
import { KnightsBoard } from "@/components/knights/board-table";

export const metadata: Metadata = { title: "لوحة المتميزين — المعلم" };

/** لوحة المتميزين (009، US13): للمشرف والمعلّم فقط. الطالب وولي الأمر لا مسار لهما ولا يظهر لهما شيء منها. */
export default function TeacherKnightsPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">لوحة المتميزين</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          الدرجة ونسبة الحضور ومرات التأخر وانتظام التسميع لكل طالب، لأسبوع أو شهر.
        </p>
      </header>
      <KnightsBoard />
    </div>
  );
}
