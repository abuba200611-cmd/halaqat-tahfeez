"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

/*
  009 (US9/US10، SC-023/SC-025) — بطاقة التسليم من الذاكرة مرة واحدة. تعرض اسم الدخول وكلمة المرور اللتين
  وضعهما المشرف، مع نسخ كل قيمة أو النسخ كلها، وتحذير واضح أنها لن تظهر ثانيةً. القيم تعيش في حالة
  الواجهة فقط (لا تخزين ولا سجل ولا طباعة)، وتُمسح بإغلاق البطاقة. لا تغيير إجباري لكلمة المرور (قرار المالك).
*/

export type HandoffData = {
  /** مثل «حساب الطالب» / «حساب ولي الأمر» */
  heading: string;
  personName: string;
  /** اسم الدخول إن كان معروفاً */
  username?: string;
  /** سطر بديل حين لا يُعرض اسم دخول (دخول بالبريد) */
  loginNote?: string;
  password: string;
  /** مسار صفحة الدخول (نسبي) ليُضاف في النص المنسوخ */
  loginPath: string;
};

function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // الحافظة قد تُمنع بلا HTTPS — القيمة ظاهرة أمامه ليكتبها يدوياً
    }
  }
  return (
    <div className="space-y-1">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <div className="flex gap-2">
        <output dir="ltr" className="tabular flex min-h-11 min-w-0 flex-1 items-center break-all rounded-xl border border-border bg-background px-3 text-left text-base font-semibold">
          {value}
        </output>
        <Button type="button" variant="ghost" onClick={copy} className="min-h-11 shrink-0 px-4" aria-label={`نسخ ${label}`}>
          {copied ? "نُسخ ✓" : "نسخ"}
        </Button>
      </div>
    </div>
  );
}

export function HandoffCard({ data, onDone }: { data: HandoffData; onDone: () => void }) {
  const [copiedAll, setCopiedAll] = useState(false);

  async function copyAll() {
    const lines = [
      `${data.heading}: ${data.personName}`,
      data.username ? `اسم الدخول: ${data.username}` : (data.loginNote ?? ""),
      `كلمة المرور: ${data.password}`,
      `صفحة الدخول: ${window.location.origin}${data.loginPath}`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      // نفس سبب الحافظة أعلاه
    }
  }

  return (
    <div className="space-y-4" role="group" aria-label="بطاقة تسليم بيانات الدخول">
      <p className="text-[13px] text-muted-foreground">
        {data.heading}: <span className="font-naskh text-foreground">{data.personName}</span>
      </p>
      <p role="alert" className="rounded-2xl border border-border bg-muted px-4 py-3 text-[13px] font-semibold leading-relaxed text-accent-ink">
        تظهر هذه البيانات مرة واحدة فقط ولن نعرضها مرة ثانية ولا نحفظ كلمة المرور. انسخها وسلّمها الآن قبل الإغلاق. إن ضاعت
        تعيد تعيين كلمة المرور من جديد.
      </p>
      {data.username ? (
        <CopyValue label="اسم الدخول" value={data.username} />
      ) : data.loginNote ? (
        <p className="text-[13px] text-muted-foreground">{data.loginNote}</p>
      ) : null}
      <CopyValue label="كلمة المرور" value={data.password} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" onClick={copyAll} className="min-h-11 px-4">
          {copiedAll ? "نُسخ ✓" : "نسخ الكل للإرسال"}
        </Button>
        <Button type="button" onClick={onDone} data-autofocus className="min-h-11 px-5">
          تم التسليم، إغلاق
        </Button>
      </div>
    </div>
  );
}
