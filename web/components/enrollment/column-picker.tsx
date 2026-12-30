"use client";

import { useState } from "react";
import { Button, Card } from "@/components/mosque/ui";
import type { ColumnMap, ImportColumn, ImportLayout } from "@/lib/student-import";

const FIELDS: { key: ImportColumn; label: string; required?: boolean; adminOnly?: boolean }[] = [
  { key: "name", label: "اسم الطالب", required: true },
  { key: "phone", label: "جوال الطالب" },
  { key: "parentPhone", label: "جوال ولي الأمر" },
  { key: "birthYear", label: "سنة الميلاد" },
  { key: "halaqah", label: "الحلقة", adminOnly: true },
  { key: "notes", label: "ملاحظات" },
];

const selectClass =
  "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** كل تطبيق يسمّي أعمدته بطريقته: المستخدم يقول لنا أي عمود فيه الاسم وأيها الجوال */
export function ColumnPicker({
  layout,
  showHalaqah,
  busy,
  onConfirm,
}: {
  layout: ImportLayout;
  showHalaqah: boolean;
  busy: boolean;
  onConfirm: (map: ColumnMap) => void;
}) {
  const [columns, setColumns] = useState(layout.columns);
  const [hasHeader, setHasHeader] = useState(layout.headerRow >= 0);

  function choose(key: ImportColumn, value: string) {
    setColumns((prev) => {
      const next = { ...prev };
      delete next[key];
      if (value === "") return next;
      const index = Number(value);
      // العمود لا يُستعمل مرتين: اختياره هنا يفكّه من الخانة الأخرى
      for (const other of Object.keys(next) as ImportColumn[]) if (next[other] === index) delete next[other];
      next[key] = index;
      return next;
    });
  }

  return (
    <Card className="space-y-3 p-4">
      <div>
        <h2 className="text-[15px] font-semibold">أي عمود في ملفك فيه هذه البيانات؟</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">يكفي اسم الطالب، والباقي اختياري.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.filter((field) => showHalaqah || !field.adminOnly).map((field) => (
          <label key={field.key} className="block">
            <span className="mb-1 block text-[13px] text-muted-foreground">
              {field.label}
              {field.required ? " (مطلوب)" : ""}
            </span>
            <select value={columns[field.key] ?? ""} onChange={(e) => choose(field.key, e.target.value)} className={selectClass}>
              <option value="">{field.required ? "اختر العمود…" : "غير موجود في الملف"}</option>
              {layout.fields.map((column) => {
                const example = column.samples.join("، ");
                const title = hasHeader && column.header ? column.header : `العمود ${column.index + 1}`;
                return (
                  <option key={column.index} value={column.index}>
                    {example ? `${title} (مثل: ${example})` : title}
                  </option>
                );
              })}
            </select>
          </label>
        ))}
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="h-4 w-4 accent-primary" />
        الجدول يبدأ بصف عناوين (مثل: الاسم، الجوال)
      </label>
      <Button
        onClick={() => onConfirm({ headerRow: hasHeader ? layout.headerCandidate : -1, columns })}
        disabled={busy || columns.name === undefined}
      >
        {busy ? "جارٍ الفحص…" : "عرض الأسماء قبل الإضافة"}
      </Button>
    </Card>
  );
}
