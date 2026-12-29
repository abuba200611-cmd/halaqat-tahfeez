import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { isDevConsoleHost, requestHost } from "@/lib/hosts";
import { siteUrl } from "@/lib/site";

/*
  /robots.txt يتبع المستضيف كالمانيفست: لوحة المطوّر لا تُفهرس إطلاقاً، والمنصة العامة
  تُفهرس عدا الـAPI. لا نذكر مسارات اللوحة هنا — المنصة لا تكشف وجودها (proxy.ts).
*/
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (isDevConsoleHost(requestHost(await headers()))) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${siteUrl()}/sitemap.xml` };
}
