import { Badge } from "@/components/ui";
import { PERSONAL_STATUS_LABEL, type PersonalWardStatus } from "@/lib/personal-ward";

const TONE = { new: "warn", approved: "good", needs_revision: "error" } as const;

/** شارة حالة الورد الشخصي: جديد (بانتظار المشرف) / معتمد / مطلوب إعادة */
export function PersonalWardStatusBadge({ status }: { status: PersonalWardStatus }) {
  return <Badge tone={TONE[status]}>{PERSONAL_STATUS_LABEL[status]}</Badge>;
}

const dateFmt = new Intl.DateTimeFormat("ar", { dateStyle: "medium" });

/** تاريخ الورد (YYYY-MM-DD) بصيغة مقروءة */
export function formatWardDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? date : dateFmt.format(d);
}
