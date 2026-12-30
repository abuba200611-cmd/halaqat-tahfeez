import "server-only";

import { readSheet } from "read-excel-file/node";
import { looksLikeBinary, looksLikeZip } from "./file-signature";
import {
  MAX_IMPORT_BYTES,
  decodeCsvBytes,
  describeTable,
  parseCsv,
  tableToRows,
  type ColumnMap,
  type ImportLayout,
  type RawRow,
  type RawTable,
} from "./student-import";

/*
  قراءة ملف الاستيراد على الخادم فقط (لا يُوثَق بتحليل العميل): .xlsx عبر
  read-excel-file (MIT)، و.csv بمحلّلنا. يُفحص الحجم والامتداد وبصمة الملف قبل
  التحليل، وأي خطأ تحليل يتحوّل لرسالة عربية عامة بلا تسريب تفاصيل المكتبة.
*/

/** layout مع الفشل = الملف سليم لكن أعمدته تحتاج اختيار المستخدم */
export type ParsedImport =
  | { ok: true; rows: RawRow[]; layout: ImportLayout }
  | { ok: false; error: string; status: number; layout?: ImportLayout };

const fail = (error: string, status = 400): ParsedImport => ({ ok: false, error, status });

export async function parseImportFile(
  file: { name: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> },
  map?: ColumnMap,
): Promise<ParsedImport> {
  const lower = file.name.toLowerCase();
  const isXlsx = lower.endsWith(".xlsx");
  const isCsv = lower.endsWith(".csv");
  if (lower.endsWith(".xls")) return fail("هذا ملف Excel قديم (.xls). افتحه في Excel واحفظه بصيغة .xlsx ثم ارفعه");
  if (!isXlsx && !isCsv) return fail("نوع الملف غير مدعوم — ارفع .xlsx أو .csv");
  if (file.size > MAX_IMPORT_BYTES) return fail("حجم الملف يتجاوز ٢ ميغابايت", 413);
  if (file.size === 0) return fail("الملف فارغ");

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_IMPORT_BYTES) return fail("حجم الملف يتجاوز ٢ ميغابايت", 413);

  let table: RawTable;
  try {
    if (isXlsx) {
      if (!looksLikeZip(bytes)) return fail("الملف ليس بصيغة .xlsx سليمة");
      table = (await readSheet(Buffer.from(bytes))) as RawTable;
    } else {
      // ملف ثنائي (xlsx/pdf/exe…) بامتداد .csv يُرفض قبل التحليل
      if (looksLikeBinary(bytes)) return fail("الملف ليس بصيغة .csv نصية سليمة");
      table = parseCsv(decodeCsvBytes(bytes));
    }
  } catch {
    return fail("تعذّرت قراءة الملف — تأكد أنه سليم وغير محمي بكلمة مرور");
  }

  const layout = describeTable(table, map);
  const result = tableToRows(table, map);
  if (result.ok) return { ok: true, rows: result.rows, layout };
  return { ok: false, error: result.error, status: 422, layout: layout.fields.length > 0 ? layout : undefined };
}
