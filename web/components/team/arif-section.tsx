"use client";

import { useEffect, useRef, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { EmptyState, SectionTitle, SurfaceCard, Switch } from "@/components/ds";
import { getPermission, permissionsFor, type PermissionDef } from "@/lib/team/permissions";
import { teamErrorMessage } from "@/lib/team/ui-messages";

/*
  عرفاء الحلقة (009 US8، FR-057، SC-016): طلاب يختارهم المشرف ويختار لكل واحد مهمته: الحضور، الأوراد، أو كلاهما.
  المنح: «إضافة عريف» ← اختيار الطالب ← المهمة ← «منح الصلاحية» = أربع ضغطات. غير المؤهَّل (بلا حساب دخول)
  يظهر بسببه «يحتاج حساب دخول». السقف والأهلية يفرضهما الخادم (409) ونعرض رسالته.
  الواجهة لا تقرّر: الصلاحيات المعروضة من سجل صلاحيات الطالب، والخادم هو الحكم.
*/

export type ArifItem = { studentId: string; name: string; active: boolean; permissions: string[] };
export type ArifCandidate = { studentId: string; name: string; eligible: boolean; reason: string | null };

const taskLabel = (p: PermissionDef | undefined, key: string) => p?.student?.labelAr ?? p?.labelAr ?? key;
const taskDesc = (p: PermissionDef) => p.student?.descAr ?? p.descAr;

type Message = { tone: "ok" | "error"; text: string } | null;

async function patchGrant(studentId: string, key: string, granted: boolean): Promise<{ ok: true } | { ok: false; text: string }> {
  try {
    const res = await fetch(`/api/team/students/${encodeURIComponent(studentId)}/permissions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, granted }),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
    return { ok: false, text: teamErrorMessage(data) };
  } catch {
    return { ok: false, text: "تعذّر الاتصال بالخادم" };
  }
}

export function ArifSection({
  maxArifs,
  arifs,
  candidates,
  onChanged,
}: {
  maxArifs: number;
  arifs: ArifItem[];
  candidates: ArifCandidate[];
  /** بعد نجاح منح/سحب: القائمة الأم تعيد الجلب وتحدّث السجل */
  onChanged: () => void;
}) {
  const studentPermissions = permissionsFor("student");
  const [picking, setPicking] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  /** المهام المختارة للطالب الجديد — لا شيء مُفعّل مسبقاً، المشرف يختار */
  const [tasks, setTasks] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const full = arifs.length >= maxArifs;
  const chosen = candidates.find((c) => c.studentId === chosenId) ?? null;
  // المؤهَّلون أولاً؛ غير المؤهَّل يبقى ظاهراً بسببه (SC-016)
  const ordered = [...candidates].sort((a, b) => Number(b.eligible) - Number(a.eligible));

  useEffect(() => {
    if (picking) pickerRef.current?.focus();
  }, [picking]);

  async function grant(candidate: ArifCandidate) {
    setBusy(candidate.studentId);
    setMessage(null);
    let granted = 0;
    for (const key of tasks) {
      const result = await patchGrant(candidate.studentId, key, true);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.text });
        setBusy(null);
        // مُنحت مهمة وفشلت الثانية: القائمة تعرض ما حُفظ فعلاً
        if (granted > 0) onChanged();
        return;
      }
      granted += 1;
    }
    setBusy(null);
    setPicking(false);
    setChosenId(null);
    setMessage({ tone: "ok", text: `أصبح ${candidate.name} عريفاً` });
    onChanged();
  }

  /** تشغيل/إيقاف مهمة واحدة لعريف قائم؛ إيقاف آخر مهمة يخرجه من القائمة */
  async function toggle(arif: ArifItem, permission: PermissionDef, granted: boolean) {
    setBusy(arif.studentId);
    setMessage(null);
    const result = await patchGrant(arif.studentId, permission.key, granted);
    setBusy(null);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.text });
      return;
    }
    setMessage({ tone: "ok", text: `${taskLabel(permission, permission.key)}: ${granted ? "مُنحت لـ" : "أُلغيت من "}${arif.name}` });
    onChanged();
  }

  async function revoke(arif: ArifItem) {
    setBusy(arif.studentId);
    setMessage(null);
    for (const key of arif.permissions) {
      const result = await patchGrant(arif.studentId, key, false);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.text });
        setBusy(null);
        return;
      }
    }
    setBusy(null);
    setMessage({ tone: "ok", text: `أُلغيت صلاحيات ${arif.name}` });
    onChanged();
  }

  return (
    <section aria-labelledby="team-arifs">
      <SectionTitle id="team-arifs">العرفاء</SectionTitle>
      <SurfaceCard padding="md">
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          العريف طالب تختاره وتختار مهمته: الحضور، أو الأوراد، أو كلاهما. لا يرى محتوى أوراد زملائه، وما يسجّله من أوراد
          يُعتمد فوراً ثم تراجعه من صفحة الأوراد. الحد الأقصى <span className="tabular">{maxArifs}</span> عرفاء.
        </p>

        <p
          role={message?.tone === "error" ? "alert" : "status"}
          className={`mt-2 min-h-5 text-[13px] ${message?.tone === "error" ? "text-destructive" : "text-success"}`}
        >
          {message?.text ?? ""}
        </p>

        {arifs.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">لا عرفاء بعد.</p>
        ) : (
          <ul className="divide-y divide-border">
            {arifs.map((a) => (
              <li key={a.studentId} className="flex min-h-14 flex-wrap items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{a.name}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <Badge tone="good">عريف</Badge>
                    {!a.active && <Badge tone="warn">موقوف</Badge>}
                    {a.permissions.map((key) => (
                      <Badge key={key}>{taskLabel(getPermission(key), key)}</Badge>
                    ))}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  className="min-h-11 shrink-0 px-3"
                  disabled={busy !== null}
                  onClick={() => void revoke(a)}
                  aria-label={`إلغاء كل صلاحيات العريف ${a.name}`}
                >
                  {busy === a.studentId ? "…" : "إلغاء كل صلاحياته"}
                </Button>
                <ul className="w-full space-y-1 pb-1.5">
                  {studentPermissions.map((p) => {
                    const labelId = `arif-${a.studentId}-${p.key}`;
                    const on = a.permissions.includes(p.key);
                    return (
                      <li key={p.key} className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-muted px-3">
                        <span id={labelId} className="min-w-0 text-sm">
                          {taskLabel(p, p.key)}
                        </span>
                        <Switch
                          checked={on}
                          disabled={busy !== null || (!on && !a.active)}
                          aria-labelledby={labelId}
                          onCheckedChange={(next) => void toggle(a, p, next)}
                        />
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 border-t border-border pt-3">
          {full ? (
            <p role="status" className="text-sm text-muted-foreground">
              وصلت الحلقة للحد الأقصى من العرفاء. ألغِ صلاحيات عريف لتضيف غيره.
            </p>
          ) : !picking ? (
            <Button
              className="min-h-11 px-4"
              onClick={() => {
                setPicking(true);
                setChosenId(null);
                setMessage(null);
              }}
            >
              إضافة عريف
            </Button>
          ) : (
            <div ref={pickerRef} tabIndex={-1} className="space-y-3 outline-none">
              {chosen ? (
                <div className="space-y-3">
                  <p className="text-sm leading-relaxed">
                    اختر مهمة <span className="font-semibold">{chosen.name}</span>. تقدر تسحبها في أي وقت.
                  </p>
                  <ul className="space-y-2">
                    {studentPermissions.map((p) => (
                      <li key={p.key} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
                        <span className="min-w-0">
                          <span id={`arif-new-${p.key}`} className="block text-sm font-semibold">
                            {taskLabel(p, p.key)}
                          </span>
                          <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{taskDesc(p)}</span>
                        </span>
                        <Switch
                          checked={tasks.includes(p.key)}
                          disabled={busy !== null}
                          aria-labelledby={`arif-new-${p.key}`}
                          onCheckedChange={(next) => setTasks((prev) => (next ? [...prev, p.key] : prev.filter((k) => k !== p.key)))}
                        />
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    <Button className="min-h-11 px-4" disabled={busy !== null || tasks.length === 0} onClick={() => void grant(chosen)}>
                      {busy === chosen.studentId ? "…" : "منح الصلاحية"}
                    </Button>
                    <Button variant="ghost" className="min-h-11 px-4" disabled={busy !== null} onClick={() => setChosenId(null)}>
                      رجوع
                    </Button>
                  </div>
                </div>
              ) : ordered.length === 0 ? (
                <EmptyState title="لا طلاب فعّالون لإضافتهم." />
              ) : (
                <>
                  <p className="text-sm font-semibold">اختر الطالب</p>
                  <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border">
                    {ordered.map((c) => (
                      <li key={c.studentId}>
                        <button
                          type="button"
                          disabled={!c.eligible}
                          onClick={() => {
                            setChosenId(c.studentId);
                            setTasks([]);
                          }}
                          className="ink-press flex min-h-12 w-full cursor-pointer items-center gap-3 px-3 py-2 text-start hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                        >
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.name}</span>
                          {!c.eligible && <Badge tone="warn">{c.reason ?? "غير مؤهَّل"}</Badge>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!chosen && (
                <Button variant="ghost" className="min-h-11 px-4" onClick={() => setPicking(false)}>
                  إلغاء
                </Button>
              )}
            </div>
          )}
        </div>
      </SurfaceCard>
    </section>
  );
}
