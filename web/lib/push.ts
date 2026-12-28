import "server-only";

import webpush from "web-push";
import {
  deletePushSubscription,
  deleteStudentPushSubscription,
  listHalaqahTeachers,
  listPushSubscriptions,
  listStudentPushSubscriptions,
  listStudentPushSubscriptionsForReminder,
  markStudentPushSubscriptionSuccess,
  setVapidKeys,
  vapidKeys,
} from "./db";
import {
  deleteParentPushSubscription,
  listParentPushTargets,
  listParentPushTargetsForStudent,
  markParentPushSubscriptionSuccess,
} from "./parent-db";

/*
  إشعارات الويب (Web Push) عبر مكتبة web-push — جافاسكربت خالص بلا تبعيات native.
  مفاتيح VAPID تُولَّد مرة واحدة وتُحفظ في الإعدادات، فتثبت الاشتراكات عبر التشغيل.
  البروتوكول (تعمية الحمولة وتوقيع VAPID) معقّد بما يكفي ليكون تفويضه للمكتبة أسلم
  من كتابته يدوياً بـ node:crypto.
*/

const CONTACT = "mailto:halaqat@example.com";
let configured = false;

/** يضمن وجود مفاتيح VAPID وضبط المكتبة، ويرجع المفتاح العام (أو null عند التعذّر) */
async function ensureConfigured(): Promise<string | null> {
  try {
    let keys = await vapidKeys();
    if (!keys) {
      const generated = webpush.generateVAPIDKeys();
      await setVapidKeys(generated.publicKey, generated.privateKey);
      keys = generated;
    }
    if (!configured) {
      webpush.setVapidDetails(CONTACT, keys.publicKey, keys.privateKey);
      configured = true;
    }
    return keys.publicKey;
  } catch {
    return null;
  }
}

export async function getVapidPublicKey(): Promise<string | null> {
  return ensureConfigured();
}

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag?: string;
};

/**
 * يرسل إشعاراً لكل أجهزة المعلّم. الاشتراكات المنتهية (404/410) تُحذف تلقائياً.
 * لا يرمي أبداً — فشل الإشعار يجب ألا يُفشل حفظ الورد.
 */
export async function sendPushToTeacher(teacherId: number, payload: PushPayload): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  const subs = await listPushSubscriptions(teacherId);
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
        );
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          try {
            await deletePushSubscription(teacherId, sub.endpoint);
          } catch {
            /* التنظيف لا يُسقط الإرسال */
          }
        }
      }
    }),
  );
}

/**
 * يرسل إشعاراً لكل أجهزة ولي أمر بعينه (المراسلة الداخلية B2) — رسالة
 * خاصة إليه، لا مرتبطة بطالب بعينه. لا يرمي أبداً — نفس مبدأ بقية الإرسالات.
 */
export async function sendPushToParent(parentId: number, payload: PushPayload): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  let subs;
  try {
    subs = await listParentPushTargets(parentId);
  } catch {
    return;
  }

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
        );
        await markParentPushSubscriptionSuccess(sub.endpoint);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deleteParentPushSubscription(parentId, sub.endpoint).catch(() => {});
        }
      }
    }),
  );
}

/**
 * يرسل إشعاراً لكل معلّمي الحلقة معاً (المشرف وكل المساعدين) — حلقة
 * واحدة قد تجمع أكثر من حساب معلّم الآن، فإشعار "وارد جديد" مثلاً
 * يجب أن يصل الجميع لا صاحب الحساب الأول فقط.
 */
export async function sendPushToHalaqah(halaqahId: number, payload: PushPayload): Promise<void> {
  const teachers = await listHalaqahTeachers(halaqahId);
  await Promise.all(teachers.map((t) => sendPushToTeacher(t.id, payload)));
}

/**
 * يرسل إشعاراً لكل أجهزة طالب بعينه (STEP 54) — إشعار فوري عند اعتماد
 * أو رفض ورده. لا يرمي أبداً — نفس مبدأ sendPushToTeacher.
 */
export async function sendPushToStudent(teacherId: number, studentId: string, payload: PushPayload): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  const subs = await listStudentPushSubscriptions(teacherId, studentId);
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
        );
        await markStudentPushSubscriptionSuccess(sub.endpoint);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          try {
            await deleteStudentPushSubscription(teacherId, studentId, sub.endpoint);
          } catch {
            /* التنظيف لا يُسقط الإرسال */
          }
        }
      }
    }),
  );
}

const PARENT_WARD_TEXT = {
  approved: (name: string) => ({ title: `تم اعتماد ورد ${name} ✅`, body: "اعتمد المعلّم ورده الأخير." }),
  needs_revision: (name: string) => ({ title: `ورد ${name} يحتاج مراجعة`, body: "طلب المعلّم إعادة ورده الأخير." }),
  recorded: (name: string) => ({ title: `سُجّل ورد ${name} ✅`, body: "سجّله مسؤول الأوراد في الحلقة." }),
};

/**
 * يرسل إشعاراً لكل أجهزة كل أولياء أمر طالب بعينه (STEP 61) عند قرار المعلّم
 * على ورده. النص يحمل اسم الابن (يُقرأ من الجدول مع الاشتراكات) ولا يحمل
 * ملاحظة المعلّم. لا يرمي أبداً — نفس مبدأ sendPushToStudent.
 */
export async function sendPushToParentsOfStudent(
  halaqahId: number,
  studentId: string,
  decision: "approved" | "needs_revision" | "recorded",
): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  let targets;
  try {
    targets = await listParentPushTargetsForStudent(halaqahId, studentId);
  } catch {
    return;
  }

  await Promise.all(
    targets.map(async (target) => {
      const payload: PushPayload = {
        ...PARENT_WARD_TEXT[decision](target.studentName),
        url: "/parent",
        tag: `parent-ward-${studentId}`,
      };
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
        );
        await markParentPushSubscriptionSuccess(target.endpoint);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deleteParentPushSubscription(target.parentId, target.endpoint).catch(() => {});
        }
      }
    }),
  );
}

/**
 * يرسل إشعاراً لأولياء أمر طالب بعينه عند تسجيل غيابه اليوم (STEP 62).
 * النص يحمل اسم الابن فقط — لا ملاحظة المعلّم. لا يرمي أبداً.
 */
export async function sendPushToParentsOfAbsence(halaqahId: number, studentId: string): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  let targets;
  try {
    targets = await listParentPushTargetsForStudent(halaqahId, studentId);
  } catch {
    return;
  }

  await Promise.all(
    targets.map(async (target) => {
      const payload: PushPayload = {
        title: `سُجّل غياب ${target.studentName} اليوم`,
        body: "لم يحضر ابنك حلقة اليوم. تواصل مع المعلّم إن لزم.",
        url: "/parent",
        tag: `parent-absence-${studentId}`,
      };
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
        );
        await markParentPushSubscriptionSuccess(target.endpoint);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deleteParentPushSubscription(target.parentId, target.endpoint).catch(() => {});
        }
      }
    }),
  );
}

/**
 * يرسل إشعاراً لأولياء أمر طالب بعينه عند تقييم المعلّم لتلاوته (STEP 64).
 * النص يحمل اسم الابن والدرجة فقط — لا ملاحظة المعلّم. لا يرمي أبداً.
 */
export async function sendPushToParentsOfRecitation(
  halaqahId: number,
  studentId: string,
  score: number,
): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  let targets;
  try {
    targets = await listParentPushTargetsForStudent(halaqahId, studentId);
  } catch {
    return;
  }

  await Promise.all(
    targets.map(async (target) => {
      const payload: PushPayload = {
        title: `تم تقييم تلاوة ${target.studentName}`,
        body: `الدرجة: ${score} من 10.`,
        url: "/parent",
        tag: `parent-recitation-${studentId}`,
      };
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
        );
        await markParentPushSubscriptionSuccess(target.endpoint);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deleteParentPushSubscription(target.parentId, target.endpoint).catch(() => {});
        }
      }
    }),
  );
}

/**
 * يرسل إشعاراً لأولياء أمر طالب بعينه عند نشر نتيجة اختباره (الاختبارات
 * والشهادات). النص يحمل اسم الابن واسم الاختبار والنجاح فقط — لا الدرجة
 * ولا تفصيل الأخطاء ولا ملاحظات الممتحن. لا يرمي أبداً — نفس مبدأ
 * sendPushToParentsOfRecitation.
 */
export async function sendPushToParentsOfExam(
  halaqahId: number,
  studentId: string,
  examName: string,
  passed: boolean,
): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  let targets;
  try {
    targets = await listParentPushTargetsForStudent(halaqahId, studentId);
  } catch {
    return;
  }

  await Promise.all(
    targets.map(async (target) => {
      const payload: PushPayload = {
        title: `نتيجة اختبار ${target.studentName}`,
        body: passed ? `اجتاز ${examName} بنجاح، والتفاصيل بالتطبيق.` : `لم يجتز ${examName} هذه المرة، والتفاصيل بالتطبيق.`,
        url: "/parent/exams",
        tag: `parent-exam-${studentId}`,
      };
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
        );
        await markParentPushSubscriptionSuccess(target.endpoint);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deleteParentPushSubscription(target.parentId, target.endpoint).catch(() => {});
        }
      }
    }),
  );
}

/** حجم دفعة إرسال التذكير اليومي */
export const REMINDER_CHUNK_SIZE = 25;

export type ReminderResult = { sent: number; skipped: number; removed: number; failed: number };
/**
 * التذكير اليومي (STEP 54) — يرسل فقط لاشتراكات الطلاب الذين لم يسجّلوا
 * ورداً بتاريخ `today` (يُحسب بتوقيت الرياض في المستدعي، مسار الـcron).
 * كل اشتراك يُعامَل باستقلال: فشل جهاز واحد (404/410 يُحذف، أي خطأ آخر
 * يُعدّ failed) لا يوقف إرسال البقية — نفس مبدأ sendPushToTeacher.
 */
export async function runStudentDailyReminder(today: string): Promise<ReminderResult> {
  const result: ReminderResult = { sent: 0, skipped: 0, removed: 0, failed: 0 };
  const publicKey = await ensureConfigured();
  if (!publicKey) return result;

  const rows = await listStudentPushSubscriptionsForReminder(today);
  const payload: PushPayload = {
    title: "تذكير",
    body: "لا تنسَ تسجيل وردك اليوم 📖",
    url: "/student",
    tag: "daily-reminder",
  };

  // دفعات متتالية (REMINDER_CHUNK_SIZE) بدل Promise.all على كل الاشتراكات: يحدّ الاتصالات المتزامنة بخدمة الدفع
  for (let i = 0; i < rows.length; i += REMINDER_CHUNK_SIZE) {
    await Promise.allSettled(
      rows.slice(i, i + REMINDER_CHUNK_SIZE).map(async (row) => {
        if (row.hasWardToday) {
          result.skipped++;
          return;
        }
        try {
          await webpush.sendNotification(
            { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
            JSON.stringify(payload),
          );
          await markStudentPushSubscriptionSuccess(row.endpoint);
          result.sent++;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            try {
              await deleteStudentPushSubscription(row.teacherId, row.studentId, row.endpoint);
            } catch {
              /* التنظيف لا يُسقط حلقة التذكير */
            }
            result.removed++;
          } else {
            result.failed++;
          }
        }
      }),
    );
  }

  return result;
}

/**
 * يرسل إشعاراً لأولياء أمر طالب بعينه عند حدث انضباط يخصّهم (A2): إنذار غياب
 * أو استدعاء ولي أمر. النص يحمل اسم الابن فقط. لا يرمي أبداً — نفس مبدأ
 * بقية إشعارات الأولياء.
 */
export async function sendPushToParentsOfDiscipline(
  halaqahId: number,
  studentId: string,
  kind: "warning" | "summons",
): Promise<void> {
  const publicKey = await ensureConfigured();
  if (!publicKey) return;

  let targets;
  try {
    targets = await listParentPushTargetsForStudent(halaqahId, studentId);
  } catch {
    return;
  }

  await Promise.all(
    targets.map(async (target) => {
      const payload: PushPayload =
        kind === "summons"
          ? {
              title: `استدعاء ولي أمر ${target.studentName}`,
              body: "رجاء التواصل مع معلّم الحلقة لاستدعاء رسمي وتعهّد.",
              url: "/parent",
              tag: `parent-discipline-${studentId}`,
            }
          : {
              title: `إنذار غياب لـ${target.studentName}`,
              body: "تجاوز ابنك حدّ الغياب المقرر بالجامع.",
              url: "/parent",
              tag: `parent-discipline-${studentId}`,
            };
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
        );
        await markParentPushSubscriptionSuccess(target.endpoint);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deleteParentPushSubscription(target.parentId, target.endpoint).catch(() => {});
        }
      }
    }),
  );
}
