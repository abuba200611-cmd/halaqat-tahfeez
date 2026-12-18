import type { Metadata } from "next";
import { HalaqahFeaturesPanel } from "@/components/features/halaqah-features-panel";

export const metadata: Metadata = { title: "مميزات حلقتي — المعلم" };

/** مميزات حلقتي (009): المشرف يفعّل ما تحتاجه حلقته ويطفئ ما لا يحتاجه. البيانات تبقى عند الإيقاف. */
export default function TeacherFeaturesPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">مميزات حلقتي</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          فعّل ما تحتاجه حلقتك وأطفئ ما لا تحتاجه. الإيقاف يخفي القسم عن المعلّمين وتبقى بياناتك كما هي.
        </p>
      </header>
      <HalaqahFeaturesPanel />
    </div>
  );
}
