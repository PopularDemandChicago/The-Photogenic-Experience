import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { isGalleryHost } from "@/lib/gallery-host";
import { galleryUrl, siteUrl } from "@/lib/site-url";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");

  if (isGalleryHost(host)) {
    const base = galleryUrl();
    return {
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin"],
      },
      sitemap: `${base}/sitemap.xml`,
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/gallery/", "/api/admin", "/admin"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
