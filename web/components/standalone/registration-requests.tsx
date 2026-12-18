"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Badge, Button } from "@/components/ui";
import { LEVEL_LABELS, isLevel } from "@/lib/enrollment";

/*
  طلبات التسجيل العام (009 US5، FR-045/106/107): رابط الحلقة العام (نسخ، تجديد، إغلاق/فتح بضغطة) للمشرف،
  وقائمة الطلبات بانتظار القرار لمن لديه «إدارة الطلاب». القبول ينشئ الطالب؛ لا طالب بلا قبول صريح.
*/

type RequestItem = { id: number; name: string; phone: string; birthYear: number | null; level: string | null; createdAt: string };
type LinkInfo = { link: string; open: boolean; pending: number };
type ListState =
  | { kind: "loading" }
  | { kind: "ready"; requests: RequestItem[] }
  | { kind: "closed" }
  | { kind: "forbidden" }
  | { kind: "mosque" }
  | { kind: "error" };

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("ar", { day: "numeric", month: "short" });

export function RegistrationRequests() {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [link, setLink] = useState<LinkInfo | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    const [reqRes, linkRes] = await Promise.all([
      fetch("/api/teacher/registration-requests").catch(() => null),
      fetch("/api/halaqah/registration-link").catch(() => null),
    ]);
    setLink(linkRes?.ok ? ((await linkRes.json()) as LinkInfo) : null);
    if (!reqRes) return setList({ kind: "error" });
    if (reqRes.ok) return setList({ kind: "ready", requests: ((await reqRes.json()) as { requests: RequestItem[] }).requests });
    const data = (await reqRes.json().catch(() => ({}))) as { code?: string };
    if (reqRes.status === 404) return setList({ kind: "mosque" });
    if (reqRes.status === 403) return setList({ kind: data.code === "FEATURE_DISABLED" ? "closed" : "forbidden" });
    setList({ kind: "error" });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- جلب أولي عند التحميل
    void load();
  }, [load]);

  async function decide(id: number, decision: "accept" | "reject") {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch("/api/teacher/registration-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) setMessage({ tone: "ok", text: decision === "accept" ? "تمت إضافة الطالب إلى الحلقة." : "تم رفض الطلب." });
      else setMessage({ tone: "error", text: data.error ?? "تعذّر تنفيذ القرار" });
      await load();
    } catch {
      setMessage({ tone: "error", text: "تعذّر الاتصال بالخادم" });
    } finally {
      setBusyId(null);
    }
  }

  async function setOpen(enabled: boolean) {
    setLinkBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/halaqah/features", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "registration", enabled }),
      });
      if (!res.ok) setMessage({ tone: "error", text: "تعذّر تغيير حالة التسجيل" });
      else setMessage({ tone: "ok", text: enabled ? "فُتح التسجيل العام." : "أُغلق التسجيل العام. الطلبات الواردة محفوظة." });
      await load();
    } catch {
      setMessage({ tone: "error", text: "تعذّر الاتصال بالخادم" });
    } finally {
      setLinkBusy(false);
    }
  }

  async function rotate() {
    if (!window.confirm("سيتوقف الرابط الحالي فوراً ويُنشأ رابط جديد. متابعة؟")) return;
    setLinkBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/halaqah/registration-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rotate: true }),
      });
      if (res.ok) setMessage({ tone: "ok", text: "تم تجديد الرابط. الرابط القديم لم يعد يعمل." });
      else setMessage({ tone: "error", text: "تعذّر تجديد الرابط" });
      await load();
    } catch {
      setMessage({ tone: "error", text: "تعذّر الاتصال بالخادم" });
    } finally {
      setLinkBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.link);
      setMessage({ tone: "ok", text: "تم نسخ الرابط." });
    } catch {
      setMessage({ tone: "error", text: "تعذّر النسخ، انسخ الرابط يدوياً." });
    }
  }

  return (
    <div className="space-y-5">
      <p role="status" className="min-h-5 text-[13px]">
        {message && <span className={message.tone === "ok" ? "text-success" : "text-destructive"}>{message.text}</span>}
      </p>

      {link && (
        <section aria-labelledby="reg-link">
          <SectionTitle id="reg-link">رابط التسجيل العام</SectionTitle>
          <SurfaceCard padding="md" className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge tone={link.open ? "good" : "neutral"}>{link.open ? "مفتوح" : "مغلق"}</Badge>
              <p className="text-[13px] text-muted-foreground">
                {link.open ? "أي شخص معه الرابط يستطيع إرسال طلب، ولا يصير طالباً حتى تقبله." : "الرابط لا يستقبل طلبات حالياً، والطلبات الواردة محفوظة."}
              </p>
            </div>
            <p dir="ltr" className="select-all break-all rounded-xl bg-muted px-3 py-2 text-start text-[13px] text-foreground">
              {link.link}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={copy} disabled={linkBusy} className="min-h-11 px-4">
                نسخ الرابط
              </Button>
              <Button variant={link.open ? "danger" : "primary"} onClick={() => setOpen(!link.open)} disabled={linkBusy} className="min-h-11 px-4">
                {link.open ? "إغلاق التسجيل" : "فتح التسجيل"}
              </Button>
              <Button variant="ghost" onClick={rotate} disabled={linkBusy} className="min-h-11 px-4">
                تجديد الرابط
              </Button>
            </div>
          </SurfaceCard>
        </section>
      )}

      <section aria-labelledby="reg-requests">
        <SectionTitle id="reg-requests">
          طلبات بانتظار القرار
          {list.kind === "ready" && list.requests.length > 0 && <span className="tabular"> ({list.requests.length})</span>}
        </SectionTitle>
        {list.kind === "loading" && (
          <div className="space-y-2" aria-busy="true" aria-label="جارٍ التحميل">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        )}
        {list.kind === "closed" && (
          <EmptyState title="التسجيل العام مغلق" text="الطلبات الواردة محفوظة وتظهر هنا عند إعادة فتح التسجيل." />
        )}
        {list.kind === "forbidden" && <EmptyState title="لا تملك صلاحية «إدارة الطلاب»" text="اطلبها من مشرف الحلقة." />}
        {list.kind === "mosque" && <EmptyState title="التسجيل تديره إدارة الجامع" />}
        {list.kind === "error" && <EmptyState title="تعذّر تحميل الطلبات، حاول مرة أخرى." />}
        {list.kind === "ready" && list.requests.length === 0 && <EmptyState title="لا طلبات بانتظار القرار." />}
        {list.kind === "ready" && list.requests.length > 0 && (
          <ul className="space-y-2">
            {list.requests.map((r) => (
              <li key={r.id}>
                <SurfaceCard padding="md">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.name}</span>
                    <span className="tabular text-xs text-muted-foreground">{dateLabel(r.createdAt)}</span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                    {r.phone && (
                      <span dir="ltr" className="tabular">
                        {r.phone}
                      </span>
                    )}
                    {r.birthYear !== null && <span className="tabular">مواليد {r.birthYear}</span>}
                    {r.level && isLevel(r.level) && <Badge>{LEVEL_LABELS[r.level]}</Badge>}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button onClick={() => decide(r.id, "accept")} disabled={busyId !== null} className="min-h-11 flex-1 px-4">
                      {busyId === r.id ? "…" : "قبول"}
                    </Button>
                    <Button variant="danger" onClick={() => decide(r.id, "reject")} disabled={busyId !== null} className="min-h-11 flex-1 px-4">
                      رفض
                    </Button>
                  </div>
                </SurfaceCard>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
