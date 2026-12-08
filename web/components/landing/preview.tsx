/*
  لوحة «مهام اليوم» العائمة في الهيرو — HTML/CSS حقيقي يحاكي لوحة الحلقة
  (لا صورة). الأسماء والأرقام وهمية للعرض فقط. ألوانها من رموز «أثر».
*/

const TASKS = [
  { label: "الحضور", badge: "١٥ من ١٥", done: true },
  { label: "من يسمّع الآن", badge: "تمّ", done: true },
  { label: "الورد", badge: "٣ بانتظار اعتمادك", done: false },
] as const;

export function ProductPreview({ className = "" }: { className?: string }) {
  return (
    <aside
      aria-label="لمحة من المنصة"
      className={`lp-shadow-panel overflow-hidden rounded-[28px] border border-border bg-surface ${className}`}
    >
      <div className="bg-gradient-to-br from-accent-soft to-surface to-70% px-[22px] pb-[18px] pt-[22px]">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">لوحة الحلقة</p>
            <p className="font-display mt-0.5 text-[19px] leading-snug text-foreground">حلقة عمر بن الخطاب</p>
          </div>
          <span className="rounded-full bg-foreground px-2.5 py-1 text-[11px] text-background">اليوم</span>
        </div>

        <div className="mt-4 flex items-center gap-4">
          <div
            className="grid h-[74px] w-[74px] shrink-0 place-items-center rounded-full"
            style={{ background: "conic-gradient(var(--color-accent-ink) 0 66%, var(--color-muted) 0)" }}
          >
            <span className="grid h-[58px] w-[58px] place-items-center rounded-full bg-surface font-bold text-accent-ink">٢/٣</span>
          </div>
          <div>
            <p className="font-bold text-foreground">مهام اليوم</p>
            <p className="text-xs text-muted-foreground">الأحد ١٨ جمادى الآخرة</p>
          </div>
        </div>

        <ul className="mt-2 list-none p-0">
          {TASKS.map((t) => (
            <li key={t.label} className="mt-2 flex items-center gap-3 rounded-[14px] border border-border bg-surface px-3.5 py-[11px] text-sm text-foreground">
              <span
                aria-hidden
                className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 ${
                  t.done ? "border-accent-ink bg-accent-ink text-on-primary" : "border-secondary"
                }`}
              >
                {t.done && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
              {t.label}
              <em className="ms-auto rounded-full bg-accent-soft px-2.5 py-[3px] text-xs not-italic text-accent-ink">{t.badge}</em>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
