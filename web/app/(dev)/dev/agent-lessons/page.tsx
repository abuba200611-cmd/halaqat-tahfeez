"use client";

import { useState } from "react";
import { EmptyState, SectionTitle, SurfaceCard } from "@/components/ds";
import { Badge, Button } from "@/components/ui";
import { DevAlert, DevHeader, DevLoading } from "@/components/dev/parts";
import { callApi, useApi } from "@/components/mosque/use-api";

/*
  دروس الإيجنت في لوحة المطوّر: ما يقترحه مساعدو الجوامع من دروس عامة
  (مجهّلة بالمنظّف قبل الحفظ). الموافقة تُشارك الدرس بسياق كل الجوامع،
  والرفض يبقيه محجوباً. الحسم ذرّي من pending فقط.
*/

type Lesson = {
  id: number;
  content: string;
  fromMosqueName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};

const STATUS: Record<Lesson["status"], { label: string; tone: "warn" | "good" | "neutral" }> = {
  pending: { label: "بانتظار المراجعة", tone: "warn" },
  approved: { label: "معتمد — يُشارك مع كل الجوامع", tone: "good" },
  rejected: { label: "مرفوض", tone: "neutral" },
};

export default function DevAgentLessonsPage() {
  const { data, loading, reload } = useApi<{ lessons: Lesson[] }>("/api/dev/agent-lessons");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(lessonId: number, action: "approve" | "reject") {
    setBusyId(lessonId);
    setError(null);
    try {
      const result = await callApi(`/api/dev/agent-lessons/${lessonId}`, "POST", { action });
      if (!result.ok) setError(result.error);
      else reload();
    } finally {
      setBusyId(null);
    }
  }

  const lessons = data?.lessons ?? null;
  const pending = lessons?.filter((lesson) => lesson.status === "pending") ?? [];
  const decided = lessons?.filter((lesson) => lesson.status !== "pending") ?? [];

  return (
    <div className="space-y-5">
      <DevHeader
        title="دروس الإيجنت"
        sub="دروس عامة يقترحها مساعدو الجوامع (مجهّلة قبل الحفظ). المعتمد منها يُحقن بسياق كل الجوامع — حدّ ٥٠ درساً."
      />

      {error && <DevAlert>{error}</DevAlert>}
      {loading && !lessons && <DevLoading />}

      <section aria-labelledby="lessons-pending">
        <SectionTitle id="lessons-pending">بانتظار المراجعة</SectionTitle>
        {lessons !== null && pending.length === 0 && <EmptyState title="لا دروس بانتظار المراجعة." />}
        <div className="space-y-3">
          {pending.map((lesson) => (
            <SurfaceCard key={lesson.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm leading-6">{lesson.content}</p>
                <Badge tone={STATUS.pending.tone}>{STATUS.pending.label}</Badge>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">من جامع: {lesson.fromMosqueName}</p>
                <div className="flex gap-2">
                  <Button onClick={() => decide(lesson.id, "approve")} disabled={busyId === lesson.id} className="min-h-11 px-4">
                    اعتماد
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => decide(lesson.id, "reject")}
                    disabled={busyId === lesson.id}
                    className="min-h-11 px-4"
                  >
                    رفض
                  </Button>
                </div>
              </div>
            </SurfaceCard>
          ))}
        </div>
      </section>

      {decided.length > 0 && (
        <section aria-labelledby="lessons-decided">
          <SectionTitle id="lessons-decided">{`محسومة (${decided.length})`}</SectionTitle>
          <SurfaceCard>
            <ul className="divide-y divide-border">
              {decided.map((lesson) => (
                <li key={lesson.id} className="flex items-start justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm leading-6">{lesson.content}</p>
                    <p className="mt-1 text-xs text-muted-foreground">من جامع: {lesson.fromMosqueName}</p>
                  </div>
                  <Badge tone={STATUS[lesson.status].tone}>{STATUS[lesson.status].label}</Badge>
                </li>
              ))}
            </ul>
          </SurfaceCard>
        </section>
      )}
    </div>
  );
}
