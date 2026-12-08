/*
  مطابقة المسارات المشتركة لسجلات التنقّل (teacher/student/parent/mosque-nav).
  بلا React ولا DOM حتى تُختبر مباشرة.
*/

/** يزيل الاستعلام والتجزئة والشرطة الأخيرة */
export function normalizePath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] ?? "";
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

/** المطابقة على حدود المقاطع: /students يطابق /students/abc ولا يطابق /students-x */
export function under(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** أطول بادئة مطابقة أولاً */
export function longestMatch<T extends { prefix: string }>(path: string, table: readonly T[]): T | null {
  let best: T | null = null;
  for (const entry of table) {
    if (!under(path, entry.prefix)) continue;
    if (!best || entry.prefix.length > best.prefix.length) best = entry;
  }
  return best;
}
