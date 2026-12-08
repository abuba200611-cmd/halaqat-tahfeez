import type { Metadata } from "next";
import { StudentGate } from "@/components/student-gate";

/** يستبدل عنوان التبويب الموروث من الجذر لكل صفحات الطالب — اسم القسم يبقى مع وسم MOS (M5) */
export const metadata: Metadata = { title: "وردي — السلام" };

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <StudentGate>{children}</StudentGate>;
}
