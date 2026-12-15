"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  GALLERY_TABS,
  galleryTabById,
  isInGalleryTab,
  type ClientGalleryImage,
  type GalleryTabId,
} from "@/lib/gallery-code";

type ClientGalleryProps = {
  title: string;
  dateLabel?: string;
  venue?: string;
  note?: string;
  photos: ClientGalleryImage[];
  embedded?: boolean;
  sharePath?: string;
};

function downloadHref(src: string): string {
  if (!src.startsWith("/api/")) return src;
  return `${src}?download=1`;
}

function GalleryClip({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { rootMargin: "240px 0px", threshold: 0.01 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || !near) return;
    const play = () => {
      void node.play().catch(() => {});
    };
    if (node.readyState >= 2) play();
    else node.addEventListener("loadeddata", play, { once: true });
    return () => node.removeEventListener("loadeddata", play);
  }, [near]);

  return (
    <video
      ref={ref}
      src={near ? src : undefined}
      muted
      loop
      playsInline
      preload={near ? "auto" : "none"}
      className="absolute inset-0 h-full w-full object-contain"
    />
  );
}

function GalleryPhoto({
  photo,
  sizes,
}: {
  photo: ClientGalleryImage;
  sizes: string;
}) {
  if (photo.video) return <GalleryClip src={photo.src} />;

  if (photo.src.startsWith("/api/") || photo.kind === "gifs") {
    return (
      // GIFs and private files should load in the browser. The image optimizer
      // would not play a GIF or send the gallery cookie.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photo.src} alt={photo.alt} className="absolute inset-0 h-full w-full object-contain" />
    );
  }

  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      fill
      className="object-contain"
      sizes={sizes}
    />
  );
}

export default function ClientGallery({
  title,
  dateLabel,
  venue,
  note,
  photos,
  embedded = false,
  sharePath,
}: ClientGalleryProps) {
  const [tabId, setTabId] = useState<GalleryTabId>(() => {
    const firstWithItems = GALLERY_TABS.find((tab) =>
      photos.some((photo) => isInGalleryTab(photo.kind, tab)),
    );
    return firstWithItems?.id ?? "photos";
  });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const activeTab = galleryTabById(tabId);
  const visible = photos.filter((photo) => isInGalleryTab(photo.kind, activeTab));

  const close = useCallback(() => setActiveIndex(null), []);

  const step = useCallback(
    (direction: -1 | 1) => {
      setActiveIndex((current) => {
        if (current === null || visible.length === 0) return current;
        return (current + direction + visible.length) % visible.length;
      });
    },
    [visible.length],
  );

  useEffect(() => {
    if (activeIndex === null) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, close, step]);

  async function copyLink() {
    try {
      const url = sharePath ? new URL(sharePath, window.location.origin).href : window.location.href;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const activePhoto = activeIndex === null ? null : visible[activeIndex];

  const Heading = embedded ? "h2" : "h1";

  return (
    <section className={embedded ? "" : "section-padding section-dark !pt-16"}>
      <div className={embedded ? "" : "mx-auto max-w-7xl"}>
        <div className="mb-12 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            {embedded ? null : <p className="section-eyebrow !justify-start">CLIENT GALLERIES</p>}
            <Heading className="luxury-heading mb-4 text-4xl md:text-6xl">{title}</Heading>
            {dateLabel || venue ? (
              <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.28em] text-luxury-chrome">
                {[dateLabel, venue].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <p className="body-copy">
              {note || "Tap a picture to enlarge it. Download any photo you want to keep."}
            </p>
            <p className="mt-4 text-xs uppercase tracking-[0.25em] text-luxury-chrome">
              {visible.length} {visible.length === 1 ? activeTab.singular : activeTab.plural}
            </p>
          </div>
          <button type="button" onClick={copyLink} className="btn-secondary shrink-0">
            {copied ? "Link copied" : "Copy gallery link"}
          </button>
        </div>

        <div role="tablist" aria-label="Picture type" className="mb-10 flex flex-wrap justify-center gap-3">
          {GALLERY_TABS.map((tab) => {
            const count = photos.filter((photo) => isInGalleryTab(photo.kind, tab)).length;
            const selected = tabId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setTabId(tab.id);
                  setActiveIndex(null);
                }}
                style={tab.id === "gifs-boomerangs" ? { textTransform: "none" } : undefined}
                className={`filter-pill ${
                  selected
                    ? "filter-pill-active border border-white"
                    : "filter-pill-inactive border border-white/20 bg-transparent text-luxury-chrome hover:border-white/50 hover:text-white"
                }`}
              >
                {tab.label} {count}
              </button>
            );
          })}
        </div>

        {visible.length === 0 ? (
          <p className="text-center text-luxury-chrome">{activeTab.empty}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {visible.map((photo, index) => (
              <li key={photo.id} className="group relative">
                <div className="image-luxury-frame block w-full">
                  <div className="relative aspect-[3/4] bg-luxury-black/50">
                    <GalleryPhoto
                      photo={photo}
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  className="absolute inset-0 z-10"
                  aria-label={`View ${photo.alt}`}
                />
                <a
                  href={downloadHref(photo.src)}
                  download={photo.downloadName}
                  className="absolute bottom-3 right-3 z-20 rounded-sm border border-white/20 bg-luxury-black/75 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-white backdrop-blur-sm transition-colors hover:border-accent-light hover:text-accent-light"
                >
                  Save
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {activePhoto && activeIndex !== null ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-luxury-black/95 p-4 backdrop-blur-sm sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.alt}
          onClick={close}
        >
          <button
            type="button"
            onClick={close}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-sm border border-white/20 text-white transition-colors hover:border-accent-light hover:text-accent-light sm:right-6 sm:top-6"
            aria-label="Close"
          >
            ✕
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              step(-1);
            }}
            className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm border border-white/20 bg-luxury-black/70 text-2xl text-white transition-colors hover:border-accent-light hover:text-accent-light sm:left-6"
            aria-label="Previous photo"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              step(1);
            }}
            className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm border border-white/20 bg-luxury-black/70 text-2xl text-white transition-colors hover:border-accent-light hover:text-accent-light sm:right-6"
            aria-label="Next photo"
          >
            ›
          </button>
          <div
            className="flex max-h-full w-full max-w-4xl flex-col items-center"
            onClick={(event) => event.stopPropagation()}
          >
            {activePhoto.video ? (
              <video
                src={activePhoto.src}
                controls
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                className="max-h-[75vh] w-auto max-w-full object-contain"
              />
            ) : activePhoto.src.startsWith("/api/") || activePhoto.kind === "gifs" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activePhoto.src}
                alt={activePhoto.alt}
                className="max-h-[75vh] w-auto max-w-full object-contain"
              />
            ) : (
              <div className="relative h-[75vh] w-full">
                <Image
                  src={activePhoto.src}
                  alt={activePhoto.alt}
                  fill
                  className="object-contain"
                  sizes="100vw"
                  priority
                />
              </div>
            )}
            <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row">
              <p className="text-center text-sm text-luxury-silver">
                {activeIndex + 1} of {visible.length}
                <span className="text-luxury-chrome"> · {activePhoto.alt}</span>
              </p>
              <a
                href={downloadHref(activePhoto.src)}
                download={activePhoto.downloadName}
                className="btn-primary !px-6 !py-3"
              >
                Download
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
