"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HelpIcon, LogoutIcon, SettingsIcon } from "./icons";
import { RoleSwitcherList } from "./role-switcher";
import { TeacherAvatar } from "./teacher-avatar";
import { useTeacherNav } from "./teacher-nav-context";
import { roleLabelAr } from "@/lib/halaqah-scope";

/*
  دائرة الحساب في الشريط العلوي للمعلّم: تُضغط فتفتح قائمة منسدلة صغيرة
  (الاسم والدور والحلقة + الإعدادات + كيف أستخدم المنصة؟ + تبديل الدور + تسجيل خروج).
  هي منفذ الجوال الوحيد للخروج وتبديل الدور: القائمة الجانبية من lg فقط. تُغلق بالنقر خارجها
  وبـ Escape وعند الانتقال لصفحة أخرى. الدائرة تعرض صورة المعلّم أو الصورة الرمادية الافتراضية.
*/

type Props = {
  teacherName?: string | null;
  halaqahName?: string | null;
  role?: "supervisor" | "assistant" | null;
  avatarUrl?: string | null;
  onLogout: () => void;
};

const ITEM =
  "flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring";

/** عناصر القائمة المفتوحة — مفصولة عن حالة الفتح لتُختبر وحدها */
export function AccountMenuItems({ onClose, onLogout }: { onClose: () => void; onLogout: () => void }) {
  return (
    <>
      <div className="pt-1.5">
        <Link href="/settings" role="menuitem" className={ITEM} onClick={onClose}>
          <SettingsIcon size={17} />
          الإعدادات
        </Link>
        <Link href="/help" role="menuitem" className={ITEM} onClick={onClose}>
          <HelpIcon size={17} />
          كيف أستخدم المنصة؟
        </Link>
        <RoleSwitcherList />
      </div>
      <div className="mt-1.5 border-t border-border pt-1.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onLogout();
          }}
          className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm text-destructive transition-colors duration-200 hover:bg-destructive-soft focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        >
          <LogoutIcon size={17} />
          تسجيل خروج
        </button>
      </div>
    </>
  );
}

export function AccountMenu({ teacherName, halaqahName, role, avatarUrl, onLogout }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const pathname = usePathname();
  const name = (teacherName || halaqahName || "").trim();
  // 009 (FR-081): الحلقة المستقلة «مشرف/معلّم»؛ حلقة الجامع الأصلية تبقى كما هي («معلّم/معلّم مساعد»)
  const scoped = useTeacherNav().access?.permissionScoped === true;
  const roleLabel = role ? roleLabelAr(role, scoped) : "معلّم";

  // الانتقال لصفحة أخرى يغلق القائمة
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label="قائمة الحساب"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-shadow duration-200 hover:ring-2 hover:ring-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <TeacherAvatar src={avatarUrl} size={32} />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="قائمة الحساب"
          className="absolute left-0 top-full z-50 mt-2 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
        >
          <div className="flex items-center gap-2.5 border-b border-border px-3 pb-2.5 pt-2">
            <TeacherAvatar src={avatarUrl} size={36} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-foreground">{name || "حسابي"}</div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                {roleLabel}
                {halaqahName ? ` — ${halaqahName}` : ""}
              </div>
            </div>
          </div>
          <AccountMenuItems onClose={() => setOpen(false)} onLogout={onLogout} />
        </div>
      )}
    </div>
  );
}
