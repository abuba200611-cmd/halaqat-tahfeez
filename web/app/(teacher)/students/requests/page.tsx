import type { Metadata } from "next";
import { RegistrationRequests } from "@/components/standalone/registration-requests";

export const metadata: Metadata = { title: "طلبات التسجيل — المعلم" };

/** طلبات التسجيل العام للحلقة المستقلة (009 US5): قبول أو رفض، ورابط التسجيل للمشرف. */
export default function RegistrationRequestsPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">طلبات التسجيل</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          من يسجّل عبر رابط الحلقة العام يبقى «بانتظار» حتى تقبله، وعند القبول يُضاف طالباً في حلقتك.
        </p>
      </header>
      <RegistrationRequests />
    </div>
  );
}
