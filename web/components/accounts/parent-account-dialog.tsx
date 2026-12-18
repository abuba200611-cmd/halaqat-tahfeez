"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { latinInputProps, UsernameHint, useLatinUsername } from "@/components/latin-hint";
import { ParentInviteLink } from "@/components/parent-invite-link";
import { suggestPassword, suggestUsername } from "@/lib/credential-suggest";
import { AccountDialogShell, accountFieldClass } from "./account-dialog-shell";
import { HandoffCard, type HandoffData } from "./handoff-card";

/*
  009 (US9، SC-023) — حساب ولي الأمر عند المشرف: إنشاء حساب جديد (اسم دخول وكلمة يضعهما بنفسه، والبريد اختياري)،
  أو ربط ولي موجود عبر رابط دعوة (موافقة الولي)، أو إعادة تعيين كلمة ولي مرتبط. تُسلَّم البيانات من الذاكرة مرة واحدة في بطاقة التسليم.
  لا نعرض أي بيان عن حساب موجود (FR-090): بريد مكرّر ⇒ نقترح «ربط حساب موجود» فقط.
*/

export type ParentEntry = { parentId: number; name: string; login: string; loginKind: "username" | "email" };
type Mode = "create" | "link" | "reset";

const PASSWORD_MIN = 8;

export function ParentAccountDialog({
  student,
  parents,
  onClose,
  onChanged,
}: {
  student: { id: string; name: string };
  /** أولياء الطالب المرتبطون الآن (لإعادة التعيين) */
  parents: ParentEntry[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<Mode>("create");
  const [handoff, setHandoff] = useState<HandoffData | null>(null);

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const userHint = useLatinUsername();
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [resetParentId, setResetParentId] = useState<number>(parents[0]?.parentId ?? 0);
  const [newUsername, setNewUsername] = useState("");
  const newUserHint = useLatinUsername();
  const [error, setError] = useState<string | null>(null);
  const [emailExists, setEmailExists] = useState(false);
  const [busy, setBusy] = useState(false);

  const modes: { id: Mode; label: string }[] = [
    { id: "create", label: "إنشاء حساب" },
    { id: "link", label: "ربط حساب موجود" },
    ...(parents.length > 0 ? [{ id: "reset" as const, label: "إعادة تعيين" }] : []),
  ];

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setEmailExists(false);
  }

  async function post(url: string, body: unknown): Promise<{ ok: boolean; data: { error?: string; code?: string } }> {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    return { ok: res.ok, data };
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setEmailExists(false);
    try {
      await action();
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  const create = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { ok, data } = await post("/api/students/parent-account", {
        studentId: student.id,
        name: name.trim(),
        username: username.trim(),
        password,
        ...(email.trim() ? { email: email.trim() } : {}),
      });
      if (!ok) {
        if (data.code === "EMAIL_EXISTS") setEmailExists(true);
        setError(data.error ?? "تعذّر إنشاء الحساب");
        return;
      }
      setHandoff({
        heading: "حساب ولي الأمر",
        personName: name.trim(),
        username: username.trim().toLowerCase(),
        password,
        loginPath: "/parent",
      });
      setPassword("");
      onChanged();
    });
  };

  const reset = (event: React.FormEvent) => {
    event.preventDefault();
    const parent = parents.find((p) => p.parentId === resetParentId);
    if (!parent) return;
    void run(async () => {
      const typed = newUsername.trim().toLowerCase();
      const { ok, data } = await post("/api/students/parent-account/reset", {
        parentId: parent.parentId,
        password,
        ...(typed ? { username: typed } : {}),
      });
      if (!ok) {
        setError(data.error ?? "تعذّر إعادة التعيين");
        return;
      }
      const knownUsername = typed || (parent.loginKind === "username" ? parent.login : "");
      setHandoff({
        heading: "حساب ولي الأمر",
        personName: parent.name,
        username: knownUsername || undefined,
        loginNote: knownUsername ? undefined : `يدخل بالبريد ${parent.login}`,
        password,
        loginPath: "/parent",
      });
      setPassword("");
      onChanged();
    });
  };

  function done() {
    setHandoff(null);
    onClose();
  }

  if (handoff) {
    return (
      <AccountDialogShell title="تم حفظ حساب ولي الأمر" onClose={done} locked>
        <HandoffCard data={handoff} onDone={done} />
      </AccountDialogShell>
    );
  }

  const passwordField = (id: string, label: string) => (
    <div className="space-y-1">
      <label htmlFor={id} className="text-[13px] text-muted-foreground">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={PASSWORD_MIN}
          autoComplete="off"
          {...latinInputProps}
          className={`${accountFieldClass} text-left`}
        />
        <Button type="button" variant="ghost" onClick={() => setPassword(suggestPassword())} className="min-h-11 shrink-0 px-3">
          اقتراح
        </Button>
      </div>
    </div>
  );

  const errorLine = error && (
    <div role="alert" className="space-y-2">
      <p className="text-sm text-destructive">{error}</p>
      {emailExists && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => switchMode("link")}
          className="min-h-11 px-4"
        >
          ربط الحساب الموجود بدل الإنشاء
        </Button>
      )}
    </div>
  );

  return (
    <AccountDialogShell title={<>حساب ولي أمر: <span className="font-naskh">{student.name}</span></>} onClose={onClose}>
      <div role="tablist" aria-label="نوع العملية" className="flex flex-wrap gap-2">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => switchMode(m.id)}
            className={`min-h-11 cursor-pointer rounded-xl border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              mode === m.id ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-foreground hover:bg-muted"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === "create" && (
        <form onSubmit={create} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-[13px] text-muted-foreground">اسم ولي الأمر</span>
            <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="off" className={accountFieldClass} />
          </label>
          <div className="space-y-1">
            <label htmlFor="pad-username" className="text-[13px] text-muted-foreground">
              اسم الدخول (إنجليزي)
            </label>
            <div className="flex gap-2">
              <input
                id="pad-username"
                value={username}
                onChange={(e) => setUsername(userHint.clean(e.target.value))}
                required
                minLength={3}
                autoComplete="off"
                {...latinInputProps}
                className={`${accountFieldClass} text-left`}
              />
              <Button type="button" variant="ghost" onClick={() => setUsername(suggestUsername("parent"))} className="min-h-11 shrink-0 px-3">
                اقتراح
              </Button>
            </div>
            <UsernameHint show={userHint.stripped} tone="default" />
          </div>
          {passwordField("pad-password", "كلمة المرور (٨ أحرف فأكثر)")}
          <label className="block space-y-1">
            <span className="text-[13px] text-muted-foreground">البريد الإلكتروني (اختياري)</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" {...latinInputProps} className={`${accountFieldClass} text-left`} />
          </label>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            تختار أنت اسم الدخول وكلمة المرور، وتظهران لك مرة واحدة بعد الحفظ لتسلّمهما لولي الأمر. يوافق على الخصوصية عند أول دخول.
          </p>
          {errorLine}
          <Button type="submit" disabled={busy} className="min-h-11 px-5">
            {busy ? "لحظة…" : "إنشاء الحساب"}
          </Button>
        </form>
      )}

      {mode === "link" && (
        <div className="space-y-3">
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            أرسل هذا الرابط لولي الأمر. يدخل بحسابه ويوافق، وبعدها يظهر هنا.
          </p>
          <ParentInviteLink
            endpoint="/api/students/parent-link"
            studentId={student.id}
            shareText={`دعوة لمتابعة ابنك ${student.name} في حلقة التحفيظ:\n١) افتح الرابط أدناه\n٢) سجّل دخولك كولي أمر\n٣) أدخل رمز الربط (مضمن في الرابط) ليُربط حسابك بابنك تلقائياً`}
          />
          {errorLine}
        </div>
      )}

      {mode === "reset" && (
        <form onSubmit={reset} className="space-y-3">
          {parents.length > 1 && (
            <label className="block space-y-1">
              <span className="text-[13px] text-muted-foreground">ولي الأمر</span>
              <select value={resetParentId} onChange={(e) => setResetParentId(Number(e.target.value))} className={accountFieldClass}>
                {parents.map((p) => (
                  <option key={p.parentId} value={p.parentId}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {parents.length === 1 && (
            <p className="text-sm">
              ولي الأمر: <span className="font-naskh font-semibold">{parents[0].name}</span>
            </p>
          )}
          {passwordField("pad-reset-password", "كلمة المرور الجديدة (٨ أحرف فأكثر)")}
          <div className="space-y-1">
            <label htmlFor="pad-new-username" className="text-[13px] text-muted-foreground">
              اسم دخول جديد (اختياري)
            </label>
            <input
              id="pad-new-username"
              value={newUsername}
              onChange={(e) => setNewUsername(newUserHint.clean(e.target.value))}
              autoComplete="off"
              {...latinInputProps}
              className={`${accountFieldClass} text-left`}
            />
            <UsernameHint show={newUserHint.stripped} tone="default" />
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            تُنهى جلسات ولي الأمر الحالية فيدخل بالكلمة الجديدة، وتظهر لك مرة واحدة لتسلّمها.
          </p>
          {errorLine}
          <Button type="submit" disabled={busy} className="min-h-11 px-5">
            {busy ? "لحظة…" : "إعادة تعيين الكلمة"}
          </Button>
        </form>
      )}
    </AccountDialogShell>
  );
}
