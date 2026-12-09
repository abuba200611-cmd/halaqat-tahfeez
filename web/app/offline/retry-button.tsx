"use client";

export function RetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="cursor-pointer inline-flex h-12 items-center justify-center rounded-xl bg-primary px-8 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      إعادة المحاولة
    </button>
  );
}
