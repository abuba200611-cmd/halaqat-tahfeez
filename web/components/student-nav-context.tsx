"use client";

import { createContext, useContext } from "react";
import type { StudentNavCtx } from "@/lib/student-nav";

/*
  سياق تنقّل الطالب (004): يحمل فئة الحلقة وتفعيل الزملاء لأي مكوّن عميل
  (صفحة «المزيد»، تبويبات «وردي»…) دون إعادة جلبها. القيمة null = لم يصل
  السياق بعد، فلا يرسم المستهلك شيئاً (لا يرى الطفل عناصر الكبير لحظةً).
*/

const StudentNavContext = createContext<StudentNavCtx | null>(null);

export function StudentNavProvider({ value, children }: { value: StudentNavCtx | null; children: React.ReactNode }) {
  return <StudentNavContext.Provider value={value}>{children}</StudentNavContext.Provider>;
}

/** سياق التنقّل، أو null قبل وصوله */
export function useStudentNav(): StudentNavCtx | null {
  return useContext(StudentNavContext);
}
