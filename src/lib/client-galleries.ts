import "server-only";

import path from "path";
import { readGalleryEvents, type GalleryThumbnail } from "@/lib/gallery-events-store";
import { listEventCodes, listGalleryFiles } from "@/lib/gallery-storage";
import {
  orderEvents,
  GALLERY_MEDIA_KINDS,
  isGalleryMediaKind,
  normalizeGalleryCode,
  type ClientGalleryImage,
  type GalleryMediaKind,
} from "@/lib/gallery-code";

/**
 * Client event galleries.
 *
 * Share: https://gallery.thephotogenicexperience.com/<code>
 *
 * Galleries are open. Guests do not need a password.
 * Set `accessCode` only when a gallery should be locked.
 *
 * Drop files into these folders and they show on the matching tab:
 *   client-galleries/<code>/photos/
 *   client-galleries/<code>/gifs/
 *   client-galleries/<code>/boomerangs/
 *
 * Photos: jpg, png, webp. GIFs: gif. Boomerangs: mp4, webm, or gif.
 */

export type ClientGalleryPhoto = {
  id: string;
  alt: string;
  /** Path under `public`, such as `/images/gallery/weddings/photo.jpg`. */
  src?: string;
  /** Filename inside `client-galleries/<code>/<kind>/`. */
  file?: string;
  /** Defaults to photos. Folder uploads pick this up from the folder name. */
  kind?: GalleryMediaKind;
};

export type ClientGalleryRecord = {
  code: string;
  title: string;
  date?: string;
  dateLabel?: string;
  venue?: string;
  note?: string;
  accessCode?: string;
  thumbnail?: GalleryThumbnail;
  position?: number;
  photos: ClientGalleryPhoto[];
};

export type ClientGalleryView = {
  code: string;
  title: string;
  date?: string;
  dateLabel?: string;
  venue?: string;
  note?: string;
  locked: boolean;
  position?: number;
  cover?: ClientGalleryImage;
  photos: ClientGalleryImage[];
};

const clientGalleries: ClientGalleryRecord[] = [];

const MEDIA_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".mp4",
  ".webm",
  ".mov",
]);

function downloadName(photo: ClientGalleryPhoto): string {
  const fromPath = (photo.file || photo.src || "").split("/").pop()?.split("?")[0] ?? "";
  if (/^[\w.-]+$/.test(fromPath)) return fromPath;
  return `${photo.id}.jpg`;
}

function isVideoFile(filename: string): boolean {
  const extension = path.extname(filename).toLowerCase();
  return extension === ".mp4" || extension === ".webm" || extension === ".mov";
}

function titleFromCode(code: string): string {
  return code
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

async function filesInKind(code: string, kind: GalleryMediaKind): Promise<string[]> {
  const names = await listGalleryFiles(code, kind);
  return names.filter((name) => MEDIA_EXTENSIONS.has(path.extname(name).toLowerCase()));
}

function labelFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return base || filename;
}

export async function listGalleryCodes(): Promise<string[]> {
  const codes: string[] = [];
  const add = (code: string) => {
    if (!codes.includes(code)) codes.push(code);
  };
  for (const event of await readGalleryEvents()) add(event.code);
  for (const gallery of clientGalleries) add(gallery.code);
  for (const code of await listEventCodes()) add(code);
  return codes;
}

export async function listOpenClientGalleries(): Promise<ClientGalleryView[]> {
  const views: ClientGalleryView[] = [];
  for (const code of await listGalleryCodes()) {
    const gallery = await getClientGallery(code);
    if (!gallery || gallery.accessCode) continue;
    views.push(await toClientGalleryView(gallery, true));
  }
  return orderEvents(views);
}

export async function getClientGallery(code: string): Promise<ClientGalleryRecord | null> {
  const normalized = normalizeGalleryCode(code);
  if (!normalized) return null;
  const stored = (await readGalleryEvents()).find((event) => event.code === normalized);
  const listed = clientGalleries.find((gallery) => gallery.code === normalized);
  const hasFolder = (await listEventCodes()).includes(normalized);
  if (!stored && !listed && !hasFolder) return null;

  return {
    code: normalized,
    title: stored?.title || listed?.title || titleFromCode(normalized),
    date: stored?.date || listed?.date,
    dateLabel: stored?.dateLabel || listed?.dateLabel,
    position: stored?.position,
    venue: listed?.venue,
    note: stored?.note ?? listed?.note,
    accessCode: stored ? stored.accessCode?.trim() || undefined : listed?.accessCode,
    thumbnail: stored?.thumbnail,
    photos: listed?.photos ?? [],
  };
}

export async function listKindFiles(code: string, kind: GalleryMediaKind): Promise<string[]> {
  return filesInKind(normalizeGalleryCode(code), kind);
}

export async function toClientGalleryView(
  gallery: ClientGalleryRecord,
  unlocked: boolean,
): Promise<ClientGalleryView> {
  const locked = Boolean(gallery.accessCode) && !unlocked;
  const photos = locked ? [] : await collectGalleryImages(gallery);

  return {
    code: gallery.code,
    title: gallery.title,
    date: gallery.date,
    dateLabel: gallery.dateLabel,
    position: gallery.position,
    venue: gallery.venue,
    note: gallery.note,
    locked,
    cover: coverImage(gallery, photos),
    photos,
  };
}

function coverImage(
  gallery: ClientGalleryRecord,
  photos: ClientGalleryImage[],
): ClientGalleryImage | undefined {
  if (gallery.thumbnail) {
    const chosen = photos.find(
      (photo) =>
        photo.kind === gallery.thumbnail?.kind && photo.downloadName === gallery.thumbnail.file,
    );
    if (chosen) return chosen;
  }
  return (
    photos.find((photo) => photo.kind === "photos" && !photo.video) ??
    photos.find((photo) => !photo.video) ??
    photos[0]
  );
}

async function collectGalleryImages(gallery: ClientGalleryRecord): Promise<ClientGalleryImage[]> {
  const images: ClientGalleryImage[] = [];
  const seen = new Set<string>();

  for (const photo of gallery.photos) {
    const kind = photo.kind && isGalleryMediaKind(photo.kind) ? photo.kind : "photos";
    const filename = photo.file?.split("/").pop()?.split("?")[0];
    const src = photo.src
      ? photo.src
      : filename
        ? `/api/gallery/${gallery.code}/${kind}/${encodeURIComponent(filename)}`
        : "";
    if (!src) continue;
    if (filename) seen.add(`${kind}/${filename}`);
    const download = downloadName(photo);
    images.push({
      id: photo.id,
      alt: photo.alt,
      src,
      downloadName: download,
      kind,
      video: isVideoFile(download),
    });
  }

  for (const kind of GALLERY_MEDIA_KINDS) {
    for (const filename of await filesInKind(gallery.code, kind.id)) {
      const key = `${kind.id}/${filename}`;
      if (seen.has(key)) continue;
      seen.add(key);
      images.push({
        id: key,
        alt: labelFromFilename(filename),
        src: `/api/gallery/${gallery.code}/${kind.id}/${encodeURIComponent(filename)}`,
        downloadName: filename,
        kind: kind.id,
        video: isVideoFile(filename),
      });
    }
  }

  return images;
}
