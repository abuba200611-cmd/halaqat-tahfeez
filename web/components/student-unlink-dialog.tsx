"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";

/*
  008 — نافذة فكّ دخول الطالب (مشتركة بين صفحة طلاب المعلّم وصفحة حلقة الجامع).
  الافتراضي «فكّ فقط»، ونقل الأوراد مغلق افتراضياً ومخفي مع سطر شرح إن كان وقت الربط مجهولاً.
  عدد الأوراد والحضور المنقولين يظهر قبل التأكيد (FR-024). رموز «أثر» فقط.
*/

type Kind = "password" | "google" | "link";
type Target = { id: string; name: string };
type Preview = {
  kinds: Kind[];
  linkTimeKnown: boolean;
  targets: Target[];
  movable?: { wards: number; attendanceDays: number };
};

export const UNLINK_KIND_LABELS: Record<Kind, string> = {
  password: "اسم مستخدم وكلمة مرور",
  google: "حساب Google",
  link: "التطبيق القديم",
};

const fieldClass =
  "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function isKind(value: unknown): value is Kind {
  return value === "password" || value === "google" || value === "link";
}

function parsePreview(data: unknown): Preview | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.kinds) || !Array.isArray(d.targets)) return null;
  const movable = d.movable as { wards?: unknown; attendanceDays?: unknown } | undefined;
  return {
    kinds: d.kinds.filter(isKind),
    linkTimeKnown: d.linkTimeKnown === true,
    targets: d.targets.flatMap((t) => {
      const r = t as { id?: unknown; name?: unknown };
      return typeof r.id === "string" && typeof r.name === "string" ? [{ id: r.id, name: r.name }] : [];
    }),
    movable:
      movable && typeof movable.wards === "number" && typeof movable.attendanceDays === "number"
        ? { wards: movable.wards, attendanceDays: movable.attendanceDays }
        : undefined,
  };
}

export function StudentUnlinkDialog({
  endpoint,
  studentId,
  studentName,
  onClose,
  onDone,
}: {
  /** مسار الفكّ (GET معاينة / POST تنفيذ) — حسب الدور */
  endpoint: string;
  studentId: string;
  studentName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const titleId = useId();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<"unlink" | "move">("unlink");
  const [target, setTarget] = useState("");
  const [moveActivity, setMoveActivity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // تحميل المعاينة (ومعها العدّ عند اختيار هدف)
  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({ studentId });
    if (mode === "move" && target) query.set("target", target);
    fetch(`${endpoint}?${query.toString()}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(data?.error ?? "تعذّر تحميل بيانات الدخول");
          return;
        }
        const parsed = parsePreview(data);
        if (parsed) {
          setPreview(parsed);
          setLoadError(null);
        } else {
          setLoadError("تعذّر تحميل بيانات الدخول");
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError("تعذّر تحميل بيانات الدخول");
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint, studentId, mode, target]);

  // تركيز أولي على «رجوع»، وEscape يغلق، وإرجاع التركيز عند الإغلاق
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  const targetName = preview?.targets.find((t) => t.id === target)?.name ?? "";
  const canMoveActivity = mode === "move" && preview?.linkTimeKnown === true;
  const canConfirm = !busy && preview !== null && (mode === "unlink" || target !== "");

  async function confirm() {
    if (!canConfirm) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "move"
            ? { studentId, mode, targetStudentId: target, moveActivity: canMoveActivity && moveActivity }
            : { studentId, mode },
        ),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "تعذّر إلغاء الدخول، حاول مرة أخرى");
        return;
      }
      onDone();
    } catch {
      setError("تعذّر إلغاء الدخول، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-sidebar/60 p-0 sm:items-center sm:p-4"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-[20px] border border-border bg-surface p-4 sm:rounded-[20px]">
        <h2 id={titleId} className="font-display text-xl font-bold leading-[1.5]">
          إلغاء دخول <span className="font-naskh">{studentName}</span>
        </h2>

        {loadError ? (
          <p role="alert" className="text-sm text-destructive">
            {loadError}
          </p>
        ) : !preview ? (
          <p role="status" className="text-sm text-muted-foreground">
            جارٍ التحميل…
          </p>
        ) : (
          <>
            <p className="text-[13px] text-muted-foreground">
              الدخول الحالي: {preview.kinds.map((k) => UNLINK_KIND_LABELS[k]).join(" + ")}
            </p>

            <fieldset className="space-y-2">
              <legend className="sr-only">ماذا تريد؟</legend>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3">
                <input
                  type="radio"
                  name="unlink-mode"
                  checked={mode === "unlink"}
                  onChange={() => setMode("unlink")}
                  className="mt-1 h-4 w-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold">إلغاء الدخول فقط</span>
                  <span className="block text-[13px] text-muted-foreground">يخرج الطالب من هذا الاسم، ويبقى الاسم في الحلقة بلا حساب.</span>
                </span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3">
                <input
                  type="radio"
                  name="unlink-mode"
                  checked={mode === "move"}
                  onChange={() => setMode("move")}
                  className="mt-1 h-4 w-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold">نقل الحساب إلى طالب آخر</span>
                  <span className="block text-[13px] text-muted-foreground">
                    إذا دخل باسم غيره بالغلط: يدخل بالبيانات نفسها ويجد اسمه الصحيح.
                  </span>
                </span>
              </label>
            </fieldset>

            {mode === "move" && (
              <div className="space-y-3">
                {preview.targets.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">لا يوجد طالب بلا حساب في هذه الحلقة لنقل الحساب إليه.</p>
                ) : (
                  <label className="block">
                    <span className="text-[13px] text-muted-foreground">الطالب الذي سينتقل إليه الحساب</span>
                    <select
                      value={target}
                      onChange={(e) => {
                        setTarget(e.target.value);
                        setMoveActivity(false);
                      }}
                      className={fieldClass}
                    >
                      <option value="">اختر الطالب…</option>
                      {preview.targets.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {preview.linkTimeKnown ? (
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3">
                    <input
                      type="checkbox"
                      checked={moveActivity}
                      disabled={!target}
                      onChange={(e) => setMoveActivity(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-semibold">انقل ما أرسله الطالب من حسابه منذ الربط</span>
                      <span className="tabular block text-[13px] text-muted-foreground">
                        {target && preview.movable
                          ? `سينتقل ${preview.movable.wards.toLocaleString("en")} ورد و${preview.movable.attendanceDays.toLocaleString("en")} يوم حضور (بالمسح). ما سجّلته أنت يبقى.`
                          : "اختر الطالب لتظهر الأعداد. ما سجّلته أنت يبقى."}
                      </span>
                    </span>
                  </label>
                ) : (
                  <p className="text-[13px] text-muted-foreground">لا نعرف متى رُبط الحساب، فتبقى الأوراد.</p>
                )}
              </div>
            )}

            <p className="rounded-xl bg-muted p-3 text-[13px] leading-6 text-foreground">
              {mode === "move"
                ? `سينتقل حساب الطالب إلى ${targetName ? `«${targetName}»` : "الطالب الذي تختاره"} ويخرج من جلسته الحالية. سجلّات «${studentName}» تبقى إلا ما اخترت نقله.`
                : "سيخرج الطالب من حسابه، ولن يدخل بهذا الاسم بحسابه الحالي. سجلّاته تبقى. تستطيع إعطاءه دخولاً جديداً بعدها."}
            </p>
          </>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button data-autofocus type="button" variant="ghost" onClick={onClose} disabled={busy}>
            رجوع
          </Button>
          <Button type="button" variant="danger" onClick={confirm} disabled={!canConfirm}>
            {busy ? "لحظة…" : mode === "move" ? "نقل الحساب" : "إلغاء دخول الطالب"}
          </Button>
        </div>
      </div>
    </div>
  );
}
