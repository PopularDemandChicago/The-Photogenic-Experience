import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { isGalleryHost } from "@/lib/gallery-host";
import { galleryUrl, siteUrl } from "@/lib/site-url";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const lastModified = new Date();

  if (isGalleryHost(host)) {
    return [
      {
        url: galleryUrl(),
        lastModified,
        changeFrequency: "monthly",
        priority: 1,
      },
    ];
  }

  const base = siteUrl();

  return [
    {
      url: base,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/wedding-photo-booth-chicago`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${base}/corporate-photo-booth-chicago`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.9,
    },
  ];
}
