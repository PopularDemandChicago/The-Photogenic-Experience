import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { deleteGalleryUpload, saveGalleryUpload } from "@/lib/gallery-events-store";

type FilesRouteProps = {
  params: Promise<{ code: string }>;
};

export const runtime = "nodejs";

export async function POST(request: Request, { params }: FilesRouteProps) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { code } = await params;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Could not read that upload." }, { status: 400 });
  }

  const kind = form.get("kind");
  const file = form.get("file");
  if (typeof kind !== "string" || !(file instanceof File)) {
    return NextResponse.json({ error: "Choose a file and a tab." }, { status: 400 });
  }

  const saved = await saveGalleryUpload(code, kind, file.name, Buffer.from(await file.arrayBuffer()));
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 400 });
  return NextResponse.json({ ok: true, filename: saved.filename });
}

export async function DELETE(request: Request, { params }: FilesRouteProps) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { code } = await params;
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") ?? "";
  const filename = url.searchParams.get("file") ?? "";
  const removed = await deleteGalleryUpload(code, kind, filename);
  if (!removed.ok) return NextResponse.json({ error: removed.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
