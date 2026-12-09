const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;

/** حلقة تقدّم صغيرة (done/total): label للقارئ، caption نص صغير تحتها، ready=false يعرض «–» */
export function ProgressRing({
  done,
  total,
  ready,
  label,
  caption,
}: {
  done: number;
  total: number;
  ready: boolean;
  label: string;
  caption: string;
}) {
  const offset = RING_C * (1 - (ready && total > 0 ? done / total : 0));
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <div className="relative h-16 w-16" role="img" aria-label={label}>
        <svg viewBox="0 0 64 64" width="64" height="64" className="-rotate-90" aria-hidden="true">
          <circle cx="32" cy="32" r={RING_R} fill="none" strokeWidth="6" className="stroke-muted" />
          <circle
            cx="32"
            cy="32"
            r={RING_R}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            className="stroke-accent-ink"
            strokeDasharray={RING_C}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </svg>
        <span className="tabular absolute inset-0 grid place-items-center text-[15px] font-bold" aria-hidden="true">
          {ready ? `${done}/${total}` : "–"}
        </span>
      </div>
      <span className="text-[11px] text-muted-foreground" aria-hidden="true">
        {caption}
      </span>
    </div>
  );
}
