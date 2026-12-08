/** انتقال الصفحة: المحتوى فقط (داخل الغلاف) يظهر ويرتفع قليلاً عند كل تنقّل؛ الغلاف والقوائم لا تتحرّك */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
