import { currentTeacher } from "@/lib/auth";
import { readTeacherAvatar } from "@/lib/teacher-avatar-db";

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return Response.json({ teacher: null });
  // قراءة منفصلة آمنة: غياب العمود (قبل الترحيل) يعطي null ولا يعطّل شيئاً
  return Response.json({ teacher: { ...teacher, avatarUrl: await readTeacherAvatar(teacher.id) } });
}
