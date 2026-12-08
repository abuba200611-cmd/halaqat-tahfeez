import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { requestHost } from "@/lib/hosts";
import { manifestForHost } from "@/lib/pwa";

/*
  مانيفست PWA — يخدم /manifest.webmanifest ويتبع المستضيف: مستضيف لوحة
  المطوّر يحصل على تطبيق منفصل (id=/dev)، والمنصة العامة على «أثر».
  قراءة headers() تجعل المسار ديناميكياً (لا يُخزَّن بين المستضيفين).
  الأيقونات من public/brand/athar (الأصول المعتمدة للهوية).
*/
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  return manifestForHost(requestHost(await headers()));
}
