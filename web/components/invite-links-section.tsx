"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button } from "@/components/ui";
import Link from "next/link";
import { SectionTitle, SurfaceCard, Switch } from "@/components/ds";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { roleLabelAr } from "@/lib/halaqah-scope";
import { teamErrorMessage } from "@/lib/team/ui-messages";

/**
 * رابط دعوة ثابت لهذه الحلقة — يشاركه المعلّم مع طلابه (قروب واتساب
 * مثلاً)، وكل من يفتحه وينشئ حسابه بنظام تسجيل الورد ينضم فوراً لهذه
 * الحلقة بلا أي إدخال يدوي (لا إضافة طالب، ولا ربط اسم مستخدم).
 */
type TeamMember = {
  id: number;
  teacherName: string;
  /** للمشرف فقط — المساعد لا يستلم الحقل من الخادم */
  username?: string;
  role: "supervisor" | "assistant";
  deactivatedAt: string | null;
};

function memberDisplayName(member: TeamMember) {
  return member.teacherName || member.username || "معلّم";
}

/** توضيح رابط دعوة المعلّمين — مستقل مقابل جامع (للاختبار والعرض) */
export function teacherColleagueInviteHint(scoped: boolean): string {
  return scoped
    ? "رابط مختلف تماماً عن رابط الطلاب أعلاه — من يفتحه وينشئ حسابه ينضم كمعلّم لنفس حلقتك، ويعمل بالصلاحيات التي تمنحها له من فريق الحلقة."
    : "رابط مختلف تماماً عن رابط الطلاب أعلاه — من يفتحه وينشئ حسابه ينضم كمعلّم مساعد لنفس حلقتك (يشوف طلابك ويتابع معك الأوراد والحضور، وتبقى بيانات دخول الطلاب لك وحدك)، بدل ما ينشئ حلقة جديدة.";
}

/** حقل رابط بزر نسخ — نفس الشكل يتكرّر لكل نوع رابط دعوة بالقسم أدناه */
function CopyLinkField({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // بعض المتصفحات تمنع الكتابة للحافظة بلا HTTPS — الرابط ظاهر بالحقل أصلاً
    }
  }

  return (
    <div className="flex gap-2">
      <input
        readOnly
        dir="ltr"
        value={link}
        aria-label="رابط الدعوة"
        onFocus={(e) => e.currentTarget.select()}
        className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-left text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      <Button onClick={copy} className="min-h-11 shrink-0 px-4">
        {copied ? "نُسخ ✓" : "نسخ"}
      </Button>
    </div>
  );
}

/**
 * زر تجديد رابط دعوة (الطلاب أو المعلّمين) — مع تأكيد لأنه يُبطل الرابط الحالي فوراً (FR-101).
 * رابط الطلاب يعود جاهزاً من الخادم؛ رابط المعلّمين يعود رمزاً فنبني منه الرابط بنفس صيغة GET.
 */
function RotateInviteButton({
  endpoint,
  label,
  confirmText,
  buildLink,
  onRotated,
}: {
  endpoint: string;
  label: string;
  confirmText: string;
  buildLink: (data: { link?: string; inviteCode?: string }) => string | null;
  onRotated: (link: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function rotate() {
    if (!confirm(confirmText)) return;
    setBusy(true);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      if (res.ok) {
        const link = buildLink((await res.json()) as { link?: string; inviteCode?: string });
        if (link) onRotated(link);
      }
    } catch {
      // فشل التجديد لا يغيّر الرابط المعروض — الرابط القديم ما زال صالحاً
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="ghost" onClick={rotate} disabled={busy} className="min-h-11 shrink-0 px-4">
      {busy ? "…" : label}
    </Button>
  );
}

/**
 * قسم واحد يجمع كل روابط دعوة الحلقة — بدل ما تكون بطاقات متفرّقة يصعب
 * تمييزها، كل نوع رابط له أيقونة وعنوان واضح يفرّقه عن الثاني فوراً:
 * 🎓 للطلاب (ينضمّون بأنفسهم لتسجيل ورد) مقابل 👥 لمعلّم مساعد (ينضم
 * بصلاحيات مطابقة تماماً لنفس الحلقة).
 */
export function InviteLinksSection() {
  const [studentLink, setStudentLink] = useState<string | null>(null);
  const [teacherLink, setTeacherLink] = useState<string | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  // زر الإيقاف/التفعيل للمشرف فقط — الدور من الخادم (/api/teacher/settings)،
  // لا من أي افتراض بالواجهة
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [busyAssistantId, setBusyAssistantId] = useState<number | null>(null);
  // 009 (FR-081): حلقة بصلاحيات فردية تسمّي الأدوار «مشرف/معلّم» وتعرض الترقية والتخفيض؛ حلقة الجامع الأصلية كما هي
  const scoped = useTeacherNav().access?.permissionScoped === true;
  const [roleMessage, setRoleMessage] = useState<string | null>(null);

  const loadTeam = useCallback(() => {
    fetch("/api/teacher/invite-colleague")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { link?: string; team?: TeamMember[] } | null) => {
        if (data?.link) setTeacherLink(data.link);
        if (data?.team) setTeam(data.team);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/teacher/invite")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { link?: string } | null) => {
        if (data?.link) setStudentLink(data.link);
      })
      .catch(() => {});

    loadTeam();

    fetch("/api/teacher/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { role?: "supervisor" | "assistant" } | null) => {
        if (data?.role) setIsSupervisor(data.role === "supervisor");
      })
      .catch(() => {});
  }, [loadTeam]);

  async function toggleAssistant(member: TeamMember, active: boolean) {
    if (!active) {
      const name = memberDisplayName(member);
      if (!confirm(`إيقاف ${name} يمنعه من الدخول ويُنهي جلساته فوراً — بياناته وأفعاله السابقة تبقى كما هي. المتابعة؟`)) {
        return;
      }
    }
    setBusyAssistantId(member.id);
    try {
      const res = await fetch(`/api/teacher/assistants/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      if (res.ok) loadTeam();
    } catch {
      // فشل الطلب يُبقي الحالة المعروضة كما هي — القائمة تُعاد جلبها لاحقاً
    } finally {
      setBusyAssistantId(null);
    }
  }

  async function changeRole(member: TeamMember, action: "promote" | "demote") {
    const name = memberDisplayName(member);
    const ask =
      action === "promote"
        ? `ترقية ${name} إلى مشرف؟ يصير يدير الحلقة كلها: الطلاب والفريق والإعدادات.`
        : `تخفيض ${name} إلى معلّم؟ يبقى معه التدريس الأساسي فقط، وتُنهى جلساته فيدخل من جديد.`;
    if (!confirm(ask)) return;
    setBusyAssistantId(member.id);
    setRoleMessage(null);
    try {
      const res =
        action === "promote"
          ? await fetch("/api/team/supervisors", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ teacherId: member.id }),
            })
          : await fetch(`/api/team/supervisors/${member.id}`, { method: "DELETE" });
      if (res.ok) {
        loadTeam();
      } else {
        const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
        setRoleMessage(teamErrorMessage(data));
      }
    } catch {
      setRoleMessage("تعذّر الاتصال بالخادم");
    } finally {
      setBusyAssistantId(null);
    }
  }

  if (!studentLink && !teacherLink && team.length === 0) return null;

  return (
    <div className="no-print space-y-5 lg:space-y-6">
      {studentLink && (
        <section aria-labelledby="invite-students-title">
          <SectionTitle id="invite-students-title">
            <span aria-hidden>🎓</span> للطلاب
          </SectionTitle>
          <SurfaceCard padding="md" className="space-y-3">
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              هذا رابط الطلاب الوحيد لحلقتك. شاركه مع طلابك (بقروب واتساب مثلاً) — كل من يفتحه ويسجّل بحساب جوجل ويكتب اسمه
              ينضم لحلقتك تلقائياً، بلا ما تحتاج تضيفه أو تربطه يدوياً.
            </p>
            <div className="flex flex-wrap gap-2">
              <div className="min-w-0 flex-1 basis-60">
                <CopyLinkField link={studentLink} />
              </div>
              {isSupervisor && (
                <RotateInviteButton
                  endpoint="/api/teacher/invite/rotate"
                  label="تجديد رابط الطلاب"
                  confirmText="تجديد الرابط يُبطل الرابط الحالي — الطلاب الذين لم يسجّلوا بعد سيحتاجون الرابط الجديد. المتابعة؟"
                  buildLink={(d) => d.link ?? null}
                  onRotated={setStudentLink}
                />
              )}
            </div>
          </SurfaceCard>
        </section>
      )}

      {(teacherLink || team.length > 0) && (
        <section aria-labelledby="invite-team-title">
          <SectionTitle id="invite-team-title">
            <span aria-hidden>👥</span> {teacherLink ? (scoped ? "لمعلّم" : "لمعلّم مساعد") : "فريق الحلقة"}
          </SectionTitle>
          <SurfaceCard padding="md" className="space-y-3">
            {teacherLink && (
              <>
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  {teacherColleagueInviteHint(scoped)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <div className="min-w-0 flex-1 basis-60">
                    <CopyLinkField link={teacherLink} />
                  </div>
                  {isSupervisor && (
                    <RotateInviteButton
                      endpoint="/api/teacher/invite-colleague/rotate"
                      label={scoped ? "تجديد رابط المعلّمين" : "تجديد رابط المعلّم المساعد"}
                      confirmText="تجديد الرابط يُبطل الرابط الحالي فوراً — من لم ينضم بعد يحتاج الرابط الجديد، ومن انضم سابقاً يبقى في الفريق. المتابعة؟"
                      buildLink={(d) => (d.inviteCode ? `${window.location.origin}/?join=${d.inviteCode}` : null)}
                      onRotated={setTeacherLink}
                    />
                  )}
                </div>
              </>
            )}
            {roleMessage && (
              <p role="alert" className="text-[13px] text-destructive">
                {roleMessage}
              </p>
            )}
            {team.length > 0 && (
              <ul className="divide-y divide-border">
                {team.map((t) => {
                  const name = memberDisplayName(t);
                  return (
                    <li key={t.id} className="flex min-h-14 items-center gap-3 py-1.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{name}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone={t.role === "supervisor" ? "good" : "neutral"}>
                            {roleLabelAr(t.role, scoped)}
                          </Badge>
                          {t.deactivatedAt && <Badge tone="warn">موقوف</Badge>}
                        </span>
                      </span>
                      {scoped && isSupervisor && (
                        <Button
                          variant="ghost"
                          disabled={busyAssistantId === t.id || (t.role === "assistant" && t.deactivatedAt !== null)}
                          onClick={() => changeRole(t, t.role === "assistant" ? "promote" : "demote")}
                          className="min-h-11 shrink-0 px-3"
                          aria-label={`${t.role === "assistant" ? "ترقية" : "تخفيض"} ${name}`}
                        >
                          {t.role === "assistant" ? "ترقية لمشرف" : "تخفيض لمعلّم"}
                        </Button>
                      )}
                      {isSupervisor && t.role === "assistant" && (
                        <Switch
                          checked={t.deactivatedAt === null}
                          disabled={busyAssistantId === t.id}
                          onCheckedChange={(next) => toggleAssistant(t, next)}
                          aria-label={`تفعيل حساب ${name}`}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {scoped && isSupervisor && (
              <Link href="/team" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink underline-offset-4 hover:underline">
                إدارة الفريق وصلاحياته
              </Link>
            )}
          </SurfaceCard>
        </section>
      )}
    </div>
  );
}
