import type { ReactNode } from "react";
import { SurfaceCard, type SurfaceCardProps } from "./surface-card";

/** حالة فارغة: أيقونة اختيارية، عنوان، نص داعم اختياري، وإجراء اختياري (زر/رابط) */
export function EmptyState({
  icon,
  title,
  text,
  action,
  radius,
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
  radius?: SurfaceCardProps["radius"];
}) {
  return (
    <SurfaceCard radius={radius} className="px-6 py-12 text-center">
      {icon && <div className="mb-3 flex justify-center text-muted-foreground">{icon}</div>}
      <p className={text ? "text-sm font-semibold text-foreground" : "text-sm text-muted-foreground"}>{title}</p>
      {text && <p className="mt-1 text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </SurfaceCard>
  );
}
