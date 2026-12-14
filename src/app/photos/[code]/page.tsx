import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import ClientGallery from "@/components/ClientGallery";
import GalleryAccessGate from "@/components/GalleryAccessGate";
import { getClientGallery, toClientGalleryView } from "@/lib/client-galleries";
import { GALLERY_ACCESS_COOKIE, galleryIsUnlocked } from "@/lib/gallery-access";
import { galleryBrowsePath } from "@/lib/gallery-host";
import { normalizeGalleryCode } from "@/lib/gallery-code";
import { galleryUrl } from "@/lib/site-url";

type GalleryPageProps = {
  params: Promise<{ code: string }>;
};

export async function generateMetadata({ params }: GalleryPageProps): Promise<Metadata> {
  const { code } = await params;
  const gallery = await getClientGallery(normalizeGalleryCode(code));

  if (!gallery) {
    return {
      title: "Gallery not found",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: gallery.title,
    description: `Photos from ${gallery.title}.`,
    alternates: { canonical: `${galleryUrl()}/${gallery.code}` },
    robots: { index: false, follow: false },
  };
}

export default async function ClientGalleryPage({ params }: GalleryPageProps) {
  const { code } = await params;
  const normalized = normalizeGalleryCode(decodeURIComponent(code));
  if (!normalized) notFound();
  if (normalized !== code) {
    const headerList = await headers();
    const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
    redirect(galleryBrowsePath(host, normalized));
  }

  const gallery = await getClientGallery(normalized);
  if (!gallery) notFound();

  const cookieStore = await cookies();
  const unlocked = galleryIsUnlocked(
    cookieStore.get(GALLERY_ACCESS_COOKIE)?.value,
    gallery,
  );
  const view = await toClientGalleryView(gallery, unlocked);

  if (view.locked) {
    return (
      <GalleryAccessGate
        code={view.code}
        title={view.title}
        dateLabel={view.dateLabel}
        venue={view.venue}
      />
    );
  }

  return (
    <ClientGallery
      title={view.title}
      dateLabel={view.dateLabel}
      venue={view.venue}
      note={view.note}
      photos={view.photos}
    />
  );
}
