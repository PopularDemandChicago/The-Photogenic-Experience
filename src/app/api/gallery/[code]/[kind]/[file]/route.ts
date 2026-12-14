import path from "path";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, hasAdminSession } from "@/lib/admin-auth";
import { getClientGallery } from "@/lib/client-galleries";
import { GALLERY_ACCESS_COOKIE, galleryIsUnlocked } from "@/lib/gallery-access";
import { isGalleryMediaKind, normalizeGalleryCode } from "@/lib/gallery-code";
import { readGalleryFile } from "@/lib/gallery-storage";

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

  const gallery = await getClientGallery(normalized);
  if (!gallery) return new Response("Not found", { status: 404 });

  const cookieStore = await cookies();
  const admin = hasAdminSession(cookieStore.get(ADMIN_COOKIE)?.value);
  if (!admin && !galleryIsUnlocked(cookieStore.get(GALLERY_ACCESS_COOKIE)?.value, gallery)) {
    return new Response("This gallery is private.", { status: 401 });
  }

  const bytes = await readGalleryFile(normalized, kind, filename);
  if (!bytes) return new Response("Not found", { status: 404 });

  const extension = path.extname(filename).toLowerCase();
  const download = new URL(request.url).searchParams.get("download") === "1";
  const disposition = download ? "attachment" : "inline";

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": CONTENT_TYPES[extension] || "application/octet-stream",
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
