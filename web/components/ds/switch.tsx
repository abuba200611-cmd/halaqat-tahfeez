import type { ButtonHTMLAttributes } from "react";

export type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role" | "type" | "aria-checked"> & {
  checked: boolean;
  /** يُستدعى بالقيمة الجديدة عند الضغط (لا يُستدعى وهو معطّل) */
  onCheckedChange: (next: boolean) => void;
};

/**
 * مفتاح تبديل: زر role="switch" بمسار يمتلئ بحبر التمييز عند التشغيل ومقبض ينزلق بنبضة
 * زنبركية خفيفة، يعكس اتجاهه في RTL، ومنطقة ضغط ≥44px. أعطِه aria-label أو aria-labelledby.
 */
export function Switch({ checked, onCheckedChange, disabled, className = "", ...props }: SwitchProps) {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={`ink-switch inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span className="ink-switch-track" aria-hidden="true">
        <span className="ink-switch-thumb" />
      </span>
    </button>
  );
}
