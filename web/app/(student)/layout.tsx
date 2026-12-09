import type { Metadata } from "next";
import { StudentGate } from "@/components/student-gate";

/** يستبدل عنوان التبويب الموروث من الجذر لكل صفحات الطالب — اسم القسم يبقى مع اسم «أثر» */
export const metadata: Metadata = { title: "وردي — أثر" };

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <StudentGate>{children}</StudentGate>;
}
