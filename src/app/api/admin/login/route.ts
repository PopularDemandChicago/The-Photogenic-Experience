import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  adminPassword,
  adminPasswordsMatch,
  signAdminSession,
} from "@/lib/admin-auth";

export async function POST(request: Request) {
  const password = adminPassword();
  if (!password) {
    return NextResponse.json(
      { error: "Set GALLERY_ADMIN_PASSWORD in .env.local, then restart the site." },
      { status: 500 },
    );
  }

  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter your password." }, { status: 400 });
  }

  const provided = typeof body.password === "string" ? body.password : "";
  if (!provided || !adminPasswordsMatch(provided, password)) {
    return NextResponse.json({ error: "That password doesn’t match." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE, signAdminSession(), adminCookieOptions());
  return response;
}
