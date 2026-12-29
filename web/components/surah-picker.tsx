"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { AccountDialogShell, accountFieldClass } from "@/components/accounts/account-dialog-shell";
import { ChevronDownIcon } from "@/components/icons";
import { searchSurahs, surahName } from "@/lib/quran-surahs";

/** زر يفتح قائمة السور: ضغطة على السورة تكفي، والبحث بالاسم لمن يريده */
export function SurahPicker({
  label,
  value,
  startAt,
  onChange,
}: {
  label: string;
  value: number | null;
  /** سورة تبدأ القائمة عندها حين لا قيمة بعد */
  startAt?: number | null;
  onChange: (surah: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const results = open ? searchSurahs(query) : [];
  const anchor = value ?? startAt ?? null;

  function close() {
    setOpen(false);
    setQuery("");
  }

  function pick(surah: number) {
    onChange(surah);
    close();
  }

  return (
    <div>
      <span aria-hidden="true" className="text-[13px] text-muted-foreground">
        {label}
      </span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label}: ${value ? surahName(value) : "لم تُختر بعد"}`}
        onClick={() => setOpen(true)}
        className="mt-1 flex min-h-14 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 text-start text-lg font-semibold text-foreground transition-colors duration-200 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className={`truncate ${value ? "" : "text-base font-normal text-muted-foreground"}`}>
          {value ? surahName(value) : "اختر"}
        </span>
        <ChevronDownIcon size={18} />
      </button>

      {/* خارج النموذج: Enter في البحث يختار السورة ولا يرسل الورد */}
      {open &&
        createPortal(
          <AccountDialogShell title={label} onClose={close}>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && query.trim() && results.length > 0) {
                  e.preventDefault();
                  pick(results[0].number);
                }
              }}
              placeholder="ابحث باسم السورة"
              aria-label="ابحث باسم السورة"
              autoComplete="off"
              className={accountFieldClass}
            />
            {results.length === 0 && (
              <p role="status" className="py-6 text-center text-sm text-muted-foreground">
                لا توجد سورة بهذا الاسم.
              </p>
            )}
            <ul data-autofocus tabIndex={-1} aria-label="السور" className="h-[55vh] overflow-y-auto overscroll-contain outline-none">
              {results.map((s) => (
                <li
                  key={s.number}
                  ref={s.number === anchor && !query ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
                >
                  <button
                    type="button"
                    aria-current={s.number === value ? "true" : undefined}
                    onClick={() => pick(s.number)}
                    className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-start text-lg transition-colors duration-200 hover:bg-accent-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${
                      s.number === value ? "bg-accent-soft font-semibold text-accent-ink" : "text-foreground"
                    }`}
                  >
                    <span className="tabular w-8 shrink-0 text-sm text-muted-foreground">{s.number}</span>
                    {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </AccountDialogShell>,
          document.body,
        )}
    </div>
  );
}
