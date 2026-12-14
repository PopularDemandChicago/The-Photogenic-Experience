import type { ReactNode } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { galleryBrowsePath, isGalleryHost, requestHostname } from "@/lib/gallery-host";
import { siteUrl } from "@/lib/site-url";
import SocialLinks from "@/components/SocialLinks";

export default async function PhotosChrome({ children }: { children: React.ReactNode }) {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const onGallery = isGalleryHost(host);
  const brandHref = onGallery
    ? requestHostname(host) === "gallery.localhost"
      ? "http://localhost:3000"
      : siteUrl()
    : "/";
  const findHref = galleryBrowsePath(host);

  return (
    <div className="min-h-screen bg-luxury-black">
      <header className="border-b border-white/[0.06]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-5 md:px-12 lg:px-20">
          <SiteLink href={brandHref} className="group flex flex-col">
            <BrandMark />
          </SiteLink>
          <nav className="flex items-center gap-5 sm:gap-8">
            <SiteLink
              href={brandHref}
              className="text-[10px] font-semibold uppercase tracking-[0.22em] text-luxury-chrome transition-colors hover:text-white"
            >
              Website
            </SiteLink>
            <Link
              href={findHref}
              className="text-[10px] font-semibold uppercase tracking-[0.22em] text-accent-light transition-colors hover:text-white"
            >
              CLIENT GALLERIES
            </Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-8 sm:flex-row md:px-12 lg:px-20">
          <p className="text-xs text-luxury-chrome">
            &copy; {new Date().getFullYear()} The Photogenic Experience
          </p>
          <SocialLinks className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2" />
        </div>
      </footer>
    </div>
  );
}

function SiteLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  if (href.startsWith("http")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

function BrandMark() {
  return (
    <>
      <span className="font-display text-lg font-light tracking-[0.12em] text-white md:text-xl">
        THE PHOTOGENIC
      </span>
      <span className="text-[10px] uppercase tracking-[0.35em] text-luxury-silver">
        Experience
      </span>
    </>
  );
}
