import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE = "tpe_admin";

function accessSecret(): string {
  return process.env.GALLERY_ACCESS_SECRET || process.env.GALLERY_ADMIN_PASSWORD || "tpe-gallery-admin";
}

export function adminPassword(): string | null {
  const value = process.env.GALLERY_ADMIN_PASSWORD?.trim();
  return value || null;
}

function digest(value: string): Buffer {
  return createHmac("sha256", accessSecret()).update(value).digest();
}

export function adminPasswordsMatch(provided: string, expected: string): boolean {
  return timingSafeEqual(digest(provided), digest(expected));
}

export function signAdminSession(): string {
  return createHmac("sha256", accessSecret()).update("gallery-admin").digest("base64url");
}

export function hasAdminSession(token: string | undefined): boolean {
  if (!token || !adminPassword()) return false;
  const expected = signAdminSession();
  const provided = Buffer.from(token);
  const wanted = Buffer.from(expected);
  if (provided.length !== wanted.length) return false;
  return timingSafeEqual(provided, wanted);
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  };
}

export async function requireAdmin(): Promise<NextResponse | null> {
  const jar = await cookies();
  if (!hasAdminSession(jar.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  return null;
}
