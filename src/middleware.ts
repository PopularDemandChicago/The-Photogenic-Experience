import { NextResponse, type NextRequest } from "next/server";
import { isGalleryHost, isProductionMarketingHost } from "@/lib/gallery-host";
import { galleryUrl } from "@/lib/site-url";

function requestHost(request: NextRequest): string {
  return (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "")
    .split(",")[0]
    .trim();
}

export function middleware(request: NextRequest) {
  const host = requestHost(request);
  const { pathname } = request.nextUrl;

  if (isGalleryHost(host)) {
    if (pathname === "/photos" || pathname === "/photos/") {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    if (pathname.startsWith("/photos/")) {
      const url = request.nextUrl.clone();
      url.pathname = pathname.slice("/photos".length);
      return NextResponse.redirect(url);
    }

    if (
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname.startsWith("/api/") ||
      pathname.startsWith("/_next/") ||
      pathname.startsWith("/images/") ||
      pathname.startsWith("/videos/")
    ) {
      return NextResponse.next();
    }

    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/photos";
      return NextResponse.rewrite(url);
    }

    if (/^\/[a-z0-9-]+$/i.test(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = `/photos${pathname}`;
      return NextResponse.rewrite(url);
    }

    const url = request.nextUrl.clone();
    url.pathname = "/photos";
    return NextResponse.rewrite(url);
  }

  if (
    isProductionMarketingHost(host) &&
    (pathname === "/photos" || pathname.startsWith("/photos/"))
  ) {
    const suffix = pathname === "/photos" ? "/" : pathname.slice("/photos".length);
    return NextResponse.redirect(new URL(suffix, galleryUrl()));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/admin|.*\\..*).*)"],
};
