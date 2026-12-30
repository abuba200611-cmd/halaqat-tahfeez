"use client";

import { useId, useRef, useState } from "react";
import { Badge, Button, Card } from "@/components/mosque/ui";
import { ColumnPicker } from "./column-picker";
import { PASTED_COLUMNS, parsePastedStudents, pastedStudentsCsv, type ColumnMap, type ImportLayout } from "@/lib/student-import";

/*
  لوحة استيراد الطلاب (مشتركة بين مدير الجامع والمعلّم): ملف من أي تطبيق أو قائمة ملصوقة
  ← اختيار الأعمدة إن لم تُعرف ← معاينة بأخطاء كل صف ← تأكيد. الملف نفسه يُرسل للخادم في الخطوتين؛ الخادم يعيد قراءته والتحقق منه عند
  التأكيد، فلا قيمة لأي تلاعب بنتيجة المعاينة هنا.
*/

type Row = {
  line: number;
  name: string;
  phone: string;
  parentPhone: string;
  birthYear: number | null;
  halaqahName: string;
  status: "ok" | "error" | "duplicate";
  errors: string[];
  warnings: string[];
};
type Summary = { total: number; valid: number; errors: number; duplicates: number };
type Result = { rows: Row[]; summary: Summary; layout?: ImportLayout; created?: number; skipped?: number; autoAssigned?: number; waitlisted?: number };

type Source = "file" | "paste";
const SOURCES: { key: Source; label: string }[] = [
  { key: "file", label: "من ملف" },
  { key: "paste", label: "لصق قائمة أسماء" },
];

const STATUS_TEXT: Record<Row["status"], string> = { ok: "جاهز", error: "خطأ", duplicate: "مكرر" };

export function ImportPanel({ endpoint, templateUrl, showHalaqah }: { endpoint: string; templateUrl: string; showHalaqah: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();
  const [source, setSource] = useState<Source>("file");
  const [pasted, setPasted] = useState("");
  const [file, setFile] = useState<File | null>(null);
  /** null = النظام يتعرّف على الأعمدة بنفسه */
  const [columns, setColumns] = useState<ColumnMap | null>(null);
  const [layout, setLayout] = useState<ImportLayout | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [preview, setPreview] = useState<Result | null>(null);
  const [done, setDone] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(mode: "preview" | "commit", upload: File | null = file, map: ColumnMap | null = columns) {
    if (!upload) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", upload);
      form.set("mode", mode);
      if (map) form.set("columns", JSON.stringify(map));
      const res = await fetch(endpoint, { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as Result & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر تنفيذ الطلب");
        if (data.layout) {
          setLayout(data.layout);
          setChoosing(true);
        }
        return;
      }
      if (mode === "preview") {
        setPreview(data);
        setLayout(data.layout ?? null);
        setChoosing(false);
      } else {
        reset();
        setDone(data);
        setPasted("");
        if (inputRef.current) inputRef.current.value = "";
      }
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  function reset(next: File | null = null) {
    setFile(next);
    setColumns(null);
    setLayout(null);
    setChoosing(false);
    setPreview(null);
    setDone(null);
    setError(null);
  }

  function sendPasted() {
    const students = parsePastedStudents(pasted);
    if (students.length === 0) {
      setError("ما لقينا أسماء. اكتب كل اسم في سطر.");
      return;
    }
    const upload = new File([pastedStudentsCsv(students)], "names.csv", { type: "text/csv" });
    reset(upload);
    setColumns(PASTED_COLUMNS);
    void send("preview", upload, PASTED_COLUMNS);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="مصدر الأسماء">
        {SOURCES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={source === key}
            disabled={busy}
            onClick={() => {
              setSource(key);
              reset();
            }}
            className={`min-h-11 cursor-pointer rounded-full border px-5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              source === key ? "border-accent bg-accent-soft text-accent-ink" : "border-border bg-surface text-muted-foreground hover:bg-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {source === "paste" && (
        <Card className="space-y-3 p-4">
          <label className="block">
            <span className="text-sm text-muted-foreground">
              انسخ الأسماء من واتساب أو من أي تطبيق والصقها هنا: كل طالب في سطر، ولو معه جوال نضيفه.
            </span>
            <textarea
              value={pasted}
              disabled={busy}
              onChange={(e) => {
                setPasted(e.target.value);
                reset();
              }}
              rows={8}
              dir="auto"
              placeholder={"١- أحمد محمد\n٢- خالد علي 0501234567"}
              className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </label>
          <Button onClick={sendPasted} disabled={busy || pasted.trim() === ""}>
            {busy && !preview ? "جارٍ الفحص…" : "عرض الأسماء قبل الإضافة"}
          </Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </Card>
      )}

      {source === "file" && (
      <Card className="space-y-3 p-4">
        <p className="text-sm text-foreground">
          تستخدم تطبيق حلقات ثانياً؟ نزّل منه قائمة الطلاب في ملف Excel وارفعها هنا كما هي. إن لم نعرف أعمدتها سألناك عنها.
        </p>
        <p className="text-[13px] text-muted-foreground">
          نقبل <span dir="ltr">.xlsx</span> أو <span dir="ltr">.csv</span> (حتى ١٠٠٠ صف و٢ ميغابايت). نأخذ منه: الاسم، والجوال، وجوال
          ولي الأمر، وسنة الميلاد{showHalaqah ? "، والحلقة" : ""}، والملاحظات. الحفظ السابق لا يُنقل.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <a href={templateUrl} className="inline-flex min-h-11 items-center text-sm text-accent-ink hover:underline">
            تنزيل نموذج فارغ
          </a>
          <input
            ref={inputRef}
            id={fileInputId}
            type="file"
            accept=".xlsx,.csv"
            onChange={(e) => reset(e.target.files?.[0] ?? null)}
            className="peer sr-only"
            aria-label="ملف الاستيراد"
          />
          <label
            htmlFor={fileInputId}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
          >
            اختر ملفاً
          </label>
          <span className="min-w-0 max-w-full truncate text-sm text-muted-foreground" dir="auto">
            {file ? file.name : "لم يُختر ملف"}
          </span>
          {!choosing && (
            <Button onClick={() => send("preview")} disabled={!file || busy}>
              {busy && !preview ? "جارٍ الفحص…" : "عرض الأسماء قبل الإضافة"}
            </Button>
          )}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </Card>
      )}

      {choosing && layout && (
        <ColumnPicker
          key={`${layout.headerRow}:${JSON.stringify(layout.columns)}`}
          layout={layout}
          showHalaqah={showHalaqah}
          busy={busy}
          onConfirm={(map) => {
            setColumns(map);
            void send("preview", file, map);
          }}
        />
      )}

      {done && (
        <Card className="space-y-1 bg-success-soft p-4 text-sm">
          <p className="font-semibold text-success">تمت الإضافة</p>
          <p>
            أُضيف <span className="tabular font-bold">{done.created}</span> · تُخطّي{" "}
            <span className="tabular font-bold">{done.skipped}</span> (مكرر أو به أخطاء)
          </p>
          {done.autoAssigned || done.waitlisted ? (
            <p className="text-muted-foreground">
              التوزيع الآلي: وُزّع {done.autoAssigned ?? 0} · بالانتظار {done.waitlisted ?? 0}
            </p>
          ) : null}
        </Card>
      )}

      {preview && !choosing && (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="good">جاهز {preview.summary.valid}</Badge>
            <Badge tone="warn">أخطاء {preview.summary.errors}</Badge>
            <Badge>مكرر {preview.summary.duplicates}</Badge>
            <span className="text-muted-foreground">من {preview.summary.total} صف</span>
            {source === "file" && layout && (
              <Button variant="ghost" onClick={() => setChoosing(true)} disabled={busy}>
                البيانات في غير مكانها؟ اختر الأعمدة
              </Button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="px-2 py-1.5 text-start">الصف</th>
                  <th className="px-2 py-1.5 text-start">الاسم</th>
                  <th className="px-2 py-1.5 text-start">الجوال</th>
                  {showHalaqah && <th className="px-2 py-1.5 text-start">الحلقة</th>}
                  <th className="px-2 py-1.5 text-start">الحالة</th>
                  <th className="px-2 py-1.5 text-start">ملاحظات الفحص</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.line} className="border-b border-border/60 align-top">
                    <td className="tabular px-2 py-1.5">{row.line}</td>
                    <td className="min-w-28 px-2 py-1.5">{row.name || "—"}</td>
                    <td className="tabular px-2 py-1.5" dir="ltr">
                      {row.phone || "—"}
                    </td>
                    {showHalaqah && <td className="px-2 py-1.5">{row.halaqahName || "—"}</td>}
                    <td className="px-2 py-1.5">
                      <Badge tone={row.status === "ok" ? "good" : row.status === "error" ? "warn" : "neutral"}>
                        {STATUS_TEXT[row.status]}
                      </Badge>
                    </td>
                    <td className="min-w-40 px-2 py-1.5 text-xs">
                      {row.errors.map((message) => (
                        <p key={message} className="text-destructive">
                          {message}
                        </p>
                      ))}
                      {row.warnings.map((message) => (
                        <p key={message} className="text-muted-foreground">
                          {message}
                        </p>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => send("commit")} disabled={busy || preview.summary.valid === 0}>
              {busy ? "جارٍ الحفظ…" : `إضافة الأسماء الجاهزة (${preview.summary.valid})`}
            </Button>
            <span className="text-xs text-muted-foreground">المكرر وما فيه خطأ لا يُضاف.</span>
          </div>
        </Card>
      )}
    </div>
  );
}
