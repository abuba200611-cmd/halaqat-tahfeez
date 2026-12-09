"use client";

import { useStudentNav } from "@/components/student-nav-context";
import { isChildStudent } from "@/lib/student-nav";

/**
 * هل الطالب «طفل» (حلقة ابتدائي)؟ نفس الحكم الذي تبني عليه القائمة السفلية
 * الكبيرة. false قبل وصول سياق التنقّل (يُرسم شكل الكبير ثم يكبر للطفل بلا قفز مؤذٍ).
 */
export function useIsChildStudent(): boolean {
  const ctx = useStudentNav();
  return ctx ? isChildStudent(ctx) : false;
}
