/** كتلة هيكل تحميل نابضة بزوايا البطاقة — خفية عن قارئ الشاشة */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-[20px] bg-muted ${className}`} aria-hidden="true" />;
}
