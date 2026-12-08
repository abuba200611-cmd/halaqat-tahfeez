"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EmptyState, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { useParentSession } from "@/components/parent-shell";
import { METHOD_LABELS, STATUS_LABELS, formatMoney, type FeeStatus, type PaymentMethod } from "@/lib/fees";

/*
  رسوم الأبناء — قراءة فقط: المستحقات والدفعات لأبناء الولي المرتبطين (بجوامع
  فعّلت الميزة)، مع رابط إيصال للطباعة لكل دفعة. لا تسجيل ولا تعديل هنا.
*/

type Payment = { id: number; amountCents: number; paidAt: string; method: PaymentMethod; receiptNo: string };
type ChildFees = {
  halaqahId: number;
  studentId: string;
  studentName: string;
  halaqahName: string;
  mosqueName: string;
  fees: {
    id: number;
    planName: string;
    periodLabel: string;
    amountDueCents: number;
    amountPaidCents: number;
    status: FeeStatus;
    dueDate: string | null;
    payments: Payment[];
  }[];
};

const STATUS_STYLE: Record<FeeStatus, string> = {
  due: "bg-destructive-soft text-destructive",
  partial: "bg-accent-soft text-accent-ink",
  paid: "bg-success-soft text-success",
  waived: "bg-muted text-muted-foreground",
};

export default function ParentFeesPage() {
  const { parent } = useParentSession();
  const parentId = parent?.id ?? null;
  const [children, setChildren] = useState<ChildFees[] | null>(null);

  useEffect(() => {
    if (parentId === null) return;
    let cancelled = false;
    fetch("/api/parent/fees")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { children?: ChildFees[] } | null) => {
        if (!cancelled) setChildren(data?.children ?? []);
      })
      .catch(() => {
        if (!cancelled) setChildren([]);
      });
    return () => {
      cancelled = true;
    };
  }, [parentId]);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الرسوم والاشتراكات</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">سجل المستحقات والدفعات كما سجّلته إدارة الجامع — للاطلاع فقط.</p>
      </header>

      {children === null ? (
        <div className="space-y-3" role="status" aria-label="جارٍ التحميل">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : children.length === 0 ? (
        <EmptyState title="لا رسوم لعرضها" text="لم تفعّل إدارة الجامع الرسوم لأبنائك بعد." />
      ) : (
        children.map((child) => {
          const headingId = `fees-${child.halaqahId}-${child.studentId}`;
          return (
            <section key={`${child.halaqahId}:${child.studentId}`} aria-labelledby={headingId}>
              <SectionTitle id={headingId}>
                {child.studentName} — حلقة {child.halaqahName}
              </SectionTitle>
              {child.fees.length === 0 ? (
                <EmptyState title="لا مستحقات مسجّلة." />
              ) : (
                <div className="grid items-start gap-3 lg:grid-cols-2">
                  {child.fees.map((fee) => (
                    <SurfaceCard key={fee.id} padding="md" className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-base font-semibold leading-tight text-foreground">{fee.planName}</p>
                          <p className="tabular mt-0.5 text-[13px] text-muted-foreground">
                            {fee.periodLabel}
                            {fee.dueDate ? ` · الاستحقاق ${fee.dueDate}` : ""}
                          </p>
                        </div>
                        <span
                          className={`tabular shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[fee.status]}`}
                        >
                          {STATUS_LABELS[fee.status]}
                        </span>
                      </div>
                      <p className="tabular text-sm text-foreground">
                        المستحق {formatMoney(fee.amountDueCents)} · المدفوع {formatMoney(fee.amountPaidCents)}
                      </p>
                      {fee.payments.length > 0 && (
                        <ul className="divide-y divide-border border-t border-border">
                          {fee.payments.map((payment) => (
                            <li key={payment.id} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2 text-sm">
                              <span className="tabular text-muted-foreground">
                                {formatMoney(payment.amountCents)} · {METHOD_LABELS[payment.method]} · {payment.paidAt.slice(0, 10)}
                              </span>
                              <Link
                                href={`/parent/fees/receipt?halaqah=${child.halaqahId}&student=${encodeURIComponent(child.studentId)}&payment=${payment.id}`}
                                className="ink-press inline-flex min-h-11 items-center rounded-full border border-border px-4 text-[13px] font-semibold text-accent-ink transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              >
                                إيصال
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </SurfaceCard>
                  ))}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
