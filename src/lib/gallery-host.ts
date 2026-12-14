export const GALLERY_HOSTNAME = "gallery.thephotogenicexperience.com";

export function requestHostname(host: string | null | undefined): string {
  return (host ?? "").split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

export function isGalleryHost(host: string | null | undefined): boolean {
  const hostname = requestHostname(host);
  return hostname === GALLERY_HOSTNAME || hostname === "gallery.localhost";
}

export function isProductionMarketingHost(host: string | null | undefined): boolean {
  const hostname = requestHostname(host);
  return (
    hostname === "thephotogenicexperience.com" || hostname === "www.thephotogenicexperience.com"
  );
}

/** Public path for the gallery home, or for one event code, on the current host. */
export function galleryBrowsePath(host: string | null | undefined, code?: string): string {
  if (isGalleryHost(host)) return code ? `/${code}` : "/";
  return code ? `/photos/${code}` : "/photos";
}
