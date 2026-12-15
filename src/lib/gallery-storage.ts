import "server-only";

import { existsSync } from "fs";
import { mkdir, readdir, readFile, rm, unlink, writeFile } from "fs/promises";
import path from "path";
import { BlobError, BlobNotFoundError, del, get, head, list, put } from "@vercel/blob";
import { GALLERY_MEDIA_KINDS, type GalleryMediaKind } from "@/lib/gallery-code";

const DISK_ROOT = path.join(process.cwd(), "client-galleries");
const BLOB_PREFIX = "galleries";
const EVENTS_FILE = "events.json";

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".json": "application/json",
};

export function galleryUsesBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function blobPath(...parts: string[]): string {
  return [BLOB_PREFIX, ...parts].join("/");
}

function contentType(filename: string): string {
  return CONTENT_TYPES[path.extname(filename).toLowerCase()] || "application/octet-stream";
}

async function listBlobPathnames(prefix: string): Promise<string[]> {
  const pathnames: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    pathnames.push(...page.blobs.map((blob) => blob.pathname));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return pathnames;
}

export async function readEventsText(): Promise<string | null> {
  if (!galleryUsesBlob()) {
    const filePath = path.join(DISK_ROOT, EVENTS_FILE);
    if (!existsSync(filePath)) return null;
    return readFile(filePath, "utf8");
  }

  const result = await get(blobPath(EVENTS_FILE), { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return new Response(result.stream).text();
}

export async function writeEventsText(json: string): Promise<void> {
  if (!galleryUsesBlob()) {
    await mkdir(DISK_ROOT, { recursive: true });
    await writeFile(path.join(DISK_ROOT, EVENTS_FILE), json, "utf8");
    return;
  }

  await put(blobPath(EVENTS_FILE), json, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
}

export async function listEventCodes(): Promise<string[]> {
  if (!galleryUsesBlob()) {
    if (!existsSync(DISK_ROOT)) return [];
    const entries = await readdir(DISK_ROOT, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && /^[a-z0-9-]+$/.test(entry.name))
      .map((entry) => entry.name);
  }

  const pathnames = await listBlobPathnames(`${BLOB_PREFIX}/`);
  const codes = new Set<string>();
  for (const pathname of pathnames) {
    const [, code, kind] = pathname.split("/");
    if (code && kind && /^[a-z0-9-]+$/.test(code)) codes.add(code);
  }
  return [...codes];
}

export async function listGalleryFiles(code: string, kind: GalleryMediaKind): Promise<string[]> {
  if (!galleryUsesBlob()) {
    const directory = path.join(DISK_ROOT, code, kind);
    if (!existsSync(directory)) return [];
    const entries = await readdir(directory, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  const prefix = `${blobPath(code, kind)}/`;
  const names = (await listBlobPathnames(prefix))
    .map((pathname) => pathname.slice(prefix.length))
    .filter((name) => name && !name.includes("/") && !name.startsWith("."));
  return names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export async function galleryFileExists(
  code: string,
  kind: GalleryMediaKind,
  filename: string,
): Promise<boolean> {
  if (!galleryUsesBlob()) {
    return existsSync(path.join(DISK_ROOT, code, kind, filename));
  }

  try {
    await head(blobPath(code, kind, filename));
    return true;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return false;
    throw error;
  }
}

export type OpenGalleryFileResult =
  | {
      status: 200 | 206;
      body: ReadableStream<Uint8Array> | Buffer;
      contentLength: number;
      contentRange?: string;
    }
  | { status: 404 }
  | { status: 416; totalSize: number };

function parseByteRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || size <= 0) return null;
  const startText = match[1];
  const endText = match[2];
  if (!startText && !endText) return null;

  if (!startText) {
    const suffix = Number(endText);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    const start = Math.max(0, size - suffix);
    return { start, end: size - 1 };
  }

  const start = Number(startText);
  const end = endText ? Number(endText) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || start > end) {
    return null;
  }
  return { start, end: Math.min(end, size - 1) };
}

export async function openGalleryFile(
  code: string,
  kind: GalleryMediaKind,
  filename: string,
  range: string | null,
): Promise<OpenGalleryFileResult> {
  if (!galleryUsesBlob()) {
    const filePath = path.join(DISK_ROOT, code, kind, filename);
    if (!existsSync(filePath)) return { status: 404 };
    const bytes = await readFile(filePath);
    if (!range) return { status: 200, body: bytes, contentLength: bytes.length };
    const parsed = parseByteRange(range, bytes.length);
    if (!parsed) return { status: 416, totalSize: bytes.length };
    const slice = bytes.subarray(parsed.start, parsed.end + 1);
    return {
      status: 206,
      body: slice,
      contentLength: slice.length,
      contentRange: `bytes ${parsed.start}-${parsed.end}/${bytes.length}`,
    };
  }

  try {
    const result = await get(blobPath(code, kind, filename), {
      access: "private",
      useCache: false,
      headers: range ? { Range: range } : undefined,
    });
    if (!result || result.statusCode !== 200 || !result.stream) return { status: 404 };
    const contentRange = result.headers.get("content-range") ?? undefined;
    const lengthHeader = result.headers.get("content-length");
    if (contentRange) {
      // iPhone Safari only plays a video when each piece is a fixed-length 206 response.
      const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
      return { status: 206, body: bytes, contentLength: bytes.length, contentRange };
    }
    return {
      status: 200,
      body: result.stream,
      contentLength: lengthHeader ? Number(lengthHeader) : result.blob.size,
    };
  } catch (error) {
    if (!(range && error instanceof BlobError && error.message.includes("416"))) throw error;
    let totalSize = 0;
    try {
      totalSize = (await head(blobPath(code, kind, filename))).size;
    } catch (headError) {
      if (!(headError instanceof BlobNotFoundError)) throw headError;
    }
    return { status: 416, totalSize };
  }
}

export async function readGalleryFile(
  code: string,
  kind: GalleryMediaKind,
  filename: string,
): Promise<Buffer | null> {
  if (!galleryUsesBlob()) {
    const filePath = path.join(DISK_ROOT, code, kind, filename);
    if (!existsSync(filePath)) return null;
    return readFile(filePath);
  }

  const result = await get(blobPath(code, kind, filename), { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

export async function writeGalleryFile(
  code: string,
  kind: GalleryMediaKind,
  filename: string,
  bytes: Buffer,
): Promise<void> {
  if (!galleryUsesBlob()) {
    const directory = path.join(DISK_ROOT, code, kind);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, filename), bytes);
    return;
  }

  await put(blobPath(code, kind, filename), bytes, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: contentType(filename),
    multipart: bytes.length > 4 * 1024 * 1024,
  });
}

export async function removeGalleryFile(
  code: string,
  kind: GalleryMediaKind,
  filename: string,
): Promise<void> {
  if (!galleryUsesBlob()) {
    await unlink(path.join(DISK_ROOT, code, kind, filename));
    return;
  }

  await del(blobPath(code, kind, filename));
}

export async function removeEventFiles(code: string): Promise<void> {
  if (!galleryUsesBlob()) {
    const directory = path.join(DISK_ROOT, code);
    if (existsSync(directory)) await rm(directory, { recursive: true, force: true });
    return;
  }

  const pathnames = await listBlobPathnames(`${blobPath(code)}/`);
  for (let index = 0; index < pathnames.length; index += 100) {
    await del(pathnames.slice(index, index + 100));
  }
}

export async function ensureEventFolders(code: string): Promise<void> {
  if (galleryUsesBlob()) return;
  for (const kind of GALLERY_MEDIA_KINDS) {
    await mkdir(path.join(DISK_ROOT, code, kind.id), { recursive: true });
  }
}
