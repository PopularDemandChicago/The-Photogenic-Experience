export const GALLERY_MEDIA_KINDS = [
  { id: "photos", label: "Photos", singular: "photo", plural: "photos", empty: "No photos for this event yet." },
  { id: "gifs", label: "GIFs", singular: "GIF", plural: "GIFs", empty: "No GIFs for this event yet." },
  {
    id: "boomerangs",
    label: "Boomerangs",
    singular: "boomerang",
    plural: "boomerangs",
    empty: "No boomerangs for this event yet.",
  },
] as const;

export type GalleryMediaKind = (typeof GALLERY_MEDIA_KINDS)[number]["id"];

/** Guest and admin tabs. GIFs and boomerangs share one tab; files stay in their folders. */
export const GALLERY_TABS = [
  {
    id: "photos",
    label: "Photos",
    kinds: ["photos"],
    singular: "photo",
    plural: "photos",
    empty: "No photos for this event yet.",
    uploadKind: "photos",
  },
  {
    id: "gifs-boomerangs",
    label: "GIFs/BOOMERANGS",
    kinds: ["gifs", "boomerangs"],
    singular: "GIF/BOOMERANG",
    plural: "GIFs/BOOMERANGS",
    empty: "No GIFs or boomerangs for this event yet.",
    uploadKind: "gifs",
  },
] as const;

export type GalleryTabId = (typeof GALLERY_TABS)[number]["id"];
export type GalleryTab = (typeof GALLERY_TABS)[number];

export function galleryTabById(id: string): GalleryTab {
  return GALLERY_TABS.find((tab) => tab.id === id) ?? GALLERY_TABS[0];
}

export function isInGalleryTab(kind: GalleryMediaKind, tab: GalleryTab): boolean {
  return (tab.kinds as readonly GalleryMediaKind[]).includes(kind);
}

export function isGalleryMediaKind(value: string): value is GalleryMediaKind {
  return GALLERY_MEDIA_KINDS.some((kind) => kind.id === value);
}

export const GALLERY_KIND_EXTENSIONS: Record<GalleryMediaKind, readonly string[]> = {
  photos: [".jpg", ".jpeg", ".png", ".webp"],
  gifs: [".gif", ".mp4", ".webm", ".mov"],
  boomerangs: [".mp4", ".webm", ".mov", ".gif"],
};

export type ClientGalleryImage = {
  id: string;
  alt: string;
  src: string;
  downloadName: string;
  kind: GalleryMediaKind;
  video: boolean;
};

/** Event codes are lowercase slugs. "Spring Gala" becomes "spring-gala". */
export function normalizeGalleryCode(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
