"use client";

import Link from "next/link";
import { EmptyState, Skeleton } from "@/components/ds";
import { Messenger } from "@/components/messaging/messenger";
import { useParentSession } from "@/components/parent-shell";

export default function ParentMessagesPage() {
  const { parent, checking } = useParentSession();

  if (checking) return <Skeleton className="h-40" />;
  if (!parent) {
    return (
      <div className="force-light">
        <EmptyState
          title="سجّل دخولك لعرض رسائلك."
          action={
            <Link href="/parent/login" className="ink-press inline-flex min-h-11 items-center rounded-xl bg-primary px-6 text-sm font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              تسجيل الدخول
            </Link>
          }
        />
      </div>
    );
  }
  return <Messenger role="parent" />;
}
