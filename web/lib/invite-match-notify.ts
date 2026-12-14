import { after } from "next/server";
import { sendPushToHalaqah } from "@/lib/push";

/*
  007 — إشعارات المعلّم بعد تسجيل طالب بالدعوة (FR-019/FR-020). على نمط lib/ward-notify.ts:
  after() بعد إرجاع الرد + سقف 3 ثوانٍ + try/catch فلا يؤخّر التسجيل ولا يُفشله.
  النص يحوي اسم السجل المربوط (من قاعدة بياناتنا) فقط؛ لا اسماً كتبه الطالب ولا أي مرشّح عند الالتباس.
*/

const SEND_TIMEOUT_MS = 3000;

function schedule(halaqahId: number, payload: { title: string; body: string }): void {
  after(async () => {
    try {
      await Promise.race([
        sendPushToHalaqah(halaqahId, { ...payload, url: "/students", tag: "invite-match" }),
        new Promise((resolve) => setTimeout(resolve, SEND_TIMEOUT_MS)),
      ]);
    } catch {
      // فشل الإشعار لا يغيّر نتيجة التسجيل أبداً — الرد أُرسل مسبقاً
    }
  });
}

/** طالب سجّل وربط حسابه بسجله المستورد */
export function notifyInviteLinked(halaqahId: number, recordName: string): void {
  schedule(halaqahId, {
    title: "طالب ربط حسابه بسجله",
    body: `${recordName} سجّل بالدعوة وربط حسابه بسجله المستورد.`,
  });
}

/** طالب سجّل وتعذّر ربطه بسجل واحد محدّد (التباس) — لا أسماء مرشّحين */
export function notifyInviteAmbiguous(halaqahId: number): void {
  schedule(halaqahId, {
    title: "طالب جديد يحتاج مراجعة",
    body: "سجّل طالب بالدعوة وتعذّر ربطه بسجل واحد محدّد، فأُنشئ له سجل جديد. راجع قائمة الطلاب.",
  });
}
