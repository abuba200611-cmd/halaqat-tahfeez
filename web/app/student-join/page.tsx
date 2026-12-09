"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AuthCard,
  AuthShell,
  authError,
  authField,
  authFieldIcon,
  authH1,
  authLabel,
  authLink,
  authLinkBlock,
  authMuted,
  authPrimary,
  authPrimaryLink,
  authSuccess,
} from "@/components/auth-shell";
import { UserIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { BrandLockup } from "@/components/brand";
import { PrivacyConsentField } from "@/components/privacy-consent-field";
import { PRIVACY_CONSENT_REQUIRED_MESSAGE } from "@/lib/privacy-consent-shared";

/*
  صفحة منعزلة عمداً — STEP 6A. لا تظهر داخل student-gate العام ولا في أي
  تنقّل عام؛ تُفتح فقط عبر رابط مباشر يشاركه المعلّم مع طالب جديد فعلاً
  (مثلاً بجانب رابط دعوة الحلقة الحالي). هذا يتفادى ظهور "دخول بجوجل"
  لطالب موجود أكاديمياً بلا حساب جوجل بعد — وهو بالضبط الخطر المكتشف
  في مرحلة التحليل (STEP 6).
*/
export default function StudentJoinPage() {
  return (
    <Suspense>
      <StudentJoinFlow />
    </Suspense>
  );
}

function StudentJoinFlow() {
  const params = useSearchParams();
  const linked = params.get("linked") === "1";
  const step = params.get("step");
  const urlError = params.get("error");
  const invite = extractInviteCode(params.get("invite") ?? "");

  if (linked) return <AlreadyLinked />;
  if (step === "invite") return <CompleteInviteForm initialInvite={invite} />;
  return <StartGoogle initialError={urlError} invite={invite} />;
}

function PageShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <AuthShell>
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className={`${authH1} mb-1`}>{title}</h1>
      {subtitle && <p className={`mb-6 text-center ${authMuted}`}>{subtitle}</p>}
      <AuthCard>{children}</AuthCard>
    </AuthShell>
  );
}

function StartGoogle({ initialError, invite }: { initialError: string | null; invite: string }) {
  const startHref = invite
    ? `/api/student-auth/google/start?invite=${encodeURIComponent(invite)}`
    : "/api/student-auth/google/start";

  return (
    <PageShell
      title="انضمام طالب جديد"
      subtitle={
        invite
          ? "سجّل بحساب جوجل، ثم اكتب اسمك فقط لإنشاء حسابك."
          : "سجّل بحساب جوجل، ثم أدخل رمز دعوة حلقتك لإنشاء حسابك."
      }
    >
      {invite && (
        <p role="status" className={`${authSuccess} mb-3 text-center`}>
          رمز دعوة حلقتك جاهز ✓
        </p>
      )}
      {initialError && (
        <p role="alert" className={`${authError} mb-3 text-center`}>
          {initialError}
        </p>
      )}
      <a href={startHref} className={authPrimaryLink}>
        الدخول بحساب جوجل
      </a>
      <p className="mt-3 text-center text-sm text-muted-foreground">
        لديك حساب مسبقاً؟{" "}
        <Link href="/student" className={authLink}>
          سجّل دخولك من هنا
        </Link>
      </p>
    </PageShell>
  );
}

function AlreadyLinked() {
  return (
    <PageShell title="الحساب مرتبط مسبقاً">
      <p className={`text-center ${authMuted}`}>
        حساب جوجل هذا مرتبط بطالب مسجّل عندنا بالفعل. استخدم تسجيل الدخول العادي (اسم المستخدم وكلمة المرور
        اللذين أعطاك إياهما معلّمك).
      </p>
      <Link href="/student" className={`${authLinkBlock} mt-2 w-full justify-center`}>
        الذهاب لتسجيل الدخول
      </Link>
    </PageShell>
  );
}

/** يقبل رمز الدعوة وحده أو رابط الدعوة كاملاً (يستخرج قيمة ?invite= منه) */
function extractInviteCode(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/[?&]invite=([^&\s#]+)/);
  if (!match) return trimmed;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function CompleteInviteForm({ initialInvite }: { initialInvite: string }) {
  const router = useRouter();
  const [studentName, setStudentName] = useState("");
  const [inviteCode, setInviteCode] = useState(initialInvite);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const field = `${authField} pr-11`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!privacyConsent) {
      setError(PRIVACY_CONSENT_REQUIRED_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student-auth/google/complete-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentName, inviteCode: extractInviteCode(inviteCode), privacyConsent }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر إنشاء الحساب");
        return;
      }
      router.push("/student");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      title="أكمل بيانات الانضمام"
      subtitle={
        initialInvite
          ? "تم التحقق من حساب جوجل بنجاح، ورمز حلقتك جاهز. اكتب اسمك لإتمام إنشاء حسابك."
          : "تم التحقق من حساب جوجل بنجاح. أدخل اسمك ورمز دعوة حلقتك لإتمام إنشاء حسابك."
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className={authLabel}>اسمك</span>
          <div className="relative">
            <input value={studentName} onChange={(e) => setStudentName(e.target.value)} required className={field} />
            <UserIcon size={18} className={authFieldIcon} />
          </div>
        </label>
        <label className="block">
          <span className={authLabel}>رمز دعوة الحلقة</span>
          <input
            value={inviteCode}
            onChange={(e) => setInviteCode(extractInviteCode(e.target.value))}
            placeholder="الصق رابط الدعوة أو الرمز"
            autoComplete="off"
            required
            className={authField}
          />
        </label>
        <PrivacyConsentField checked={privacyConsent} onChange={setPrivacyConsent} />
        {error && (
          <div role="alert" className="space-y-1 rounded-xl bg-destructive-soft p-3">
            <p className="text-sm leading-relaxed text-destructive">{error}</p>
            <a
              href={
                extractInviteCode(inviteCode)
                  ? `/api/student-auth/google/start?invite=${encodeURIComponent(extractInviteCode(inviteCode))}`
                  : "/api/student-auth/google/start"
              }
              className={authLinkBlock}
            >
              سجّل بحساب جوجل من جديد ←
            </a>
          </div>
        )}
        <Button type="submit" disabled={busy} className={authPrimary}>
          {busy ? "لحظة…" : "إنشاء حسابي"}
        </Button>
      </form>
    </PageShell>
  );
}
