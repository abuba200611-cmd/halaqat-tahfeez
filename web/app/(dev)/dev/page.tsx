"use client";

import { SectionTitle, SurfaceCard } from "@/components/ds";
import { DevHeader, DevLoadError, DevLoading } from "@/components/dev/parts";
import { useApi } from "@/components/mosque/use-api";
import { AreaChart, BarChart, Donut, HBarChart, Panel, TONES } from "@/components/charts";
import { safePct, type CategoryPoint, type DailyPoint } from "@/lib/chart-series";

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
  charts?: {
    wardsDaily: DailyPoint[];
    newStudentsWeekly: CategoryPoint[];
    topMosques: CategoryPoint[];
    registrations: CategoryPoint[];
  };
};

export default function DevOverviewPage() {
  const { data, loading, status } = useApi<Overview>("/api/dev/overview");

  if (loading) return <DevLoading />;
  if (!data) {
    return (
      <DevLoadError>{status === 401 ? "الجلسة انتهت — سجّل الدخول من جديد." : "تعذّر التحميل."}</DevLoadError>
    );
  }

  return (
    <div className="space-y-5">
      <DevHeader title="نظرة عامة" sub={`نشاط المنصة — قاعدة البيانات ${data.dbName}`} />

      {data.charts && (
        <section aria-labelledby="overview-charts">
          <SectionTitle id="overview-charts">اتجاه المنصة</SectionTitle>
          <DevChartsSection charts={data.charts} />
        </section>
      )}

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

/** ألوان حالات التسجيلات بالترتيب الذي ترجعه الخدمة: بانتظار/موزَّعة/انتظار القائمة */
const REGISTRATION_TONES = [TONES.accent70, TONES.success, TONES.accent45, TONES.accent25];

/** رسوم اتجاه المنصة (مواصفة 003) — أرقام مجمّعة فقط، لا أسماء أشخاص */
function DevChartsSection({
  charts,
}: {
  charts: NonNullable<Overview["charts"]>;
}) {
  const wardsTotal = charts.wardsDaily.reduce((sum, p) => sum + p.value, 0);
  const newStudentsTotal = charts.newStudentsWeekly.reduce((sum, b) => sum + b.value, 0);
  const registrationsTotal = charts.registrations.reduce((sum, r) => sum + r.value, 0);

  return (
    <div className="space-y-3 sm:space-y-4">
      <Panel title="الأوراد اليومية (٣٠ يوماً)">
        <AreaChart
          points={charts.wardsDaily}
          ariaLabel={`أوراد المنصة يومياً خلال آخر ٣٠ يوماً، الإجمالي ${wardsTotal} ورداً`}
        />
      </Panel>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Panel title="طلاب جدد أسبوعياً (١٢ أسبوعاً)">
          <BarChart
            ariaLabel={`الطلاب الجدد أسبوعياً خلال آخر ١٢ أسبوعاً، الإجمالي ${newStudentsTotal} طالباً`}
            bars={charts.newStudentsWeekly.map((b) => ({ label: b.label, value: b.value, tone: TONES.accent100 }))}
          />
        </Panel>

        <Panel title="حالات التسجيلات">
          <Donut
            total={registrationsTotal}
            centerLabel="تسجيل"
            ariaLabel={`حالات التسجيلات: ${charts.registrations.map((r) => `${r.label} ${r.value}`).join("، ")}`}
            slices={charts.registrations.map((r, i) => ({
              label: r.label,
              value: r.value,
              pct: safePct(r.value, registrationsTotal),
              tone: REGISTRATION_TONES[i] ?? TONES.accent25,
            }))}
          />
        </Panel>

        <Panel title="أكثر الجوامع طلاباً فعّالين">
          <HBarChart
            ariaLabel={`مقارنة الجوامع بالطلاب الفعّالين: ${charts.topMosques.map((m) => `${m.label} ${m.value}`).join("، ")}`}
            bars={charts.topMosques.map((m) => ({ label: m.label, value: m.value, tone: TONES.accent70 }))}
          />
        </Panel>
      </div>
    </div>
  );
}
