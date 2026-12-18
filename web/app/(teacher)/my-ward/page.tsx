import type { Metadata } from "next";
import { MyWardPanel } from "@/components/personal-ward/my-ward-panel";
import { currentTeacher } from "@/lib/auth";

export const metadata: Metadata = { title: "وردي — المعلم" };

/** «وردي» (009، US4): حفظ المعلّم ومراجعته الشخصيان. يراهما المشرف وصاحبهما فقط، ولا يدخلان في أي أرقام للطلاب. المشرف ماله ورد (قرار المالك 2026-12-15). */
export default async function MyWardPage() {
  const teacher = await currentTeacher();
  const isSupervisor = teacher?.role === "supervisor";

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">وردي</h1>
        {!isSupervisor && (
          <p className="mt-1 text-[13px] text-muted-foreground">
            سجّل حفظك ومراجعتك أنت. يصل لمشرف الحلقة ليتابعه، ولا يراه أحد غيره، ولا يدخل في أرقام الطلاب.
          </p>
        )}
      </header>
      {isSupervisor ? (
        <p className="rounded-lg border border-border bg-card p-4 text-[14px] text-muted-foreground">
          الورد الشخصي للمعلّمين فقط. بصفتك مشرفاً تتابع أوراد المعلّمين من «فريق الحلقة».
        </p>
      ) : (
        <MyWardPanel />
      )}
    </div>
  );
}
