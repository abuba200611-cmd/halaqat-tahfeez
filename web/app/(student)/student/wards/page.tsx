"use client";

import { useRouter } from "next/navigation";
import { EmptyState, Skeleton } from "@/components/ds";
import { useIsChildStudent } from "@/components/use-is-child-student";
import { StudentWardsTabs } from "@/components/student-wards-tabs";
import { WardListItem } from "@/components/ward-list";
import { useStudentWards } from "@/components/use-student-wards";
import type { WardLog } from "@/lib/types";

/** "أورادي" — كل أوراد الطالب (STEP 58)، التعديل ينقل لصفحة "سجّل وردي" مع تعبئة النموذج تلقائياً */
export default function StudentWardsPage() {
  const router = useRouter();
  const child = useIsChildStudent();
  const { logs, loadingLogs, reload, reviewTrackConfig, unit } = useStudentWards();

  function editLog(log: WardLog) {
    router.push(`/student/log?edit=${log.id}`);
  }

  async function deleteLog(log: WardLog) {
    if (!confirm(`متأكد تحذف ورد يوم ${log.date}؟`)) return;
    try {
      const res = await fetch("/api/wards", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: log.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        alert(data.error ?? "تعذّر حذف الورد");
        return;
      }
      reload();
    } catch {
      alert("تعذّر الاتصال بالخادم");
    }
  }

  return (
    <div className={child ? "space-y-5" : "space-y-4"}>
      <StudentWardsTabs />
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[40px]" : "text-[34px]"}`}>أورادي</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>
          كل ما أرسلته من حفظ ومراجعة.
        </p>
      </header>
      {loadingLogs ? (
        <div className="space-y-2" role="status" aria-label="جارٍ التحميل">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <EmptyState title="لم ترسل أي ورد بعد." />
      ) : (
        <ul className="space-y-2">
          {logs.map((log) => (
            <WardListItem key={log.id} log={log} onEdit={editLog} onDelete={deleteLog} trackConfig={reviewTrackConfig} unit={unit} />
          ))}
        </ul>
      )}
    </div>
  );
}
