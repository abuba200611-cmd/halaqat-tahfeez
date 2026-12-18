"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "@/components/latin-hint";
import { suggestPassword, suggestUsername } from "@/lib/credential-suggest";
import { AccountDialogShell, accountFieldClass } from "./account-dialog-shell";
import { HandoffCard, type HandoffData } from "./handoff-card";

/*
  009 (US10، SC-025) — المشرف ينشئ طالباً جديداً بحساب دخول في خطوة واحدة: POST /api/students/with-login.
  هو يضع اسم الدخول وكلمة المرور (والمقترح اختياري)، وتُسلَّم بعد النجاح من الذاكرة مرة واحدة في بطاقة التسليم.
*/

const DEFAULT_GROUP = "الحلقة الأولى";

export function StudentWithLoginDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [group, setGroup] = useState(DEFAULT_GROUP);
  const [username, setUsername] = useState("");
  const userHint = useLatinUsername();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState<HandoffData | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/students/with-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), group: group.trim(), username: username.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر إنشاء الحساب");
        return;
      }
      setHandoff({
        heading: "حساب الطالب",
        personName: name.trim(),
        username: username.trim().toLowerCase(),
        password,
        loginPath: "/student",
      });
      // الكلمة تبقى في بطاقة التسليم فقط؛ نمسحها من النموذج فوراً
      setPassword("");
      onCreated();
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  function done() {
    setHandoff(null);
    onClose();
  }

  if (handoff) {
    return (
      <AccountDialogShell title="تم إنشاء حساب الطالب" onClose={done} locked>
        <HandoffCard data={handoff} onDone={done} />
      </AccountDialogShell>
    );
  }

  return (
    <AccountDialogShell title="طالب جديد بحساب دخول" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1">
          <span className="text-[13px] text-muted-foreground">اسم الطالب</span>
          <input
            data-autofocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
            autoComplete="off"
            className={accountFieldClass}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[13px] text-muted-foreground">المجموعة</span>
          <input value={group} onChange={(e) => setGroup(e.target.value)} maxLength={60} className={accountFieldClass} />
        </label>
        <div className="space-y-1">
          <label htmlFor="swl-username" className="text-[13px] text-muted-foreground">
            اسم الدخول (إنجليزي)
          </label>
          <div className="flex gap-2">
            <input
              id="swl-username"
              value={username}
              onChange={(e) => setUsername(userHint.clean(e.target.value))}
              required
              minLength={3}
              autoComplete="off"
              {...latinInputProps}
              className={`${accountFieldClass} text-left`}
            />
            <Button type="button" variant="ghost" onClick={() => setUsername(suggestUsername("student"))} className="min-h-11 shrink-0 px-3">
              اقتراح
            </Button>
          </div>
          <UsernameHint show={userHint.stripped} tone="default" />
        </div>
        <div className="space-y-1">
          <label htmlFor="swl-password" className="text-[13px] text-muted-foreground">
            كلمة المرور (٦ أحرف فأكثر)
          </label>
          <div className="flex gap-2">
            <input
              id="swl-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="off"
              {...latinInputProps}
              className={`${accountFieldClass} text-left`}
            />
            <Button type="button" variant="ghost" onClick={() => setPassword(suggestPassword())} className="min-h-11 shrink-0 px-3">
              اقتراح
            </Button>
          </div>
          <PasswordHint value={password} tone="default" />
        </div>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          تختار أنت اسم الدخول وكلمة المرور، وتظهران لك مرة واحدة بعد الحفظ لتسلّمهما للطالب. لا يُجبَر الطالب على تغييرها.
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy} className="min-h-11 px-5">
          {busy ? "لحظة…" : "إنشاء الحساب"}
        </Button>
      </form>
    </AccountDialogShell>
  );
}
