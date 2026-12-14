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
  authNote,
  authPrimary,
  authPrimaryLink,
  authSuccess,
} from "@/components/auth-shell";
import { UserIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { BrandLockup } from "@/components/brand";
import { PrivacyConsentField } from "@/components/privacy-consent-field";
import { PRIVACY_CONSENT_REQUIRED_MESSAGE } from "@/lib/privacy-consent-shared";
import { parseMatchInput, parseUsername } from "@/lib/invite-match-input";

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
          ? "سجّل بحساب جوجل، ثم أكمل بياناتك لإنشاء حسابك."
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

const USERNAME_HINT = "اسم المستخدم: ٣ إلى ٤٠ خانة من الأحرف الإنجليزية الصغيرة والأرقام و . _ -";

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
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneOwner, setPhoneOwner] = useState<"student" | "parent" | "">("");
  const [secondPhone, setSecondPhone] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const field = `${authField} pr-11`;

  /** تحقق فوري من صيغة اسم المستخدم (التفرّد يتحقق منه الخادم عند الإرسال: 409) */
  function checkUsername(value: string) {
    setUsernameError(value === "" || parseUsername(value).ok ? null : USERNAME_HINT);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!privacyConsent) {
      setError(PRIVACY_CONSENT_REQUIRED_MESSAGE);
      return;
    }
    // تحقق شكلي قبل الإرسال بالقواعد نفسها التي يطبّقها الخادم
    const checkedUsername = parseUsername(username);
    if (!checkedUsername.ok) {
      setUsernameError(USERNAME_HINT);
      return;
    }
    const checked = parseMatchInput(
      { studentName, phone, phoneOwner, secondPhone, birthYear, username: checkedUsername.username },
      new Date().getFullYear(),
    );
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student-auth/google/complete-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName,
          inviteCode: extractInviteCode(inviteCode),
          privacyConsent,
          username: checkedUsername.username,
          phone,
          phoneOwner,
          secondPhone,
          birthYear,
        }),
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
          ? "تم التحقق من حساب جوجل بنجاح، ورمز حلقتك جاهز. أكمل بياناتك لإتمام إنشاء حسابك."
          : "تم التحقق من حساب جوجل بنجاح. أدخل بياناتك ورمز دعوة حلقتك لإتمام إنشاء حسابك."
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
        <label className="block">
          <span className={authLabel}>اسم المستخدم</span>
          <input
            value={username}
            onChange={(e) => {
              const value = e.target.value.toLowerCase();
              setUsername(value);
              checkUsername(value);
            }}
            dir="ltr"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="omar.k"
            aria-invalid={usernameError !== null}
            required
            className={authField}
          />
          <span className={`mt-1 block ${usernameError ? "text-sm text-destructive" : "text-xs text-muted-foreground"}`}>
            {usernameError ?? "أحرف إنجليزية صغيرة وأرقام و . _ - (٣ إلى ٤٠)"}
          </span>
        </label>
        <label className="block">
          <span className={authLabel}>رقم الجوال (جوالك أو جوال ولي أمرك)</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            inputMode="tel"
            dir="ltr"
            autoComplete="tel"
            placeholder="05xxxxxxxx"
            required
            className={authField}
          />
        </label>
        <fieldset className="space-y-1">
          <legend className={authLabel}>هذا رقمك أو رقم ولي أمرك؟</legend>
          <div role="radiogroup" aria-label="صاحب الرقم" className="grid grid-cols-2 overflow-hidden rounded-xl border border-border">
            {(
              [
                ["student", "رقمي أنا"],
                ["parent", "رقم ولي أمري"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className={`flex min-h-12 cursor-pointer items-center justify-center px-3 text-center text-sm font-medium transition-colors focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ring ${
                  phoneOwner === value ? "bg-primary text-on-primary" : "bg-surface text-foreground hover:bg-muted"
                }`}
              >
                <input
                  type="radio"
                  name="phoneOwner"
                  value={value}
                  checked={phoneOwner === value}
                  onChange={() => setPhoneOwner(value)}
                  required
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className={authLabel}>رقم ثانٍ (اختياري)</span>
          <input
            value={secondPhone}
            onChange={(e) => setSecondPhone(e.target.value)}
            type="tel"
            inputMode="tel"
            dir="ltr"
            autoComplete="off"
            className={authField}
          />
        </label>
        <label className="block">
          <span className={authLabel}>سنة الميلاد (اختياري)</span>
          <input
            value={birthYear}
            onChange={(e) => setBirthYear(e.target.value)}
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            placeholder="2012"
            maxLength={4}
            className={authField}
          />
          <span className="mt-1 block text-xs text-muted-foreground">سنة ميلادك تساعدنا في إيجاد سجلك</span>
        </label>
        <p className={authNote}>
          لنربط حسابك بسجلك إن كان معلّمك سجّلك. يُحفظ رقمك في ملفك لدى معلّمك.
        </p>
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
