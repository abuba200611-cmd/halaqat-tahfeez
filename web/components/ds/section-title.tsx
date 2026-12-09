import type { ReactNode } from "react";

/** عنوان قسم (h2) بمعرّف لربطه بـaria-labelledby — نفس عناوين أقسام «اليوم» */
export function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mb-2.5 text-[15px] font-semibold text-muted-foreground">
      {children}
    </h2>
  );
}
