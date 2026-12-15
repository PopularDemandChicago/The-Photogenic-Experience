import "server-only";

import path from "path";
import {
  ensureEventFolders,
  galleryFileExists,
  listGalleryFiles,
  readEventsText,
  removeEventFiles,
  removeGalleryFile,
  writeEventsText,
  writeGalleryFile,
} from "@/lib/gallery-storage";
import {
  compareEventsByDate,
  orderEvents,
  GALLERY_KIND_EXTENSIONS,
  isGalleryMediaKind,
  normalizeGalleryCode,
  type GalleryMediaKind,
} from "@/lib/gallery-code";

export type GalleryThumbnail = {
  kind: GalleryMediaKind;
  file: string;
};

export type StoredGalleryEvent = {
  code: string;
  title: string;
  date?: string;
  dateLabel?: string;
  note?: string;
  accessCode?: string;
  thumbnail?: GalleryThumbnail;
  /** Set when the admin list has been arranged by hand. */
  position?: number;
};

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

const EVENTS_CACHE_MS = 20_000;
let eventsCache: { at: number; events: StoredGalleryEvent[] } | null = null;

export async function readGalleryEvents(): Promise<StoredGalleryEvent[]> {
  if (eventsCache && Date.now() - eventsCache.at < EVENTS_CACHE_MS) return eventsCache.events;
  const text = await readEventsText();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text) as StoredGalleryEvent[];
    const events = Array.isArray(parsed) ? parsed : [];
    eventsCache = { at: Date.now(), events };
    return events;
  } catch {
    return [];
  }
}

async function writeGalleryEvents(events: StoredGalleryEvent[]) {
  eventsCache = { at: Date.now(), events };
  await writeEventsText(`${JSON.stringify(events, null, 2)}\n`);
}

export function formatEventDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

const STILL_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

async function cleanThumbnail(
  code: string,
  value: { kind?: string; file?: string } | null | undefined,
): Promise<{ ok: true; thumbnail?: GalleryThumbnail } | { ok: false; error: string }> {
  if (value == null) return { ok: true };
  if (!value.kind || !isGalleryMediaKind(value.kind)) {
    return { ok: false, error: "Choose a photo for the thumbnail." };
  }
  const file = path.basename(value.file ?? "");
  if (!file || file !== value.file || file.startsWith(".")) {
    return { ok: false, error: "Choose a photo for the thumbnail." };
  }
  if (!STILL_EXTENSIONS.has(path.extname(file).toLowerCase())) {
    return { ok: false, error: "Choose a photo for the thumbnail." };
  }
  if (!(await galleryFileExists(code, value.kind, file))) {
    return { ok: false, error: "That photo is not in this gallery." };
  }
  return { ok: true, thumbnail: { kind: value.kind, file } };
}

function cleanAccessCode(
  value: string | undefined,
): { ok: true; accessCode?: string } | { ok: false; error: string } {
  if (value === undefined) return { ok: true };
  const accessCode = value.trim();
  if (!accessCode) return { ok: true };
  if (accessCode.length < 4) {
    return { ok: false, error: "Use at least 4 characters for the password." };
  }
  if (accessCode.length > 80) return { ok: false, error: "Use a shorter password." };
  return { ok: true, accessCode };
}

export async function createStoredGalleryEvent(input: {
  title: string;
  date?: string;
  code?: string;
  accessCode?: string;
}): Promise<{ ok: true; event: StoredGalleryEvent } | { ok: false; error: string }> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Enter an event name." };

  const code = normalizeGalleryCode(input.code || title);
  if (!code) return { ok: false, error: "Use a name with letters or numbers." };

  const date = input.date?.trim() || undefined;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: "Choose a valid date." };
  }

  const access = cleanAccessCode(input.accessCode);
  if (!access.ok) return access;

  const events = await readGalleryEvents();
  if (events.some((event) => event.code === code)) {
    return { ok: false, error: "An event with that name already exists." };
  }

  const event: StoredGalleryEvent = {
    code,
    title,
    date,
    dateLabel: date ? formatEventDate(date) : undefined,
    note: "Photos, GIFs, and boomerangs from the booth. Open one to view it, or save the ones you want to keep.",
    accessCode: access.accessCode,
  };
  if (events.some((item) => Number.isInteger(item.position))) {
    const ordered = orderEvents(events);
    const insertAt = ordered.findIndex((existing) => compareEventsByDate(event, existing) < 0);
    ordered.splice(insertAt === -1 ? ordered.length : insertAt, 0, event);
    await writeGalleryEvents(ordered.map((item, position) => ({ ...item, position })));
  } else {
    await writeGalleryEvents([...events, event]);
  }
  await ensureEventFolders(code);
  return { ok: true, event };
}

export async function updateStoredGalleryEvent(
  code: string,
  input: {
    title?: string;
    date?: string;
    accessCode?: string;
    thumbnail?: { kind: string; file: string } | null;
  },
): Promise<{ ok: true; event: StoredGalleryEvent } | { ok: false; error: string }> {
  const normalized = normalizeGalleryCode(code);
  const events = await readGalleryEvents();
  const index = events.findIndex((event) => event.code === normalized);
  if (index === -1) return { ok: false, error: "That event is not editable from the dashboard." };

  const current = events[index];
  let title = current.title;
  if (input.title !== undefined) {
    title = input.title.trim();
    if (!title) return { ok: false, error: "Enter an event name." };
  }
  const date = input.date === undefined ? current.date : input.date.trim() || undefined;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: "Choose a valid date." };
  }

  let accessCode = current.accessCode;
  if (input.accessCode !== undefined) {
    const access = cleanAccessCode(input.accessCode);
    if (!access.ok) return access;
    accessCode = access.accessCode;
  }

  let thumbnail = current.thumbnail;
  if (input.thumbnail !== undefined) {
    const cover = await cleanThumbnail(normalized, input.thumbnail);
    if (!cover.ok) return cover;
    thumbnail = cover.thumbnail;
  }

  const event: StoredGalleryEvent = {
    ...current,
    title,
    date,
    dateLabel: date ? formatEventDate(date) : undefined,
    accessCode,
    thumbnail,
  };
  const next = [...events];
  next[index] = event;
  await writeGalleryEvents(next);
  return { ok: true, event };
}

export async function reorderStoredGalleryEvents(
  codes: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const events = await readGalleryEvents();
  const normalized = codes.map((code) => normalizeGalleryCode(code)).filter(Boolean);
  const byCode = new Map(events.map((event) => [event.code, event]));
  if (
    normalized.length !== events.length ||
    new Set(normalized).size !== normalized.length ||
    normalized.some((code) => !byCode.has(code))
  ) {
    return { ok: false, error: "Refresh the page and try that order again." };
  }

  await writeGalleryEvents(normalized.map((code, position) => ({ ...byCode.get(code)!, position })));
  return { ok: true };
}

export async function sortStoredGalleryEventsByDate(): Promise<{ ok: true }> {
  const events = await readGalleryEvents();
  const next = [...events].sort(compareEventsByDate).map((event) => {
    const { position: _position, ...rest } = event;
    return rest;
  });
  await writeGalleryEvents(next);
  return { ok: true };
}

export async function deleteStoredGalleryEvent(
  code: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = normalizeGalleryCode(code);
  if (!normalized) return { ok: false, error: "That event could not be found." };

  const events = (await readGalleryEvents()).filter((event) => event.code !== normalized);
  await writeGalleryEvents(events);
  await removeEventFiles(normalized);
  return { ok: true };
}

function safeUploadName(original: string): string | null {
  const base = path
    .basename(original)
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!base || base.startsWith(".")) return null;
  if (!/^\w[\w.-]*$/.test(base)) return null;
  return base;
}

async function uniqueFilename(code: string, kind: GalleryMediaKind, filename: string): Promise<string> {
  const existing = new Set(await listGalleryFiles(code, kind));
  if (!existing.has(filename)) return filename;
  const extension = path.extname(filename);
  const stem = path.basename(filename, extension);
  let index = 2;
  let candidate = `${stem}-${index}${extension}`;
  while (existing.has(candidate)) {
    index += 1;
    candidate = `${stem}-${index}${extension}`;
  }
  return candidate;
}

export async function saveGalleryUpload(
  code: string,
  kind: string,
  originalName: string,
  bytes: Buffer,
): Promise<{ ok: true; filename: string } | { ok: false; error: string }> {
  const normalized = normalizeGalleryCode(code);
  if (!normalized || !(await readGalleryEvents()).some((event) => event.code === normalized)) {
    return { ok: false, error: "Create the event before uploading." };
  }
  if (!isGalleryMediaKind(kind)) return { ok: false, error: "Choose Photos or GIFs/BOOMERANGS." };
  if (bytes.length === 0) return { ok: false, error: "That file is empty." };
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, error: "Each file must be under 30 MB." };

  const filename = safeUploadName(originalName);
  if (!filename) return { ok: false, error: "Use a simpler file name." };

  const extension = path.extname(filename).toLowerCase();
  if (!GALLERY_KIND_EXTENSIONS[kind].includes(extension)) {
    return {
      ok: false,
      error: `${kind} accepts ${GALLERY_KIND_EXTENSIONS[kind].join(", ")} files.`,
    };
  }

  const storedName = await uniqueFilename(normalized, kind, filename);
  await writeGalleryFile(normalized, kind, storedName, bytes);
  return { ok: true, filename: storedName };
}

export async function deleteGalleryUpload(
  code: string,
  kind: string,
  filename: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = normalizeGalleryCode(code);
  if (!normalized || !isGalleryMediaKind(kind)) {
    return { ok: false, error: "That file could not be found." };
  }
  const safeName = path.basename(filename);
  if (safeName !== filename || safeName.startsWith(".")) {
    return { ok: false, error: "That file could not be found." };
  }
  if (!(await galleryFileExists(normalized, kind, safeName))) {
    return { ok: false, error: "That file could not be found." };
  }

  await removeGalleryFile(normalized, kind, safeName);
  const events = await readGalleryEvents();
  const index = events.findIndex((event) => event.code === normalized);
  if (
    index !== -1 &&
    events[index].thumbnail?.kind === kind &&
    events[index].thumbnail?.file === safeName
  ) {
    const next = [...events];
    next[index] = { ...events[index], thumbnail: undefined };
    await writeGalleryEvents(next);
  }
  return { ok: true };
}
