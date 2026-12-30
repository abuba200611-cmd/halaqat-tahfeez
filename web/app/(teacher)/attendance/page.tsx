"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { EmptyState, INK_PRESS, Pill, SectionTitle, Skeleton, StatCard, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { FeatureGate } from "@/components/features/feature-gate";
import { QrCheckinPanel } from "@/components/qr-checkin-panel";
import {
  ARIF_BADGE_LABEL,
  ATTENDANCE_LABEL,
  ATTENDANCE_NOTE_MAX,
  ATTENDANCE_STATUSES,
  countAttendance,
  type AttendanceRow,
  type AttendanceStatus,
} from "@/lib/attendance";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { todayDateLabel } from "@/lib/today-tasks";

type DayState = { date: string; rows: AttendanceRow[] };

const TONE: Record<AttendanceStatus, { on: string; off: string }> = {
  present: { on: "border-success bg-success text-on-primary", off: "border-border bg-surface text-foreground hover:bg-success-soft" },
  late: { on: "border-secondary bg-secondary text-on-secondary", off: "border-border bg-surface text-foreground hover:bg-accent-soft" },
  excused: { on: "border-secondary bg-secondary text-on-secondary", off: "border-border bg-surface text-foreground hover:bg-accent-soft" },
  absent: { on: "border-destructive bg-destructive text-on-primary", off: "border-border bg-surface text-foreground hover:bg-destructive-soft" },
};

async function putAttendance(date: string, studentId: string, status: AttendanceStatus, note?: string): Promise<boolean> {
  try {
    const res = await fetch("/api/attendance", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, studentId, status, ...(note !== undefined ? { note } : {}) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default function AttendancePage() {
  const today = riyadhTodayISO();
  const [date, setDate] = useState(today);
  const [day, setDay] = useState<DayState | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [qrEnabled, setQrEnabled] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  // هل ميزة «حضور بالرمز» مفعّلة لجامع الحلقة؟ (تظهر الزر فقط حينها)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/attendance/qr?probe=1")
      .then((res) => (res.ok ? res.json() : { enabled: false }))
      .then((data: { enabled?: boolean }) => {
        if (!cancelled) setQrEnabled(data.enabled === true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const qrLive = qrEnabled && qrOpen && date === today;

  // القائمة الحيّة: أثناء فتح اللوحة نعيد جلب حضور اليوم كل ٥ ثوانٍ
  useEffect(() => {
    if (!qrLive) return;
    const id = setInterval(() => setReload((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, [qrLive]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/attendance?date=${encodeURIComponent(date)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((data: { rows: AttendanceRow[] }) => {
        if (cancelled) return;
        setDay({ date, rows: data.rows });
        setFailed(null);
      })
      .catch(() => {
        if (!cancelled) setFailed(date);
      });
    return () => {
      cancelled = true;
    };
  }, [date, reload]);

  const loading = day?.date !== date && failed !== date;
  const rows = day?.date === date ? day.rows : [];

  const patchRow = useCallback((studentId: string, patch: Partial<AttendanceRow>) => {
    setDay((prev) =>
      prev ? { ...prev, rows: prev.rows.map((r) => (r.studentId === studentId ? { ...r, ...patch } : r)) } : prev,
    );
  }, []);

  /** تحديث تفاؤلي فوري، وعند فشل الحفظ نعيد الجلب من الخادم لنُظهر الحقيقة */
  async function setStatus(row: AttendanceRow, status: AttendanceStatus) {
    if (row.status === status && !row.implicit) return;
    setError(null);
    patchRow(row.studentId, { status, implicit: false });
    if (!(await putAttendance(date, row.studentId, status))) {
      setError("تعذّر حفظ آخر تغيير — أعدنا تحميل القائمة.");
      setReload((n) => n + 1);
    }
  }

  async function saveNote(row: AttendanceRow, note: string) {
    if (!row.status) return;
    setError(null);
    if (!(await putAttendance(date, row.studentId, row.status, note))) {
      setError("تعذّر حفظ الملاحظة — أعدنا تحميل القائمة.");
      setReload((n) => n + 1);
    }
  }

  async function markAll() {
    setError(null);
    // تفاؤلي: من بلا قرار (حتى الضمني) يصير حاضراً؛ غير ذلك لا يُمسّ — مثل الخادم تماماً
    setDay((prev) =>
      prev
        ? { ...prev, rows: prev.rows.map((r) => (r.status === null ? { ...r, status: "present", implicit: false } : r)) }
        : prev,
    );
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, action: "markAllPresent" }),
      });
      if (!res.ok) throw new Error("save");
    } catch {
      setError("تعذّر تحديد الكل — أعدنا تحميل القائمة.");
    }
    setReload((n) => n + 1);
  }

  const counts = countAttendance(rows);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الحضور</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {date === today ? todayDateLabel(date) : `سجلّ يوم ${date}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            aria-label="تاريخ الحضور"
            className="tabular min-h-11 rounded-xl border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          {qrEnabled && date === today && (
            <FeatureGate feature="qr_attendance">
              <button
                type="button"
                onClick={() => setQrOpen((v) => !v)}
                aria-pressed={qrOpen}
                className={`${INK_PRESS} min-h-11 cursor-pointer rounded-xl border px-4 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  qrOpen
                    ? "border-accent bg-accent-soft text-accent-ink"
                    : "border-border bg-surface text-foreground hover:bg-muted"
                }`}
              >
                تسجيل الحضور برمز QR
              </button>
            </FeatureGate>
          )}
          <Button onClick={markAll} disabled={loading || rows.length === 0} className="min-h-11 rounded-xl px-4">
            تحديد الكل حاضر
          </Button>
        </div>
      </header>

      {qrLive && (
        <FeatureGate feature="qr_attendance">
          <QrCheckinPanel rows={rows} onClose={() => setQrOpen(false)} />
        </FeatureGate>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="جارٍ تحميل الحضور">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : failed === date && day?.date !== date ? (
        <EmptyState title="تعذّر تحميل الحضور." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="لا طلاب فعّالون في الحلقة. أضف طلابك لتسجيل حضورهم."
          action={
            <Link href="/students">
              <Button className="min-h-11 rounded-xl px-4">أضف أول طالب</Button>
            </Link>
          }
        />
      ) : (
        <>
          <section aria-labelledby="attendance-summary-title">
            <SectionTitle id="attendance-summary-title">ملخّص اليوم</SectionTitle>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {ATTENDANCE_STATUSES.map((s) => (
                <StatCard key={s} label={ATTENDANCE_LABEL[s]} value={counts[s]} />
              ))}
              <StatCard label="لم يُحدَّد" value={counts.unmarked} />
            </div>
          </section>

          <section aria-labelledby="attendance-list-title">
            <SectionTitle id="attendance-list-title">الطلاب</SectionTitle>
            <SurfaceCard padding="xs">
              <ul>
                {rows.map((row) => (
                  <AttendanceItem key={`${date}:${row.studentId}`} row={row} onStatus={setStatus} onNote={saveNote} />
                ))}
              </ul>
            </SurfaceCard>
          </section>
        </>
      )}
    </div>
  );
}

function AttendanceItem({
  row,
  onStatus,
  onNote,
}: {
  row: AttendanceRow;
  onStatus: (row: AttendanceRow, status: AttendanceStatus) => void;
  onNote: (row: AttendanceRow, note: string) => void;
}) {
  // الملاحظة محلية أثناء الكتابة وتُحفظ عند مغادرة الحقل؛ تعاد تهيئتها حين تتغيّر ملاحظة الخادم (key)
  const [note, setNote] = useState(row.note);
  const [savedNote, setSavedNote] = useState(row.note);

  return (
    <li className="space-y-3 border-border px-3 py-3.5 not-first:border-t">
      <div className="flex min-h-11 items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-base font-bold text-accent-ink"
        >
          {row.name.trim().charAt(0)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold leading-tight">{row.name}</span>
          {row.implicit && <span className="mt-0.5 block text-[13px] text-muted-foreground">حاضر — أرسل ورده</span>}
        </span>
        {row.viaQr && <Pill tone="ok">سجّل بالرمز</Pill>}
        {row.viaArif && <Pill>{ARIF_BADGE_LABEL}</Pill>}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {ATTENDANCE_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={row.status === s}
            onClick={() => onStatus(row, s)}
            className={`${INK_PRESS} min-h-11 cursor-pointer rounded-xl border px-1 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              row.status === s ? TONE[s].on : TONE[s].off
            }`}
          >
            {ATTENDANCE_LABEL[s]}
          </button>
        ))}
      </div>
      <input
        value={note}
        maxLength={ATTENDANCE_NOTE_MAX}
        disabled={!row.status}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => {
          if (note.trim() === savedNote.trim()) return;
          setSavedNote(note);
          onNote(row, note);
        }}
        placeholder={row.status ? "ملاحظة (اختياري)" : "حدّد الحالة أولاً لإضافة ملاحظة"}
        aria-label={`ملاحظة ${row.name}`}
        className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
    </li>
  );
}
