import path from "path";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, hasAdminSession } from "@/lib/admin-auth";
import { GALLERY_ACCESS_COOKIE, galleryIsUnlocked } from "@/lib/gallery-access";
import { isGalleryMediaKind, normalizeGalleryCode } from "@/lib/gallery-code";
import { readGalleryEvents } from "@/lib/gallery-events-store";
import { openGalleryFile } from "@/lib/gallery-storage";

export const runtime = "nodejs";

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

type GalleryFileRouteProps = {
  params: Promise<{ code: string; kind: string; file: string }>;
};

function safeFileName(file: string): string | null {
  let decoded = file;
  try {
    decoded = decodeURIComponent(file);
  } catch {
    return null;
  }
  if (decoded !== path.basename(decoded)) return null;
  if (!/^[\w.-]+$/.test(decoded)) return null;
  return decoded;
}

export async function GET(request: Request, { params }: GalleryFileRouteProps) {
  const { code, kind, file } = await params;
  const filename = safeFileName(file);
  const normalized = normalizeGalleryCode(code);
  if (!filename || !normalized || !isGalleryMediaKind(kind)) {
    return new Response("Not found", { status: 404 });
  }

  const event = (await readGalleryEvents()).find((item) => item.code === normalized);
  if (!event) return new Response("Not found", { status: 404 });

  if (event.accessCode) {
    const cookieStore = await cookies();
    const admin = hasAdminSession(cookieStore.get(ADMIN_COOKIE)?.value);
    const unlocked = galleryIsUnlocked(cookieStore.get(GALLERY_ACCESS_COOKIE)?.value, {
      code: normalized,
      accessCode: event.accessCode,
    });
    if (!admin && !unlocked) return new Response("This gallery is private.", { status: 401 });
  }

  const extension = path.extname(filename).toLowerCase();
  const download = new URL(request.url).searchParams.get("download") === "1";
  const range = download ? null : request.headers.get("range");
  const opened = await openGalleryFile(normalized, kind, filename, range);
  if (opened.status === 404) return new Response("Not found", { status: 404 });
  if (opened.status === 416) {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${opened.totalSize}`,
        "Accept-Ranges": "bytes",
      },
    });
  }

  const disposition = download ? "attachment" : "inline";
  const headers: Record<string, string> = {
    "Content-Type": CONTENT_TYPES[extension] || "application/octet-stream",
    "Content-Disposition": `${disposition}; filename="${filename}"`,
    "Accept-Ranges": "bytes",
    "Cache-Control": event.accessCode ? "private, max-age=3600" : "public, max-age=86400, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (Number.isFinite(opened.contentLength) && opened.contentLength > 0) {
    headers["Content-Length"] = String(opened.contentLength);
  }
  if (opened.contentRange) headers["Content-Range"] = opened.contentRange;

  return new Response(opened.body as BodyInit, { status: opened.status, headers });
}
