import { clientIp } from "@/lib/client-ip";
import { errorResponse } from "@/lib/error-response";
import { isLevel, parseBirthYear, type Level } from "@/lib/enrollment";
import { resolveHalaqahFeature } from "@/lib/halaqah-access-db";
import {
  REGISTRATION_FEATURE,
  createRegistrationRequest,
  findRegistrationHalaqah,
  isRegistrationCode,
} from "@/lib/halaqah-registration-db";
import { HalaqahFullError, halaqahFullResponse } from "@/lib/halaqah-capacity";
import { getHalaqahCapacity } from "@/lib/halaqah-capacity-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";

/*
  التسجيل العام لحلقة مستقلة (009 US5، FR-045/046/107/109): بلا جلسة، ولا يُنشأ طالب أبداً (طلب «بانتظار» فقط).
  لا يكشف غير اسم الحلقة؛ رمز مجهول/ميزة مغلقة/حلقة بجامع ⇒ الرد نفسه 404 «التسجيل مغلق».
  حماية الإساءة: حدّ لكل IP (20 إرسالاً/ساعة، 120 قراءة/ساعة)، حدّ لكل حلقة (60/ساعة)، سقف 300 طلب بانتظار،
  حجم جسم أقصى، حقل فخّ مخفي، ومنع تكرار نفس الاسم+الجوال 24 ساعة. لا بيانات شخصية في أي سجل.
*/

const CLOSED = () => Response.json({ error: "التسجيل مغلق" }, { status: 404 });
const MAX_BODY_CHARS = 4096;
const PHONE_RE = /^[0-9٠-٩+\-\s()]{0,30}$/;

/** اسم الحلقة العام لرمز مفتوح، أو null */
async function openHalaqah(code: unknown): Promise<{ id: number; name: string } | null> {
  if (!isRegistrationCode(code)) return null;
  const halaqah = await findRegistrationHalaqah(code);
  if (!halaqah) return null;
  return (await resolveHalaqahFeature(halaqah.id, REGISTRATION_FEATURE)) ? halaqah : null;
}

export async function GET(request: Request) {
  try {
    if (!(await checkRateLimit(`halaqah-register-view:${clientIp(request)}`, 120, 3600))) return rateLimited();
    const halaqah = await openHalaqah(new URL(request.url).searchParams.get("code"));
    if (!halaqah) return CLOSED();
    const seats = await getHalaqahCapacity(halaqah.id);
    const full = seats !== null && seats.capacity !== null && seats.count >= seats.capacity;
    return Response.json({ halaqahName: halaqah.name, ...(full ? { full } : {}) });
  } catch (error) {
    return errorResponse("halaqah-registration:get", error);
  }
}

export async function POST(request: Request) {
  try {
    if (!(await checkRateLimit(`halaqah-register:${clientIp(request)}`, 20, 3600))) return rateLimited();

    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return Response.json({ error: "طلب غير صحيح" }, { status: 400 });
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("shape");
      body = parsed as Record<string, unknown>;
    } catch {
      return Response.json({ error: "طلب غير صحيح" }, { status: 400 });
    }

    // حقل فخّ: البشر لا يرونه؛ الروبوتات تملؤه ⇒ نجاح صوري بلا تخزين
    if (typeof body.website === "string" && body.website.trim() !== "") return Response.json({ ok: true });

    const halaqah = await openHalaqah(body.code);
    if (!halaqah) return CLOSED();

    if (body.privacyConsent !== true) {
      return Response.json({ error: "يلزم الموافقة على سياسة الخصوصية" }, { status: 400 });
    }
    const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
    if (name.length < 2 || name.length > 100) return Response.json({ error: "الاسم مطلوب" }, { status: 400 });
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (!PHONE_RE.test(phone)) return Response.json({ error: "رقم الجوال غير صحيح" }, { status: 400 });
    const birthYear = parseBirthYear(body.birthYear, new Date().getFullYear());
    if (birthYear === "invalid") return Response.json({ error: "سنة الميلاد غير صحيحة" }, { status: 400 });
    const level: Level | null = isLevel(body.level) ? body.level : null;

    // حدّ كلّي للحلقة يقيّد الإغراق الموزَّع على عناوين كثيرة
    if (!(await checkRateLimit(`halaqah-register-h:${halaqah.id}`, 60, 3600))) return rateLimited();

    const result = await createRegistrationRequest(halaqah.id, { name, phone, birthYear, level });
    if (!result.ok) {
      return Response.json({ error: "الحلقة تستقبل طلبات كثيرة حالياً، حاول لاحقاً" }, { status: 429 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof HalaqahFullError) return halaqahFullResponse();
    return errorResponse("halaqah-registration:post", error);
  }
}
