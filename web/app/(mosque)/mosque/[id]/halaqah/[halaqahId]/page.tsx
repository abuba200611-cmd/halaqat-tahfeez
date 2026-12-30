"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Badge, Button, Card, Empty } from "@/components/mosque/ui";
import { StudentUnlinkDialog, UNLINK_KIND_LABELS } from "@/components/student-unlink-dialog";
import { STUDENT_ACTIONS, StudentActionsHelp } from "@/components/student-actions-help";
import { loginSourceLabel, parseLoginSource, type LoginSourceValue } from "@/lib/login-source-label";
import { PageHeader } from "@/components/mosque/page-header";
import { SectionTitle, StatCard } from "@/components/ds";
import { DashboardShell } from "@/components/mosque/shell";
import { mosqueNavItems } from "@/components/mosque/mosque-nav";
import { BookIcon } from "@/components/mosque/icons";

import { MosqueSignInRequired } from "@/components/mosque/sign-in-required";
type Halaqah = { id: number; mosqueId: number; halaqahName: string; teacherName: string };
type RosterStudent = { name: string; group: string; pages: number; avgMastery: number; active: boolean };
type Roster = { teacherName: string; halaqahName: string; students: RosterStudent[] };
type MosqueInfo = { name: string; features: Record<string, boolean> };

type LoginEntry = { id: string; name: string; kinds: (keyof typeof UNLINK_KIND_LABELS)[]; source: LoginSourceValue | null };

type Role = "super" | "mosque" | null;

export default function HalaqahDetailPage() {
  const params = useParams<{ id: string; halaqahId: string }>();
  const mosqueId = Number(params.id);
  const halaqahId = Number(params.halaqahId);

  const [role, setRole] = useState<Role | "checking">("checking");
  const [mosqueInfo, setMosqueInfo] = useState<MosqueInfo | null>(null);
  const [data, setData] = useState<{ halaqah: Halaqah; roster: Roster } | null | undefined>(undefined);
  // 008: حسابات الطلاب (من له دخول) وفكّ الدخول — null = لم يُجلب/تعذّر
  const [logins, setLogins] = useState<LoginEntry[] | null>(null);
  const [unlinkFor, setUnlinkFor] = useState<LoginEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    async function check() {
      const superRes = await fetch("/api/admin/me").then((r) => r.json()).catch(() => ({ admin: false })); // 404 على المستضيف العام
      if (superRes.admin) {
        setRole("super");
        return;
      }
      const mosqueRes = await fetch("/api/mosque-admin/me").then((r) => r.json());
      if (mosqueRes.admin && mosqueRes.admin.mosqueId === mosqueId) {
        setRole("mosque");
        return;
      }
      setRole(null);
    }
    check().catch(() => setRole(null));
  }, [mosqueId]);

  const loadLogins = useCallback(() => {
    fetch(`/api/mosques/${mosqueId}/halaqahs/${halaqahId}/students/logins`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { students?: { id?: unknown; name?: unknown; kinds?: unknown; source?: unknown }[] } | null) => {
        if (!Array.isArray(d?.students)) return;
        setLogins(
          d.students.flatMap((e) =>
            typeof e.id === "string" && typeof e.name === "string" && Array.isArray(e.kinds)
              ? [{ id: e.id, name: e.name, kinds: e.kinds.filter((k): k is LoginEntry["kinds"][number] => k in UNLINK_KIND_LABELS), source: parseLoginSource(e.source) }]
              : [],
          ),
        );
      })
      .catch(() => undefined);
  }, [mosqueId, halaqahId]);

  useEffect(() => {
    if (role !== "super" && role !== "mosque") return;
    loadLogins();
    fetch(`/api/mosques/${mosqueId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { mosque: { name: string }; features: Record<string, boolean> } | null) => {
        if (d) setMosqueInfo({ name: d.mosque.name, features: d.features });
      })
      .catch(() => undefined);
    fetch(`/api/halaqahs/${halaqahId}/roster`)
      .then((res) => (res.ok ? res.json() : null))
      .then(setData)
      .catch(() => setData(null));
  }, [role, mosqueId, halaqahId, loadLogins]);

  async function logout() {
    await fetch(role === "mosque" ? "/api/mosque-admin/logout" : "/api/admin/logout", { method: "POST" });
    setRole(null);
  }

  if (role === "checking") return <Empty title="جارٍ التحقق…" />;
  if (!role) {
    return (
      <MosqueSignInRequired />
    );
  }
  if (data === undefined) return <Empty title="جارٍ التحميل…" />;
  if (!data) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10 text-center">
        <p className="text-sm text-destructive">تعذّر جلب بيانات الحلقة حالياً — حاول لاحقاً.</p>
        <Link href={`/mosque/${mosqueId}`} className="mt-3 text-sm text-accent-ink hover:underline">
          الرجوع لصفحة الجامع
        </Link>
      </main>
    );
  }

  const { roster } = data;
  const activeCount = roster.students.filter((s) => s.active).length;

  return (
    <DashboardShell
      nav={mosqueNavItems({
        mosqueId,
        mosqueName: mosqueInfo?.name ?? "الجامع",
        features: mosqueInfo?.features ?? {},
        isSuper: role === "super",
        extra: {
          href: `/mosque/${mosqueId}/halaqah/${halaqahId}`,
          label: roster.halaqahName,
          icon: <BookIcon />,
          active: true,
        },
      })}
      title={roster.halaqahName}
      subtitle={roster.teacherName || "الطلاب المسجّلون بهذه الحلقة"}
      userLabel={role === "super" ? "المشرف العام" : "مدير الجامع"}
      onLogout={logout}
      mosqueBrand={{ id: mosqueId, name: mosqueInfo?.name ?? "الجامع" }}
    >
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <PageHeader title={roster.halaqahName} subtitle={roster.teacherName || "الطلاب المسجّلون بهذه الحلقة"} />
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="إجمالي الطلاب" value={roster.students.length} />
          <StatCard label="النشطون" value={activeCount} />
        </div>

        <section aria-labelledby="roster-title">
        <SectionTitle id="roster-title">طلاب الحلقة</SectionTitle>
        {roster.students.length === 0 ? (
          <Empty title="ما فيه طلاب مسجّلون بهذه الحلقة بعد." />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-right text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr className="text-xs text-muted-foreground">
                  <th className="px-3 py-3 font-medium">الاسم</th>
                  <th className="px-3 py-3 font-medium">المجموعة</th>
                  <th className="px-3 py-3 font-medium">المحفوظ</th>
                  <th className="px-3 py-3 font-medium">الإتقان</th>
                  <th className="px-3 py-3 font-medium">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {roster.students.map((s, i) => (
                  <tr key={i}>
                    <td className="px-3 py-3 font-medium">{s.name}</td>
                    <td className="px-3 py-3 text-muted-foreground">{s.group || "—"}</td>
                    <td className="tabular px-3 py-3">{s.pages} ص</td>
                    <td className="px-3 py-3">
                      <Badge tone={s.avgMastery >= 75 ? "good" : s.avgMastery >= 55 ? "neutral" : "warn"}>
                        {s.avgMastery}٪
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={s.active ? "good" : "neutral"}>{s.active ? "نشط" : "غير نشط"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        </section>

        <section aria-labelledby="logins-title">
          <SectionTitle id="logins-title">حسابات الطلاب</SectionTitle>
          {notice && (
            <p role="status" className="mb-3 rounded-xl border border-border bg-success-soft px-4 py-3 text-sm font-medium text-success">
              {notice}
            </p>
          )}
          {logins === null ? (
            <Empty title="جارٍ تحميل حسابات الطلاب…" />
          ) : logins.length === 0 ? (
            <Empty title="لا طلاب لهم حسابات دخول في هذه الحلقة." />
          ) : (
            <div className="space-y-3">
            <StudentActionsHelp actions={["unlink"]} />
            <Card>
              <ul className="divide-y divide-border">
                {logins.map((entry) => {
                  const source = loginSourceLabel(entry.source);
                  return (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{entry.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {entry.kinds.map((kind) => (
                            <Badge key={kind}>{UNLINK_KIND_LABELS[kind]}</Badge>
                          ))}
                          <Badge tone={source.tone === "good" ? "good" : source.tone === "warn" ? "warn" : "neutral"}>{source.text}</Badge>
                        </div>
                      </div>
                      <Button variant="ghost" onClick={() => setUnlinkFor(entry)}>
                        {STUDENT_ACTIONS.unlink.label}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </Card>
            </div>
          )}
        </section>
      </div>

      {unlinkFor && (
        <StudentUnlinkDialog
          endpoint={`/api/mosques/${mosqueId}/halaqahs/${halaqahId}/students/unlink-login`}
          studentId={unlinkFor.id}
          studentName={unlinkFor.name}
          onClose={() => setUnlinkFor(null)}
          onDone={() => {
            setUnlinkFor(null);
            setNotice("تم إلغاء دخول الطالب");
            loadLogins();
          }}
        />
      )}
    </DashboardShell>
  );
}
