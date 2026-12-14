import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getClientGallery } from "@/lib/client-galleries";
import {
  GALLERY_ACCESS_COOKIE,
  accessCodesMatch,
  mergeGalleryAccess,
} from "@/lib/gallery-access";
import { normalizeGalleryCode } from "@/lib/gallery-code";

export async function POST(request: Request) {
  let body: { code?: unknown; accessCode?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter the gallery password." }, { status: 400 });
  }

  const code = normalizeGalleryCode(typeof body.code === "string" ? body.code : "");
  const accessCode = typeof body.accessCode === "string" ? body.accessCode.trim() : "";
  const gallery = await getClientGallery(code);

  if (!gallery?.accessCode) {
    return NextResponse.json({ error: "This gallery is public." }, { status: 400 });
  }

  if (!accessCode || !accessCodesMatch(accessCode, gallery.accessCode.trim())) {
    return NextResponse.json({ error: "That password doesn’t match." }, { status: 401 });
  }

  const cookieStore = await cookies();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    GALLERY_ACCESS_COOKIE,
    mergeGalleryAccess(
      cookieStore.get(GALLERY_ACCESS_COOKIE)?.value,
      gallery.code,
      gallery.accessCode.trim(),
    ),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    },
  );
  return response;
}
