"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { parseMosqueJoinInput } from "@/lib/join-link";
import { mosqueLabel } from "@/lib/mosque-name";

/** حقل إدخال موحّد (≥44px) */
const INPUT =
  "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const LABEL = "block text-[13px] font-medium text-foreground";

/**
 * توضيح أثر الانضمام (009 US6، FR-047–049، FR-079): يُعرض قبل التأكيد وفي قسم «الانضمام لجامع».
 * نص ثابت بلا بيانات؛ يصلح لأي حلقة تنضمّ لأول مرة.
 */
export const JOIN_EFFECT_NOTES: readonly string[] = [
  "يرى مدير الجامع إحصائيات حلقتك (عدد الطلاب النشطين والمحفوظ والإتقان) وقائمة طلابك بأسمائهم.",
  "يتولّى الجامع تفعيل المميزات من إعداداته، وتختفي شاشة «مميزات حلقتي».",
  "لا يُحذف شيء: بياناتك وإعدادات مميزاتك تبقى محفوظة.",
  "يبقى فريقك كما هو: المشرفون والمعلّمون بصلاحياتهم، والعرفاء، وأوراد المعلّمين الشخصية، ولك أن تواصل منح الصلاحيات وتعديلها من «فريق الحلقة».",
  "لا يتغيّر شيء في حلقات الجامع الأخرى.",
];

export function JoinEffectNotes() {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">ماذا يتغيّر بعد الانضمام؟</p>
      <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed text-muted-foreground">
        {JOIN_EFFECT_NOTES.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  );
}

type Current = { role: "supervisor" | "assistant"; mosque: { name: string; city: string } | null };

/**
 * «الانضمام لجامع» — يلصق المعلّم رابط الانضمام كاملاً أو رمزه، فنستخرج الرمز
 * بالعميل ونفتح صفحة /join-mosque القائمة (معاينة + زر «انضم»). المشرف فقط
 * ينضم؛ المعلّم يرى جامع الحلقة إن وُجد.
 */
export function JoinMosqueBox() {
  const router = useRouter();
  const [current, setCurrent] = useState<Current | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/teacher/mosque")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Current | null) => setCurrent(data))
      .catch(() => {});
  }, []);

  function go(event: React.FormEvent) {
    event.preventDefault();
    const code = parseMosqueJoinInput(value);
    if (!code) {
      setError("الرابط أو الرمز غير مفهوم — الصق رابط الانضمام كما وصلك من مدير الجامع");
      return;
    }
    setError(null);
    router.push(`/join-mosque?code=${encodeURIComponent(code)}`);
  }

  const canJoin = current?.role !== "assistant";

  return (
    <SurfaceCard padding="md" className="space-y-3">
      <h2 className="text-[15px] font-semibold">الانضمام لجامع</h2>
      {current?.mosque && (
        <p className="text-sm">
          حلقتك منضمّة حالياً إلى <span className="font-semibold">{mosqueLabel(current.mosque.name)}</span>
          {current.mosque.city ? ` — ${current.mosque.city}` : ""}.
        </p>
      )}
      {canJoin ? (
        <form onSubmit={go} className="space-y-2">
          <label className={LABEL}>
            رابط الانضمام أو رمزه
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              dir="ltr"
              placeholder="https://…/join-mosque?code=…"
              autoComplete="off"
              className={`${INPUT} mt-1 text-start`}
            />
          </label>
          <JoinEffectNotes />
          <p className="text-[13px] text-muted-foreground">
            اطلب رابط الانضمام من مدير الجامع (من لوحة الجامع ← رابط انضمام المعلّمين) والصقه هنا
          </p>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={!value.trim()} className="min-h-11 rounded-xl px-5">متابعة</Button>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">الانضمام لجامع من صلاحية مشرف الحلقة.</p>
      )}
    </SurfaceCard>
  );
}
