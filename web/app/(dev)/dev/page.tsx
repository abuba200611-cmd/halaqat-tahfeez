"use client";

import { SectionTitle, StatCard, SurfaceCard } from "@/components/ds";
import { DevHeader, DevLoadError, DevLoading } from "@/components/dev/parts";
import { useApi } from "@/components/mosque/use-api";

type Overview = {
  counts: {
    mosques: number;
    halaqahs: number;
    teachersActive: number;
    studentsActive: number;
    parents: number;
    registrationsPending: number;
    wardsLast7Days: number;
  };
  dbName: string;
  dbSize: string;
  deploy: { commitSha: string | null; commitMessage: string | null };
};

export default function DevOverviewPage() {
  const { data, loading, status } = useApi<Overview>("/api/dev/overview");

  if (loading) return <DevLoading />;
  if (!data) {
    return (
      <DevLoadError>{status === 401 ? "الجلسة انتهت — سجّل الدخول من جديد." : "تعذّر التحميل."}</DevLoadError>
    );
  }

  const stats: [string, number | string][] = [
    ["الجوامع", data.counts.mosques],
    ["الحلقات", data.counts.halaqahs],
    ["المعلّمون الفعّالون", data.counts.teachersActive],
    ["الطلاب الفعّالون", data.counts.studentsActive],
    ["أولياء الأمور", data.counts.parents],
    ["تسجيلات بانتظار التوزيع", data.counts.registrationsPending],
    ["أوراد آخر ٧ أيام", data.counts.wardsLast7Days],
    ["حجم القاعدة", data.dbSize],
  ];

  return (
    <div className="space-y-5">
      <DevHeader title="نظرة عامة" sub={`أرقام المنصة الآن — قاعدة البيانات ${data.dbName}`} />

      <section aria-labelledby="overview-stats">
        <h2 id="overview-stats" className="sr-only">
          أرقام المنصة
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(([label, value]) => (
            <StatCard key={label} label={label} value={value} />
          ))}
        </div>
      </section>

      <section aria-labelledby="overview-deploy">
        <SectionTitle id="overview-deploy">آخر نشر</SectionTitle>
        <SurfaceCard className="p-4">
          {data.deploy.commitSha ? (
            <p className="text-sm text-muted-foreground" dir="ltr">
              <span className="font-mono">{data.deploy.commitSha.slice(0, 10)}</span>
              {data.deploy.commitMessage ? ` — ${data.deploy.commitMessage}` : ""}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              لا يوجد معلومات نشر بهذه البيئة (ليست Vercel أو بلا متغيراتها).
            </p>
          )}
        </SurfaceCard>
      </section>
    </div>
  );
}
