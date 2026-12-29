import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** الصفحات العامة التي تفتح للزائر مباشرة فقط — صفحات التسجيل تحوّله للترحيب، و/welcome نفسها هي «/» */
const PUBLIC_PATHS = ["/", "/login", "/parent/login", "/mosque-login", "/privacy"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({ url: new URL(path, siteUrl()).toString() }));
}
