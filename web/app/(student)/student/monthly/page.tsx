"use client";

import { MonthlyHistorySection } from "@/components/monthly-history";
import { useIsChildStudent } from "@/components/use-is-child-student";
import { useStudentWards } from "@/components/use-student-wards";

/** "التقرير الشهري" — صفحة مستقلة (STEP 58)، كانت قسماً داخل الرئيسية */
export default function StudentMonthlyPage() {
  const child = useIsChildStudent();
  const { months, loadingMonths } = useStudentWards();

  return (
    <div className={child ? "space-y-5" : "space-y-4"}>
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[40px]" : "text-[34px]"}`}>التقرير الشهري</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>
          حفظك ومراجعتك شهراً بشهر.
        </p>
      </header>
      <MonthlyHistorySection months={months} loading={loadingMonths} />
    </div>
  );
}
