import type { Metadata } from "next";
import { PersonalWardsFollow } from "@/components/team/personal-wards-follow";
import { TeamList } from "@/components/team/team-list";

export const metadata: Metadata = { title: "فريق الحلقة — المعلم" };

/** فريق الحلقة (009): المشرف يرى المعلّمين ويمنحهم الصلاحيات ويرقّي ويخفّض. لغير المشرف رسالة واضحة. */
export default function TeacherTeamPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">فريق الحلقة</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          المشرفون والمعلّمون والعرفاء وما يقدر كل واحد أن يفعله. كل تغيير يُسجَّل في السجل أسفل الصفحة.
        </p>
      </header>
      <TeamList />
      <PersonalWardsFollow />
    </div>
  );
}
