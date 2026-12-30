"use client";

import { useState } from "react";
import { EmptyState, SectionTitle, SurfaceCard } from "@/components/ds";
import { DevHeader, DevLoadError, DevLoading } from "@/components/dev/parts";
import { useApi } from "@/components/mosque/use-api";

type Entry = {
  id: number;
  at: string;
  action: string;
  targetKind: string;
  targetId: string;
  details: Record<string, unknown>;
};

const ACTION_LABEL: Record<string, string> = {
  impersonate_start: "بدء «عرض كـ»",
  impersonate_end: "إنهاء «عرض كـ»",
  feature_toggle: "تبديل ميزة",
  teacher_deactivate: "إيقاف معلّم",
  teacher_reactivate: "تفعيل معلّم",
  assistant_deactivate: "إيقاف مساعد",
  assistant_reactivate: "تفعيل مساعد",
  revoke_sessions: "إخراجه من كل الأجهزة",
  unlink_parent: "فكّ ربط ولي أمر",
  admin_account_change: "تغيير حساب مدير جامع",
  whatsapp_resend: "إعادة إرسال واتساب",
  "mosque_request.approve": "قبول طلب تسجيل جامع",
  "mosque_request.reject": "رفض طلب تسجيل جامع",
  retention_cleanup: "تنظيف البيانات المنتهية",
  "security.login.success": "دخول ناجح",
  "security.login.failure": "دخول فاشل",
  "security.admin_login.success": "دخول الأدمن",
  "security.admin_login.failure": "دخول أدمن فاشل",
  "security.password.reset": "استرجاع كلمة المرور",
  "security.password.change": "تغيير كلمة المرور",
};

const SCOPES = [
  { key: "admin", label: "إجراءات اللوحة" },
  { key: "security", label: "أحداث الأمان" },
] as const;

const TARGET_LABEL: Record<string, string> = {
  teacher: "معلّم",
  student: "طالب",
  parent: "ولي أمر",
  mosque: "جامع",
  mosque_admin: "مدير جامع",
  outbox: "صادر واتساب",
  mosque_request: "طلب تسجيل جامع",
  association_admin: "مدير جمعية",
  developer: "المطوّر",
  unknown: "غير معروف",
  system: "النظام",
};

/** التاريخ والوقت بنفس أرقام بقية اللوحة (تنسيق «ar») بدل النص الخام */
function formatAt(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return at.slice(0, 16).replace("T", " ");
  return date.toLocaleString("ar", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** تفاصيل الإجراء كقائمة «مفتاح: قيمة» مدمجة بدل JSON خام */
function DetailsList({ details }: { details: Record<string, unknown> }) {
  const pairs = Object.entries(details);
  if (pairs.length === 0) return null;
  return (
    <dl className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {pairs.map(([key, value]) => (
        <div key={key} className="flex min-w-0 max-w-full items-baseline gap-1">
          <dt className="shrink-0 font-mono" dir="ltr">
            {key}:
          </dt>
          <dd className="min-w-0 break-words text-foreground">
            <bdi dir="auto">{formatValue(value)}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function DevAuditPage() {
  const [scope, setScope] = useState<(typeof SCOPES)[number]["key"]>("admin");

  return (
    <div className="space-y-5">
      <DevHeader title="سجل التدقيق" sub="آخر ٢٠٠ إجراء حساس — الأحدث أولاً." />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="نوع السجل">
        {SCOPES.map((s) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={scope === s.key}
            onClick={() => setScope(s.key)}
            className={`min-h-11 cursor-pointer rounded-full border px-4 text-sm transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              scope === s.key ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:bg-muted"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <AuditList key={scope} scope={scope} />
    </div>
  );
}

function AuditList({ scope }: { scope: string }) {
  const { data, loading, status } = useApi<{ entries: Entry[] }>(`/api/dev/audit?scope=${scope}`);
  const entries = data?.entries ?? null;

  if (loading) return <DevLoading />;
  if (!entries) {
    return (
      <DevLoadError>{status === 401 ? "الجلسة انتهت — سجّل الدخول من جديد." : "تعذّر التحميل."}</DevLoadError>
    );
  }

  return (
    <section aria-labelledby="audit-entries">
      <SectionTitle id="audit-entries">الإجراءات</SectionTitle>
      {entries.length === 0 ? (
        <EmptyState title="السجل فارغ بعد." />
      ) : (
        <SurfaceCard>
          <ul className="divide-y divide-border">
            {entries.map((entry) => (
              <li key={entry.id} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{ACTION_LABEL[entry.action] ?? entry.action}</span>
                  <span className="text-xs text-muted-foreground">
                    {TARGET_LABEL[entry.targetKind] ?? entry.targetKind} #{entry.targetId}
                  </span>
                  <span className="ms-auto text-xs text-muted-foreground">{formatAt(entry.at)}</span>
                </div>
                <DetailsList details={entry.details} />
              </li>
            ))}
          </ul>
        </SurfaceCard>
      )}
    </section>
  );
}
