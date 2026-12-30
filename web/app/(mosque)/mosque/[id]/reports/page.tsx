"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Badge, Button, Card, Empty } from "@/components/mosque/ui";
import { SectionTitle } from "@/components/ds";
import { PageHeader } from "@/components/mosque/page-header";
import { ApiState, MosquePage, inputClass } from "@/components/mosque/mosque-page";
import { useApi } from "@/components/mosque/use-api";
import { BarChart, HBarChart, Panel, TONES } from "@/components/charts";
import { PERIOD_CHOICES, periodLabel, type PeriodChoice } from "@/lib/mosque/report-periods";

type TopRow = { name: string; total: number; maxTotal: number; percent: number };
type HalaqahMetricsSummary = {
  attendanceRate: number | null;
  wardsSubmitted: number;
  wardsApproved: number;
  planOnTrackRatio: number | null;
  recitationsCount: number;
  recitationsAvgScore: number | null;
};
type ReportData = {
  mosque: { name: string; city: string };
  period: { from: string; to: string };
  enabled: {
    halaqat: boolean;
    registration: boolean;
    families: boolean;
    committees: boolean;
    weekly_evaluation: boolean;
    badges: boolean;
  };
  kpis: {
    halaqatCount: number;
    activeStudents: number;
    unreachableHalaqat: number;
    pendingRegistrations: number;
    familiesCount: number;
    committeesCount: number;
    openTasks: number;
    evaluationsAvgPercent: number | null;
    badgesAwarded: number;
    activities: number | null;
  };
  topFamilies: TopRow[];
  topStudents: TopRow[];
  badges: { icon: string; name: string; count: number }[];
  halaqat: {
    name: string;
    teacher: string;
    activeStudents: number | null;
    avgMastery: number | null;
    totalPages: number | null;
    metrics: HalaqahMetricsSummary | null;
  }[];
};

/** تقرير الفترة المختارة — مؤشرات وترتيب وحلقات، مع طباعة وتصدير CSV */
export default function ReportsPage() {
  const params = useParams<{ id: string }>();
  const mosqueId = Number(params.id);

  return (
    <MosquePage mosqueId={mosqueId} activeHref={`/mosque/${mosqueId}/reports`} title="التقارير">
      <PageHeader title="التقارير" subtitle="مؤشرات الفترة وترتيب الأسر والطلاب والحلقات، مع طباعة وتصدير CSV." />
      <ReportsSection mosqueId={mosqueId} />
    </MosquePage>
  );
}

function ReportsSection({ mosqueId }: { mosqueId: number }) {
  const [choice, setChoice] = useState<PeriodChoice>("this_week");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const url =
    choice === "custom"
      ? from && to
        ? `/api/mosques/${mosqueId}/reports?period=custom&from=${from}&to=${to}`
        : null
      : `/api/mosques/${mosqueId}/reports?period=${choice}`;
  const { data, status, loading } = useApi<ReportData>(url);

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-end gap-3 p-4 print:hidden">
        <label className="block text-[13px] text-muted-foreground">
          الفترة
          <select
            value={choice}
            onChange={(e) => setChoice(e.target.value as PeriodChoice)}
            className={`${inputClass} mt-1 w-44`}
          >
            {PERIOD_CHOICES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {choice === "custom" && (
          <>
            <label className="block text-[13px] text-muted-foreground">
              من
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputClass} tabular mt-1`} />
            </label>
            <label className="block text-[13px] text-muted-foreground">
              إلى
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputClass} tabular mt-1`} />
            </label>
          </>
        )}
        {data && (
          <Button variant="ghost" className="ms-auto" onClick={() => window.print()}>
            طباعة / حفظ PDF
          </Button>
        )}
      </Card>

      {choice === "custom" && (!from || !to) ? (
        <Empty title="اختر تاريخي البداية والنهاية للنطاق المخصص." />
      ) : !data ? (
        <ApiState loading={loading} status={status} mosqueId={mosqueId} featureName="التقارير" />
      ) : (
        <ReportBody data={data} />
      )}
    </div>
  );
}

function ReportBody({ data }: { data: ReportData }) {
  const { enabled } = data;
  const disabled = (key: keyof ReportData["enabled"], label: string) =>
    !enabled[key] ? <Empty title={`${label} غير مفعّلة — فعّلها من الإعدادات ليظهر قسمها بالتقرير.`} /> : null;

  return (
    <div className="space-y-5">
      {/* رأس التقرير — يظهر عند الطباعة */}
      <div className="print:mb-4 print:border-b print:border-border print:pb-3">
        <h2 className="text-base font-semibold">{data.mosque.name}</h2>
        <p className="text-sm text-muted-foreground">
          تقرير الفترة: {periodLabel(data.period)}
          <span className="tabular"> ({data.period.from} — {data.period.to})</span>
        </p>
      </div>

      <ReportCharts data={data} />

      {data.kpis.unreachableHalaqat > 0 && (
        <p className="text-xs text-accent-ink">
          تعذّر جلب إحصائيات {data.kpis.unreachableHalaqat} حلقة — استُثنيت من الرسوم والجدول.
        </p>
      )}

      {enabled.weekly_evaluation ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <TopTable
            title="أعلى 5 أسر بالتقييم"
            filename="report-top-families.csv"
            emptyText="لا درجات تقييم للأسرة في هذه الفترة."
            rows={data.topFamilies}
          />
          <TopTable
            title="أعلى 5 طلاب بالتقييم"
            filename="report-top-students.csv"
            emptyText="لا درجات تقييم للطلاب في هذه الفترة."
            rows={data.topStudents}
          />
        </div>
      ) : (
        disabled("weekly_evaluation", "ميزة التقييم الأسبوعي")
      )}

      {enabled.halaqat && (
        <TableCard
          title="الحلقات"
          filename="report-halaqat.csv"
          headers={["الحلقة", "المعلّم", "الطلاب النشطون", "متوسط الإتقان", "إجمالي المحفوظ", "الحضور", "وردات معتمدة", "الخطة على المسار", "التسميعات"]}
          mobileRows={
            data.halaqat.length === 0 ? null : (
              <ul className="divide-y divide-border">
                {data.halaqat.map((halaqah) => (
                  <li key={halaqah.name} className="space-y-2 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 font-semibold">{halaqah.name}</p>
                      {halaqah.activeStudents === null ? (
                        <Badge tone="warn">غير متاح</Badge>
                      ) : (
                        <Badge>{halaqah.activeStudents} طالباً</Badge>
                      )}
                    </div>
                    <p className="text-[13px] text-muted-foreground">{halaqah.teacher}</p>
                    <dl className="tabular grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الإتقان</dt><dd>{halaqah.avgMastery === null ? "—" : `${halaqah.avgMastery}٪`}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">المحفوظ</dt><dd>{halaqah.totalPages ?? "—"}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الحضور</dt><dd>{halaqah.metrics?.attendanceRate == null ? "—" : `${Math.round(halaqah.metrics.attendanceRate)}٪`}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">وردات</dt><dd>{halaqah.metrics ? halaqah.metrics.wardsApproved : "—"}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الخطة</dt><dd>{halaqah.metrics?.planOnTrackRatio == null ? "—" : `${Math.round(halaqah.metrics.planOnTrackRatio * 100)}٪`}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">تسميعات</dt><dd>{halaqah.metrics ? halaqah.metrics.recitationsCount : "—"}</dd></div>
                    </dl>
                  </li>
                ))}
              </ul>
            )
          }
        >
          {data.halaqat.length === 0 ? (
            <tr><td colSpan={9} className="px-2 py-4 text-center text-sm text-muted-foreground">لا حلقات بعد.</td></tr>
          ) : (
            data.halaqat.map((halaqah) => (
              <tr key={halaqah.name} className="border-b border-border/60 last:border-0">
                <td className="px-2 py-2 font-medium">{halaqah.name}</td>
                <td className="px-2 py-2 text-muted-foreground">{halaqah.teacher}</td>
                <td className="tabular px-2 py-2 text-center">
                  {halaqah.activeStudents === null ? <Badge tone="warn">غير متاح</Badge> : halaqah.activeStudents}
                </td>
                <td className="tabular px-2 py-2 text-center">
                  {halaqah.avgMastery === null ? "—" : `${halaqah.avgMastery}٪`}
                </td>
                <td className="tabular px-2 py-2 text-center">{halaqah.totalPages ?? "—"}</td>
                <td className="tabular px-2 py-2 text-center">
                  {halaqah.metrics?.attendanceRate == null ? "—" : `${Math.round(halaqah.metrics.attendanceRate)}٪`}
                </td>
                <td
                  className="tabular px-2 py-2 text-center"
                  title={halaqah.metrics ? `من ${halaqah.metrics.wardsSubmitted} مُقدَّمة` : undefined}
                >
                  {halaqah.metrics ? halaqah.metrics.wardsApproved : "—"}
                </td>
                <td className="tabular px-2 py-2 text-center">
                  {halaqah.metrics?.planOnTrackRatio == null
                    ? "—"
                    : `${Math.round(halaqah.metrics.planOnTrackRatio * 100)}٪`}
                </td>
                <td
                  className="tabular px-2 py-2 text-center"
                  title={halaqah.metrics?.recitationsAvgScore != null ? `متوسط ${halaqah.metrics.recitationsAvgScore}` : undefined}
                >
                  {halaqah.metrics ? halaqah.metrics.recitationsCount : "—"}
                </td>
              </tr>
            ))
          )}
        </TableCard>
      )}

      {enabled.badges ? (
        <TableCard title="الأوسمة الممنوحة" filename="report-badges.csv" headers={["الوسام", "مرات المنح"]}>
          {data.badges.length === 0 ? (
            <tr><td colSpan={2} className="px-2 py-4 text-center text-sm text-muted-foreground">لا أوسمة ممنوحة في هذه الفترة.</td></tr>
          ) : (
            data.badges.map((badge) => (
              <tr key={badge.name} className="border-b border-border/60 last:border-0">
                <td className="px-2 py-2 font-medium">
                  <span className="me-1">{badge.icon}</span>
                  {badge.name}
                </td>
                <td className="tabular px-2 py-2 text-center">{badge.count}</td>
              </tr>
            ))
          )}
        </TableCard>
      ) : (
        disabled("badges", "ميزة الأوسمة")
      )}
    </div>
  );
}

/** رسوم التقرير من أرقامه نفسها: مقارنة الحلقات (طلاب/حضور/إتقان) والأوسمة */
function ReportCharts({ data }: { data: ReportData }) {
  const halaqat = data.halaqat.filter((h) => h.activeStudents !== null);
  const withAttendance = data.halaqat.filter((h) => h.metrics?.attendanceRate != null);
  const withMastery = data.halaqat.filter((h) => h.avgMastery !== null);

  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
      <Panel title="الطلاب النشطون لكل حلقة" className="lg:col-span-2">
        <HBarChart
          ariaLabel={`الطلاب النشطون لكل حلقة: ${halaqat.map((h) => `${h.name} ${h.activeStudents}`).join("، ")}`}
          bars={halaqat.map((h) => ({ label: h.name, value: h.activeStudents ?? 0, tone: TONES.accent100 }))}
        />
      </Panel>

      <Panel title="نسبة الحضور لكل حلقة">
        <HBarChart
          ariaLabel={`نسبة الحضور لكل حلقة خلال الفترة: ${withAttendance.map((h) => `${h.name} ${Math.round(h.metrics?.attendanceRate ?? 0)}٪`).join("، ")}`}
          bars={withAttendance.map((h) => ({
            label: h.name,
            value: Math.round(h.metrics?.attendanceRate ?? 0),
            tone: (h.metrics?.attendanceRate ?? 0) >= 75 ? TONES.success : TONES.accent70,
            pct: true,
          }))}
        />
      </Panel>

      <Panel title="متوسط الإتقان لكل حلقة">
        <HBarChart
          ariaLabel={`متوسط الإتقان لكل حلقة: ${withMastery.map((h) => `${h.name} ${h.avgMastery}٪`).join("، ")}`}
          bars={withMastery.map((h) => ({
            label: h.name,
            value: h.avgMastery ?? 0,
            tone: (h.avgMastery ?? 0) >= 75 ? TONES.success : TONES.accent70,
            pct: true,
          }))}
        />
      </Panel>

      {data.enabled.badges && (
        <Panel title="الأوسمة الممنوحة خلال الفترة">
          <BarChart
            ariaLabel={`الأوسمة الممنوحة: ${data.badges.map((b) => `${b.name} ${b.count}`).join("، ")}`}
            bars={data.badges.map((b) => ({ label: b.name, value: b.count, tone: TONES.accent70 }))}
          />
        </Panel>
      )}
    </div>
  );
}

/** بطاقة جدول مع تصدير CSV — الزر يختفي عند الطباعة */
function TableCard({
  title,
  filename,
  headers,
  children,
  mobileRows,
}: {
  title: string;
  filename: string;
  headers: string[];
  children: React.ReactNode;
  /** عرض صفوف مكدّسة للجوال (<768px) بدل الجدول العريض؛ الجدول يبقى بالـDOM للتصدير */
  mobileRows?: React.ReactNode;
}) {
  const titleId = `rep-${filename.replace(/[^a-z0-9]+/gi, "-")}`;
  function tableRows() {
    const table = document.querySelector<HTMLTableElement>(`table[data-csv-filename="${filename}"]`);
    return Array.from(table?.querySelectorAll("tbody tr") ?? []).map((row) =>
      Array.from(row.children).map((cell) => cell.textContent?.trim() ?? ""),
    );
  }

  return (
    <section aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-2">
        <SectionTitle id={titleId}>{title}</SectionTitle>
        <Button variant="ghost" className="mb-2.5 !min-h-11 !px-3 text-xs print:hidden" onClick={() => exportCsv(filename, headers, tableRows())}>
          تنزيل ملف Excel
        </Button>
      </div>
      <Card className="p-4">
        {mobileRows && <div className="md:hidden print:hidden">{mobileRows}</div>}
        <div className={mobileRows ? "hidden overflow-x-auto md:block print:block" : "overflow-x-auto"}>
          <table className="w-full text-sm" data-csv-filename={filename}>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {headers.map((header) => (
                  <th key={header} className="px-2 py-2 text-start font-medium">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>{children}</tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}

function TopTable({
  title,
  filename,
  emptyText,
  rows,
}: {
  title: string;
  filename: string;
  emptyText: string;
  rows: TopRow[];
}) {
  return (
    <TableCard title={title} filename={filename} headers={["#", "الاسم", "المجموع", "النسبة"]}>
      {rows.length === 0 ? (
        <tr>
          <td colSpan={4} className="px-2 py-4 text-center text-sm text-muted-foreground">
            {emptyText}
          </td>
        </tr>
      ) : (
        rows.map((row, index) => (
          <tr key={row.name} className="border-b border-border/60 last:border-0">
            <td className="w-10 px-2 py-2">
              <Badge tone={index === 0 ? "warn" : "neutral"}>{index + 1}</Badge>
            </td>
            <td className="px-2 py-2 font-medium">{row.name}</td>
            <td className="tabular px-2 py-2 text-center">
              {row.total} / {row.maxTotal}
            </td>
            <td className="tabular px-2 py-2 text-center">{row.percent}٪</td>
          </tr>
        ))
      )}
    </TableCard>
  );
}

/** CSV بترميز UTF-8 مع BOM حتى تفتح العربية سليمة ببرامج الجداول */
function exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (value: string | number) => {
    let text = String(value);
    // حقن الصيغ في برامج الجداول: خلية نصية تبدأ بـ = + - @ (أو tab/CR) تُسبق بـ '
    if (/^[=+@\t\r-]/.test(text) && !/^-?\d+(\.\d+)?%?$/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(escape).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
