"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { EmptyState, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { teamErrorMessage } from "@/lib/team/ui-messages";
import { ArifSection, type ArifCandidate, type ArifItem } from "./arif-section";
import { TeacherPermissionsCard, type TeamPermission } from "./teacher-permissions-card";
import { TeamHistory } from "./team-history";

/*
  فريق الحلقة (009، FR-026، FR-078): المشرفون والمعلّمون وحالتهم، وصلاحيات كل معلّم، وترقية/تخفيض بتأكيد،
  وسجل التغييرات. للمشرف فقط: الخادم يردّ 403 لغيره فنعرض رسالة واضحة، و404 لحلقة الجامع الأصلية.
  الأدوار في الواجهة «مشرف / معلّم» (الاسم الداخلي assistant لا يظهر).
*/

type Supervisor = { id: number; name: string; isMe: boolean };
type Teacher = { id: number; name: string; active: boolean; permissions: TeamPermission[] };
type TeamData = {
  limits: { maxSupervisors: number; maxArifs: number };
  supervisors: Supervisor[];
  teachers: Teacher[];
  arifs: ArifItem[];
  arifCandidates: ArifCandidate[];
  pendingRegistrations: number;
};

type LoadState = { kind: "loading" } | { kind: "ready"; data: TeamData } | { kind: "forbidden" } | { kind: "mosque" } | { kind: "error" };

type Pending = { action: "promote" | "demote"; id: number; name: string };

function ConfirmDialog({
  title,
  text,
  confirmLabel,
  busy,
  error,
  danger,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  });

  // تركيز أولي على «إلغاء»، وEscape يغلق، وإرجاع التركيز عند الإغلاق
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") cancelRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-end justify-center bg-sidebar/60 p-0 sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md space-y-4 rounded-t-[20px] border border-border bg-surface p-4 sm:rounded-[20px]">
        <h2 id={titleId} className="font-display text-xl font-bold leading-[1.5]">
          {title}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" data-autofocus onClick={onCancel} disabled={busy} className="min-h-11 px-4">
            إلغاء
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} disabled={busy} className="min-h-11 px-4">
            {busy ? "…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function TeamList() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [historyKey, setHistoryKey] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/team")
      .then(async (res): Promise<LoadState> => {
        if (res.status === 403) return { kind: "forbidden" };
        if (res.status === 404) return { kind: "mosque" };
        if (!res.ok) return { kind: "error" };
        return { kind: "ready", data: (await res.json()) as TeamData };
      })
      .catch((): LoadState => ({ kind: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const permissionLabels = useMemo(() => {
    const map: Record<string, string> = {};
    if (state.kind === "ready") {
      for (const t of state.data.teachers) for (const p of t.permissions) map[p.key] = p.labelAr;
    }
    return map;
  }, [state]);

  const onPermissionChanged = useCallback((teacherId: number, key: string, granted: boolean) => {
    setState((cur) =>
      cur.kind === "ready"
        ? {
            kind: "ready",
            data: {
              ...cur.data,
              teachers: cur.data.teachers.map((t) =>
                t.id === teacherId
                  ? { ...t, permissions: t.permissions.map((p) => (p.key === key ? { ...p, granted, overridden: true } : p)) }
                  : t,
              ),
            },
          }
        : cur,
    );
    setHistoryKey((n) => n + 1);
  }, []);

  async function runPending() {
    if (!pending) return;
    setBusy(true);
    setDialogError(null);
    try {
      const res =
        pending.action === "promote"
          ? await fetch("/api/team/supervisors", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ teacherId: pending.id }),
            })
          : await fetch(`/api/team/supervisors/${pending.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
        setDialogError(teamErrorMessage(data));
        return;
      }
      setNotice(pending.action === "promote" ? `تمت ترقية ${pending.name} إلى مشرف` : `أصبح ${pending.name} معلّماً`);
      setPending(null);
      setOpenId(null);
      setHistoryKey((n) => n + 1);
      setReload((n) => n + 1);
    } catch {
      setDialogError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  if (state.kind === "loading") {
    return (
      <div className="space-y-3" role="status" aria-busy="true">
        <span className="sr-only">جارٍ التحميل…</span>
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (state.kind === "forbidden") return <EmptyState title="هذه الصفحة لمشرف الحلقة فقط." />;
  if (state.kind === "mosque") return <EmptyState title="فريق حلقتك تديره إدارة الجامع." />;
  if (state.kind === "error") {
    return (
      <EmptyState
        title="تعذّر تحميل الفريق."
        action={
          <button
            type="button"
            onClick={() => {
              setState({ kind: "loading" });
              setReload((n) => n + 1);
            }}
            className="ink-press min-h-11 cursor-pointer rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            إعادة المحاولة
          </button>
        }
      />
    );
  }

  const { data } = state;
  const canDemote = data.supervisors.length > 1;
  const canPromote = data.supervisors.length < data.limits.maxSupervisors;

  return (
    <div className="space-y-6">
      <p role="status" className="min-h-5 text-[13px] text-success">
        {notice ?? ""}
      </p>

      {data.pendingRegistrations > 0 && (
        <SurfaceCard padding="md">
          <Link href="/students/requests" className="block min-h-11 py-2.5 text-sm font-semibold text-foreground">
            طلبات تسجيل تنتظر قرارك: <span className="tabular">{data.pendingRegistrations}</span>
            <span className="ms-2 text-primary underline">مراجعة الطلبات</span>
          </Link>
        </SurfaceCard>
      )}

      <section aria-labelledby="team-supervisors">
        <SectionTitle id="team-supervisors">المشرفون</SectionTitle>
        <SurfaceCard padding="md">
          <p className="mb-2 text-[13px] text-muted-foreground">
            الحد الأقصى <span className="tabular">{data.limits.maxSupervisors}</span> مشرفين. المشرف يدير الحلقة كلها.
          </p>
          <ul className="divide-y divide-border">
            {data.supervisors.map((s) => (
              <li key={s.id} className="flex min-h-14 items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{s.name}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <Badge tone="good">مشرف</Badge>
                    {s.isMe && <Badge>أنت</Badge>}
                  </span>
                </span>
                {canDemote && (
                  <Button
                    variant="ghost"
                    className="min-h-11 shrink-0 px-3"
                    onClick={() => {
                      setDialogError(null);
                      setPending({ action: "demote", id: s.id, name: s.name });
                    }}
                    aria-label={`تخفيض ${s.name} إلى معلّم`}
                  >
                    تخفيض لمعلّم
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </SurfaceCard>
      </section>

      <section aria-labelledby="team-teachers">
        <SectionTitle id="team-teachers">المعلّمون</SectionTitle>
        {data.teachers.length === 0 ? (
          <EmptyState title="ما عندك معلّمون بعد." text="شارك رابط دعوة المعلّمين من «روابط الدعوة» لينضمّوا." />
        ) : (
          <ul className="space-y-3">
            {data.teachers.map((t) => {
              const open = openId === t.id;
              const panelId = `team-perms-${t.id}`;
              return (
                <li key={t.id}>
                  <SurfaceCard padding="md">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{t.name}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <Badge>معلّم</Badge>
                          {!t.active && <Badge tone="warn">موقوف</Badge>}
                        </span>
                      </span>
                      <Button
                        variant="ghost"
                        className="min-h-11 shrink-0 px-3"
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={() => setOpenId(open ? null : t.id)}
                      >
                        {open ? "إخفاء الصلاحيات" : "الصلاحيات"}
                      </Button>
                      {canPromote && (
                        <Button
                          variant="ghost"
                          className="min-h-11 shrink-0 px-3"
                          disabled={!t.active}
                          onClick={() => {
                            setDialogError(null);
                            setPending({ action: "promote", id: t.id, name: t.name });
                          }}
                          aria-label={`ترقية ${t.name} إلى مشرف`}
                        >
                          ترقية لمشرف
                        </Button>
                      )}
                    </div>
                    {open && (
                      <div id={panelId} className="mt-3 border-t border-border pt-2">
                        <TeacherPermissionsCard
                          teacherId={t.id}
                          permissions={t.permissions}
                          onChanged={(key, granted) => onPermissionChanged(t.id, key, granted)}
                        />
                      </div>
                    )}
                  </SurfaceCard>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ArifSection
        maxArifs={data.limits.maxArifs}
        arifs={data.arifs ?? []}
        candidates={data.arifCandidates ?? []}
        onChanged={() => {
          setHistoryKey((n) => n + 1);
          setReload((n) => n + 1);
        }}
      />

      <section aria-labelledby="team-history">
        <SectionTitle id="team-history">سجل الفريق</SectionTitle>
        <TeamHistory refreshKey={historyKey} permissionLabels={permissionLabels} />
      </section>

      {pending && (
        <ConfirmDialog
          title={pending.action === "promote" ? `ترقية ${pending.name} إلى مشرف؟` : `تخفيض ${pending.name} إلى معلّم؟`}
          text={
            pending.action === "promote"
              ? "يصير مشرفاً يدير الحلقة كلها: الطلاب والفريق والإعدادات."
              : "يصير معلّماً بالصلاحيات الأساسية للتدريس فقط، وتُنهى جلساته الحالية فيدخل من جديد."
          }
          confirmLabel={pending.action === "promote" ? "نعم، رقّه" : "نعم، خفّضه"}
          danger={pending.action === "demote"}
          busy={busy}
          error={dialogError}
          onConfirm={runPending}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
