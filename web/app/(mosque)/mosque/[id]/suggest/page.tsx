"use client";

import { useParams } from "next/navigation";
import { MosquePage } from "@/components/mosque/mosque-page";
import { SuggestionForm } from "@/components/suggestion-form";

/**
 * اقتراح/بلاغ من داخل جامع — لمدير الجامع (أو المشرف العام فاتحاً هذا
 * الجامع). نفس نموذج المعلّم تماماً؛ التحقق من الجلسة يجري أصلاً في
 * مسار الإرسال، وهنا نلفّه بهيكل صفحات الجامع (الرأس والقائمة) كبقية الصفحات.
 */
export default function MosqueSuggestPage() {
  const params = useParams<{ id: string }>();
  const mosqueId = Number(params.id);

  return (
    <MosquePage mosqueId={mosqueId} activeHref={`/mosque/${mosqueId}/suggest`} title="اقتراح / بلاغ">
      <SuggestionForm endpoint="/api/mosque-admin/suggestions" maxLength={1000} />
    </MosquePage>
  );
}
