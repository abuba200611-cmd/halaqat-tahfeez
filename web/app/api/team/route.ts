import { getHalaqahFeatureStates } from "@/lib/halaqah-access-db";
import { errorResponse } from "@/lib/error-response";
import { countPendingRegistrationRequests } from "@/lib/halaqah-registration-db";
import { listArifCandidates, listArifs } from "@/lib/team/arif-db";
import { effectivePermissions } from "@/lib/team/effective-permissions";
import { listGrants } from "@/lib/team/grants-db";
import { MAX_ARIFS, MAX_SUPERVISORS } from "@/lib/team/limits";
import { permissionsFor } from "@/lib/team/permissions";
import { listTeam } from "@/lib/team/team-db";
import { teamGuard } from "./_guard";

/**
 * فريق الحلقة للمشرف: المشرفون، والمعلّمون بصلاحياتهم الفعّالة (مع «تجاوز فردي؟»). بلا اسم مستخدم/بريد/جوال.
 * العرفاء والمرشّحون (B9، أسماء طلاب الحلقة فقط). عدّاد طلبات التسجيل العام بانتظار القرار (T133) ويظهر والميزة مفعّلة فقط.
 */
export async function GET() {
  const guard = await teamGuard("team.permissions", false);
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const [members, features, arifs, arifCandidates, pendingAll] = await Promise.all([
      listTeam(teacher.halaqahId),
      getHalaqahFeatureStates(teacher.halaqahId),
      listArifs(teacher.halaqahId),
      listArifCandidates(teacher.halaqahId),
      countPendingRegistrationRequests(teacher.halaqahId),
    ]);
    // العدّاد يظهر فقط والتسجيل العام مفعّل (صفحة الطلبات محكومة بالميزة)
    const pendingRegistrations = features.registration === true ? pendingAll : 0;
    const defs = permissionsFor("teacher");

    const teachers = await Promise.all(
      members
        .filter((m) => m.role === "assistant")
        .map(async (m) => {
          const rows = await listGrants(teacher.halaqahId, "teacher", String(m.id));
          const overridden = new Set(rows.map((r) => r.key));
          const effective = effectivePermissions({ subject: "teacher", role: "assistant", rows, features });
          return {
            id: m.id,
            name: m.name,
            active: m.active,
            permissions: defs.map((d) => ({
              key: d.key,
              labelAr: d.labelAr,
              descAr: d.descAr,
              granted: effective[d.key] === true,
              overridden: overridden.has(d.key),
            })),
          };
        }),
    );

    return Response.json({
      limits: { maxSupervisors: MAX_SUPERVISORS, maxArifs: MAX_ARIFS },
      supervisors: members.filter((m) => m.role === "supervisor").map((m) => ({ id: m.id, name: m.name, isMe: m.id === teacher.id })),
      teachers,
      arifs,
      arifCandidates,
      pendingRegistrations,
    });
  } catch (error) {
    return errorResponse("team:get", error);
  }
}
