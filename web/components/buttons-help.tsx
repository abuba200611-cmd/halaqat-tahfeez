import { ChevronDownIcon } from "./icons";

export type ButtonHelp = { label: string; help: string };

/** قائمة مطوية «ماذا يفعل كل زر؟» — للصفحات التي أزرارها تؤثر على حساب الطالب أو ورده */
export function ButtonsHelp({ items }: { items: readonly ButtonHelp[] }) {
  return (
    <details className="no-print group rounded-xl border border-border bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        ماذا يفعل كل زر؟
        <ChevronDownIcon size={16} className="shrink-0 group-open:rotate-180" />
      </summary>
      <dl className="space-y-3 border-t border-border px-4 py-3">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-sm font-semibold text-foreground">{item.label}</dt>
            <dd className="mt-0.5 text-[13px] leading-6 text-muted-foreground">{item.help}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
