import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getClientGallery, listGalleryCodes, listKindFiles, toClientGalleryView } from "@/lib/client-galleries";
import {
  createStoredGalleryEvent,
  readGalleryEvents,
  reorderStoredGalleryEvents,
  sortStoredGalleryEventsByDate,
} from "@/lib/gallery-events-store";
import { GALLERY_MEDIA_KINDS, normalizeGalleryCode, orderEvents } from "@/lib/gallery-code";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const stored = await readGalleryEvents();
  const codes = await listGalleryCodes();
  const events = [];
  for (const code of codes) {
    const gallery = await getClientGallery(code);
    if (!gallery) continue;
    const meta = stored.find((event) => event.code === code);
    const editable = Boolean(meta);
    const published = (await toClientGalleryView(gallery, true)).photos;
    const files = Object.fromEntries(
      await Promise.all(
        GALLERY_MEDIA_KINDS.map(async (kind) => [
          kind.id,
          editable
            ? await listKindFiles(code, kind.id)
            : published.filter((photo) => photo.kind === kind.id).map((photo) => photo.downloadName),
        ]),
      ),
    );
    events.push({
      code: gallery.code,
      title: gallery.title,
      dateLabel: gallery.dateLabel,
      date: meta?.date,
      position: meta?.position,
      accessCode: meta?.accessCode,
      thumbnail: meta?.thumbnail,
      editable,
      files,
    });
  }

  return NextResponse.json({ events: orderEvents(events) });
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: { codes?: unknown; sort?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Could not save that order." }, { status: 400 });
  }

  if (body.sort === "date") {
    await sortStoredGalleryEventsByDate();
    return NextResponse.json({ ok: true });
  }

  if (!Array.isArray(body.codes) || body.codes.some((code) => typeof code !== "string")) {
    return NextResponse.json({ error: "Could not save that order." }, { status: 400 });
  }

  const reordered = await reorderStoredGalleryEvents(body.codes);
  if (!reordered.ok) return NextResponse.json({ error: reordered.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: { title?: unknown; date?: unknown; accessCode?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter an event name." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title : "";
  const date = typeof body.date === "string" ? body.date : undefined;
  const accessCode = typeof body.accessCode === "string" ? body.accessCode : undefined;
  const code = normalizeGalleryCode(title);
  const existing = code ? await getClientGallery(code) : null;
  if (existing && !(await readGalleryEvents()).some((event) => event.code === code)) {
    return NextResponse.json({ error: "That name is already used." }, { status: 409 });
  }

  const created = await createStoredGalleryEvent({ title, date, accessCode });
  if (!created.ok) return NextResponse.json({ error: created.error }, { status: 400 });
  return NextResponse.json({ event: created.event });
}
