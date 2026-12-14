import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { listOpenClientGalleries, type ClientGalleryView } from "@/lib/client-galleries";
import { GALLERY_TABS, isInGalleryTab } from "@/lib/gallery-code";
import { galleryBrowsePath } from "@/lib/gallery-host";
import { galleryUrl } from "@/lib/site-url";

const description =
  "Pictures from The Photogenic Experience. Choose an event to view and download the photos.";

export const metadata: Metadata = {
  title: "CLIENT GALLERIES",
  description,
  alternates: { canonical: galleryUrl() },
  openGraph: {
    url: galleryUrl(),
    title: "CLIENT GALLERIES",
    description,
  },
};

function galleriesByDate(galleries: ClientGalleryView[]): { key: string; label: string; galleries: ClientGalleryView[] }[] {
  const groups: { key: string; label: string; galleries: ClientGalleryView[] }[] = [];
  for (const gallery of galleries) {
    const dateKey = gallery.date || "undated";
    const label = gallery.dateLabel || "No date";
    const current = groups[groups.length - 1];
    if (current?.key.startsWith(`${dateKey}-`) && current.label === label) current.galleries.push(gallery);
    else groups.push({ key: `${dateKey}-${groups.length}`, label, galleries: [gallery] });
  }
  return groups;
}

export default async function FindPhotosPage() {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const galleries = await listOpenClientGalleries();
  const groups = galleriesByDate(galleries);

  return (
    <section className="section-padding section-dark">
      <div className="mx-auto max-w-6xl">
        <div className="mb-12 text-center">
          <h1 className="luxury-heading mb-6 text-4xl md:text-6xl">CLIENT GALLERIES</h1>
          <p className="body-copy mx-auto max-w-md">
            Choose an event to view and download the photos.
          </p>
        </div>
        {galleries.length === 0 ? (
          <p className="text-center text-luxury-chrome">Photos will appear here after your event.</p>
        ) : (
          <div className="space-y-12">
            {groups.map((group) => (
              <section key={group.key}>
                <h2 className="mb-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-accent-light">
                  {group.label}
                </h2>
                <ul className="grid gap-6 sm:grid-cols-2 lg:gap-8">
                  {group.galleries.map((gallery) => {
                    const thumbnail = gallery.cover;
                    return (
                      <li key={gallery.code}>
                        <Link
                          href={galleryBrowsePath(host, gallery.code)}
                          className="luxury-card group relative block overflow-hidden !p-0"
                        >
                          <span className="image-luxury-frame relative block aspect-[4/3] w-full bg-white/[0.04]">
                            {thumbnail ? (
                              thumbnail.video ? (
                                <video
                                  src={`${thumbnail.src}#t=0.1`}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  aria-hidden
                                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                                />
                              ) : (
                                // Event files are served by the gallery route, which the image optimizer does not use.
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={thumbnail.src}
                                  alt=""
                                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                                />
                              )
                            ) : (
                              <span className="absolute inset-0 flex items-center justify-center px-6 text-center text-[10px] uppercase tracking-[0.16em] text-luxury-chrome">
                                No photo
                              </span>
                            )}
                            <span className="absolute inset-x-0 bottom-0 bg-black/75 px-5 py-4 backdrop-blur-sm sm:px-6 sm:py-5">
                              <p className="font-display text-2xl font-light leading-tight text-white md:text-3xl">{gallery.title}</p>
                              {gallery.venue ? (
                                <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/80">
                                  {gallery.venue}
                                </p>
                              ) : null}
                              <p className="mt-3 text-sm text-white/70">
                                {GALLERY_TABS.map((tab) => {
                                  const count = gallery.photos.filter((photo) => isInGalleryTab(photo.kind, tab)).length;
                                  return `${count} ${count === 1 ? tab.singular : tab.plural}`;
                                }).join(" · ")}
                              </p>
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
