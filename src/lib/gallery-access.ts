import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import type { ClientGalleryRecord } from "@/lib/client-galleries";
import { normalizeGalleryCode } from "@/lib/gallery-code";

export const GALLERY_ACCESS_COOKIE = "tpe_gallery";

function accessSecret(): string {
  return process.env.GALLERY_ACCESS_SECRET || "tpe-gallery-access";
}

function digest(value: string): Buffer {
  return createHmac("sha256", accessSecret()).update(value).digest();
}

export function accessCodesMatch(provided: string, expected: string): boolean {
  return timingSafeEqual(digest(provided), digest(expected));
}

function tokensMatch(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function signGalleryAccess(code: string, accessCode: string): string {
  const normalized = normalizeGalleryCode(code);
  const signature = createHmac("sha256", accessSecret())
    .update(`${normalized}\n${accessCode}`)
    .digest("base64url");
  return `${normalized}.${signature}`;
}

export function hasGalleryAccess(
  token: string | undefined,
  code: string,
  accessCode: string,
): boolean {
  if (!token || !accessCode) return false;
  const expected = signGalleryAccess(code, accessCode);
  return token.split(",").some((part) => tokensMatch(part.trim(), expected));
}

export function mergeGalleryAccess(
  token: string | undefined,
  code: string,
  accessCode: string,
): string {
  const normalized = normalizeGalleryCode(code);
  const next = signGalleryAccess(normalized, accessCode);
  const kept = (token ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith(`${normalized}.`));
  kept.push(next);
  return kept.join(",");
}

export function galleryIsUnlocked(
  token: string | undefined,
  gallery: Pick<ClientGalleryRecord, "code" | "accessCode">,
): boolean {
  if (!gallery.accessCode) return true;
  return hasGalleryAccess(token, gallery.code, gallery.accessCode);
}
