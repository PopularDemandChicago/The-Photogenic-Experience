import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { deleteStoredGalleryEvent, updateStoredGalleryEvent } from "@/lib/gallery-events-store";

type EventRouteProps = {
  params: Promise<{ code: string }>;
};

export async function PATCH(request: Request, { params }: EventRouteProps) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { code } = await params;
  let body: { title?: unknown; date?: unknown; accessCode?: unknown; thumbnail?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Could not save those changes." }, { status: 400 });
  }

  let thumbnail: { kind: string; file: string } | null | undefined;
  if ("thumbnail" in body) {
    if (body.thumbnail === null) {
      thumbnail = null;
    } else if (body.thumbnail && typeof body.thumbnail === "object") {
      const record = body.thumbnail as { kind?: unknown; file?: unknown };
      thumbnail = {
        kind: typeof record.kind === "string" ? record.kind : "",
        file: typeof record.file === "string" ? record.file : "",
      };
    } else {
      return NextResponse.json({ error: "Choose a photo for the thumbnail." }, { status: 400 });
    }
  }

  const updated = await updateStoredGalleryEvent(code, {
    title: typeof body.title === "string" ? body.title : undefined,
    date: typeof body.date === "string" ? body.date : undefined,
    accessCode: typeof body.accessCode === "string" ? body.accessCode : undefined,
    thumbnail,
  });
  if (!updated.ok) return NextResponse.json({ error: updated.error }, { status: 400 });
  return NextResponse.json({ event: updated.event });
}

export async function DELETE(_request: Request, { params }: EventRouteProps) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { code } = await params;
  const removed = await deleteStoredGalleryEvent(code);
  if (!removed.ok) return NextResponse.json({ error: removed.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
