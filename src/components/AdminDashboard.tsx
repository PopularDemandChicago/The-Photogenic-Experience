"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  GALLERY_KIND_EXTENSIONS,
  GALLERY_MEDIA_KINDS,
  GALLERY_TABS,
  galleryTabById,
  type GalleryMediaKind,
  type GalleryTabId,
} from "@/lib/gallery-code";
import { galleryBrowsePath } from "@/lib/gallery-host";

type AdminEvent = {
  code: string;
  title: string;
  dateLabel?: string;
  date?: string;
  accessCode?: string;
  thumbnail?: GalleryThumbnailChoice;
  editable: boolean;
  files: Record<GalleryMediaKind, string[]>;
};

type GalleryVisibility = "public" | "password";

type GalleryThumbnailChoice = {
  kind: GalleryMediaKind;
  file: string;
};

const STILL_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif"];

function uploadsByDate(events: AdminEvent[]): { key: string; label: string; events: AdminEvent[] }[] {
  const groups: { key: string; dateKey: string; label: string; events: AdminEvent[] }[] = [];
  for (const event of events) {
    const dateKey = event.date || "undated";
    const label = event.dateLabel || "No date";
    const current = groups[groups.length - 1];
    if (current?.dateKey === dateKey) current.events.push(event);
    else groups.push({ key: `${dateKey}-${groups.length}`, dateKey, label, events: [event] });
  }
  return groups;
}

function isStillImage(filename: string): boolean {
  const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  return STILL_EXTENSIONS.includes(extension);
}

function filePreviewUrl(code: string, kind: GalleryMediaKind, file: string): string {
  return `/api/gallery/${code}/${kind}/${encodeURIComponent(file)}`;
}

function DateField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      id={id}
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onClick={(event) => {
        const input = event.currentTarget;
        if (typeof input.showPicker !== "function") return;
        try {
          input.showPicker();
        } catch {
          // The calendar is already open.
        }
      }}
      className="luxury-input gallery-date"
    />
  );
}

export default function AdminDashboard({ initialAuthed }: { initialAuthed: boolean }) {
  const [authed, setAuthed] = useState(initialAuthed);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [loading, setLoading] = useState(initialAuthed);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [tabId, setTabId] = useState<GalleryTabId>("photos");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [createVisibility, setCreateVisibility] = useState<GalleryVisibility>("public");
  const [createPassword, setCreatePassword] = useState("");
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);
  const [visibility, setVisibility] = useState<GalleryVisibility>("public");
  const [galleryPassword, setGalleryPassword] = useState("");
  const [accessError, setAccessError] = useState("");
  const [savingAccess, setSavingAccess] = useState(false);
  const [eventDate, setEventDate] = useState("");
  const [dateError, setDateError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);
  const [savingCover, setSavingCover] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [host, setHost] = useState("");

  const selected = events.find((event) => event.code === selectedCode) ?? null;

  const loadEvents = useCallback(async () => {
    const response = await fetch("/api/admin/events");
    if (response.status === 401) {
      setAuthed(false);
      return;
    }
    const payload = (await response.json()) as { events?: AdminEvent[]; error?: string };
    if (!response.ok) {
      setFormError(payload.error || "Could not load events.");
      return;
    }
    setEvents(payload.events ?? []);
    setSelectedCode((current) => current ?? payload.events?.[0]?.code ?? null);
  }, []);

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  useEffect(() => {
    if (!selected) return;
    setVisibility(selected.accessCode ? "password" : "public");
    setGalleryPassword(selected.accessCode ?? "");
    setEventDate(selected.date ?? "");
    setAccessError("");
    setDateError("");
  }, [selected?.code, selected?.accessCode, selected?.date]);

  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    loadEvents().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [authed, loadEvents]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setAuthError("");
    setSigningIn(true);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setAuthError(payload?.error || "That password doesn’t match.");
        return;
      }
      setPassword("");
      setAuthed(true);
      setLoading(true);
    } finally {
      setSigningIn(false);
    }
  }

  async function saveOrder(body: { codes?: string[]; sort?: "date" }) {
    setOrdering(true);
    setFormError("");
    try {
      const response = await fetch("/api/admin/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setFormError(payload?.error || "Could not save that order.");
        return;
      }
      await loadEvents();
    } finally {
      setOrdering(false);
    }
  }

  async function moveEvent(code: string, direction: -1 | 1) {
    const index = events.findIndex((event) => event.code === code);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= events.length) return;
    const next = [...events];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    await saveOrder({ codes: next.filter((event) => event.editable).map((event) => event.code) });
  }

  async function signOut() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthed(false);
    setEvents([]);
    setSelectedCode(null);
  }

  async function createEvent(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setCreating(true);
    try {
      if (createVisibility === "password" && createPassword.trim().length < 4) {
        setFormError("Use at least 4 characters for the password.");
        return;
      }
      const response = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          date,
          accessCode: createVisibility === "password" ? createPassword : "",
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        event?: { code: string };
      } | null;
      if (!response.ok || !payload?.event) {
        setFormError(payload?.error || "Could not create that event.");
        return;
      }
      setTitle("");
      setDate("");
      setCreateVisibility("public");
      setCreatePassword("");
      setSelectedCode(payload.event.code);
      await loadEvents();
    } finally {
      setCreating(false);
    }
  }

  async function uploadFiles(fileList: FileList | File[]) {
    if (!selected?.editable) return;
    const uploadKind = galleryTabById(tabId).uploadKind;
    setUploadError("");
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        const body = new FormData();
        body.set("kind", uploadKind);
        body.set("file", file);
        const response = await fetch(`/api/admin/events/${selected.code}/files`, {
          method: "POST",
          body,
        });
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) {
          setUploadError(payload?.error || `Could not upload ${file.name}.`);
          break;
        }
      }
      await loadEvents();
    } finally {
      setUploading(false);
    }
  }

  async function removeFile(fileKind: GalleryMediaKind, filename: string) {
    if (!selected) return;
    setUploadError("");
    const response = await fetch(
      `/api/admin/events/${selected.code}/files?kind=${encodeURIComponent(fileKind)}&file=${encodeURIComponent(filename)}`,
      { method: "DELETE" },
    );
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      setUploadError(payload?.error || "Could not remove that file.");
      return;
    }
    await loadEvents();
  }

  async function saveAccess() {
    if (!selected?.editable) return;
    setAccessError("");
    if (visibility === "password" && galleryPassword.trim().length < 4) {
      setAccessError("Use at least 4 characters for the password.");
      return;
    }
    setSavingAccess(true);
    try {
      const response = await fetch(`/api/admin/events/${selected.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessCode: visibility === "password" ? galleryPassword : "",
        }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setAccessError(payload?.error || "Could not save that setting.");
        return;
      }
      await loadEvents();
    } finally {
      setSavingAccess(false);
    }
  }

  function startEdit(event: AdminEvent) {
    setSelectedCode(event.code);
    setEditTitle(event.title);
    setEventDate(event.date ?? "");
    setDateError("");
    setUploadError("");
    setEditing(true);
  }

  async function saveEventDetails(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (!selected?.editable || savingEvent) return;
    const nextTitle = editTitle.trim();
    if (!nextTitle) {
      setDateError("Enter an event name.");
      return;
    }
    setDateError("");
    setSavingEvent(true);
    try {
      const response = await fetch(`/api/admin/events/${selected.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: nextTitle, date: eventDate }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setDateError(payload?.error || "Could not save that event.");
        return;
      }
      setEditing(false);
      await loadEvents();
    } finally {
      setSavingEvent(false);
    }
  }

  async function chooseThumbnail(choice: GalleryThumbnailChoice) {
    if (!selected?.editable || savingCover) return;
    setUploadError("");
    setSavingCover(true);
    try {
      const response = await fetch(`/api/admin/events/${selected.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thumbnail: choice }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setUploadError(payload?.error || "Could not save that thumbnail.");
        return;
      }
      await loadEvents();
    } finally {
      setSavingCover(false);
    }
  }

  async function removeGallery(event: AdminEvent) {
    if (!event.editable) return;
    if (!window.confirm(`Delete ${event.title} and its pictures?`)) return;
    const response = await fetch(`/api/admin/events/${event.code}`, { method: "DELETE" });
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      setUploadError(payload?.error || "Could not delete that gallery.");
      return;
    }
    if (selectedCode === event.code) setSelectedCode(null);
    await loadEvents();
  }

  if (!authed) {
    return (
      <section className="mx-auto max-w-md">
        <p className="section-eyebrow">Private</p>
        <h1 className="luxury-heading mb-4 text-4xl md:text-5xl">Sign in</h1>
        <p className="body-copy mb-8">
          This page is only for adding events and pictures. Guests never see it.
        </p>
        <form onSubmit={signIn} className="text-left">
          <label htmlFor="admin-password" className="luxury-label">
            Password
          </label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="luxury-input"
            autoComplete="current-password"
          />
          {authError ? (
            <p className="mt-3 text-sm text-red-300" role="alert">
              {authError}
            </p>
          ) : null}
          <button type="submit" className="btn-primary mt-6 w-full" disabled={signingIn}>
            {signingIn ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    );
  }

  const activeTab = galleryTabById(tabId);
  const files = activeTab.kinds
    .flatMap((fileKind) => (selected?.files[fileKind] ?? []).map((file) => ({ kind: fileKind, file })))
    .sort((a, b) => {
      const stamp = (name: string) => {
        const match = /^(\d+)/.exec(name);
        return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
      };
      const diff = stamp(a.file) - stamp(b.file);
      return diff || a.file.localeCompare(b.file, undefined, { numeric: true });
    });
  const accept = [
    ...new Set(activeTab.kinds.flatMap((fileKind) => GALLERY_KIND_EXTENSIONS[fileKind])),
  ].join(",");

  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[320px_1fr]">
      <section>
        <div className="mb-8 flex items-center justify-between gap-4">
          <h1 className="font-display text-3xl font-light text-white">Events</h1>
          <button type="button" onClick={signOut} className="text-[10px] uppercase tracking-[0.2em] text-luxury-chrome hover:text-white">
            Sign out
          </button>
        </div>
        <form onSubmit={createEvent} className="mb-8">
          <label htmlFor="event-title" className="luxury-label">
            New event
          </label>
          <input
            id="event-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Event name"
            className="luxury-input"
          />
          <label htmlFor="event-date" className="luxury-label mt-4">
            Date
          </label>
          <DateField id="event-date" value={date} onChange={setDate} />
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setCreateVisibility("public")}
              className={`filter-pill ${
                createVisibility === "public"
                  ? "filter-pill-active border border-white"
                  : "filter-pill-inactive border border-white/20 bg-transparent text-luxury-chrome"
              }`}
            >
              Public
            </button>
            <button
              type="button"
              onClick={() => setCreateVisibility("password")}
              className={`filter-pill ${
                createVisibility === "password"
                  ? "filter-pill-active border border-white"
                  : "filter-pill-inactive border border-white/20 bg-transparent text-luxury-chrome"
              }`}
            >
              Password
            </button>
          </div>
          {createVisibility === "password" ? (
            <>
              <label htmlFor="create-gallery-password" className="luxury-label mt-4">
                Gallery password
              </label>
              <input
                id="create-gallery-password"
                value={createPassword}
                onChange={(event) => setCreatePassword(event.target.value)}
                autoComplete="off"
                className="luxury-input"
              />
            </>
          ) : null}
          {formError ? (
            <p className="mt-3 text-sm text-red-300" role="alert">
              {formError}
            </p>
          ) : null}
          <button type="submit" className="btn-primary mt-4 w-full" disabled={creating}>
            {creating ? "Creating…" : "Create event"}
          </button>
        </form>
        {loading ? <p className="text-sm text-luxury-chrome">Loading events…</p> : null}
        {events.length > 1 ? (
          <button
            type="button"
            onClick={() => void saveOrder({ sort: "date" })}
            disabled={ordering}
            className="mb-4 text-[10px] uppercase tracking-[0.16em] text-luxury-chrome hover:text-white disabled:opacity-50"
          >
            Sort by date
          </button>
        ) : null}
        <div className="space-y-6">
          {uploadsByDate(events).map((group) => (
            <section key={group.key}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-accent-light">
                {group.label}
              </h3>
              <ul className="space-y-2">
                {group.events.map((event) => {
                  const total = GALLERY_MEDIA_KINDS.reduce((sum, item) => sum + event.files[item.id].length, 0);
                  const active = event.code === selectedCode;
                  return (
                    <li
                      key={event.code}
                      className={`flex items-stretch rounded-sm border transition-colors ${
                        active ? "border-accent bg-white/[0.06]" : "border-white/10"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCode(event.code);
                          setUploadError("");
                          setEditing(false);
                        }}
                        className="min-w-0 flex-1 px-4 py-3 text-left"
                      >
                        <span className="block text-sm text-white">{event.title}</span>
                        <span className="mt-1 block text-[10px] uppercase tracking-[0.16em] text-luxury-chrome">
                          {event.accessCode ? "Password" : "Public"} · {total} {total === 1 ? "file" : "files"}
                        </span>
                      </button>
                      {event.editable ? (
                        <div className="flex shrink-0 flex-col justify-center">
                          <button
                            type="button"
                            aria-label={`Move ${event.title} up`}
                            disabled={ordering || events[0]?.code === event.code}
                            onClick={() => void moveEvent(event.code, -1)}
                            className="px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-luxury-chrome hover:text-white disabled:opacity-30"
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${event.title} down`}
                            disabled={ordering || events[events.length - 1]?.code === event.code}
                            onClick={() => void moveEvent(event.code, 1)}
                            className="px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-luxury-chrome hover:text-white disabled:opacity-30"
                          >
                            Down
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(event)}
                            className="px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-luxury-chrome hover:text-white"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeGallery(event)}
                            className="px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-luxury-chrome hover:text-white"
                          >
                            Delete
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </section>

      <section>
        {selected ? (
          <>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="section-eyebrow !justify-start">Upload</p>
                <h2 className="font-display text-4xl font-light text-white">{selected.title}</h2>
                {selected.dateLabel ? (
                  <p className="mt-2 text-[11px] uppercase tracking-[0.22em] text-luxury-chrome">
                    {selected.dateLabel}
                  </p>
                ) : null}
              </div>
              <div className="flex gap-3">
                <a
                  href={galleryBrowsePath(host, selected.code)}
                  className="btn-secondary"
                >
                  View gallery
                </a>
                {selected.editable ? (
                  <button type="button" onClick={() => startEdit(selected)} className="btn-secondary">
                    Edit
                  </button>
                ) : null}
                {selected.editable ? (
                  <button type="button" onClick={() => void removeGallery(selected)} className="btn-secondary">
                    Delete gallery
                  </button>
                ) : null}
              </div>
            </div>

            {selected.editable && editing ? (
              <form onSubmit={saveEventDetails} className="mb-8 rounded-sm border border-white/10 p-4">
                <p className="luxury-label">Edit event</p>
                <label htmlFor="edit-event-title" className="luxury-label mt-4">
                  Event name
                </label>
                <input
                  id="edit-event-title"
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  className="luxury-input"
                />
                <label htmlFor="edit-event-date" className="luxury-label mt-4">
                  Date
                </label>
                <DateField id="edit-event-date" value={eventDate} onChange={setEventDate} />
                <p className="mt-3 text-sm text-luxury-chrome">The gallery link stays the same.</p>
                {dateError ? (
                  <p className="mt-3 text-sm text-red-300" role="alert">
                    {dateError}
                  </p>
                ) : null}
                <div className="mt-4 flex gap-3">
                  <button type="submit" className="btn-primary" disabled={savingEvent}>
                    {savingEvent ? "Saving…" : "Save"}
                  </button>
                  <button type="button" onClick={() => setEditing(false)} className="btn-secondary">
                    Cancel
                  </button>
                </div>
              </form>
            ) : null}

            {selected.editable ? (
              <div className="mb-8 rounded-sm border border-white/10 p-4">
                <p className="luxury-label">Who can view this gallery</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility("public")}
                    className={`filter-pill ${
                      visibility === "public"
                        ? "filter-pill-active border border-white"
                        : "filter-pill-inactive border border-white/20 bg-transparent text-luxury-chrome"
                    }`}
                  >
                    Public
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility("password")}
                    className={`filter-pill ${
                      visibility === "password"
                        ? "filter-pill-active border border-white"
                        : "filter-pill-inactive border border-white/20 bg-transparent text-luxury-chrome"
                    }`}
                  >
                    Password
                  </button>
                </div>
                {visibility === "password" ? (
                  <>
                    <label htmlFor="gallery-password" className="luxury-label mt-4">
                      Gallery password
                    </label>
                    <input
                      id="gallery-password"
                      value={galleryPassword}
                      onChange={(event) => setGalleryPassword(event.target.value)}
                      autoComplete="off"
                      className="luxury-input"
                    />
                    <p className="mt-3 text-sm text-luxury-chrome">
                      Guests need this password. The gallery stays off the public list.
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-luxury-chrome">
                    Anyone with the link can view it. It is also listed in CLIENT GALLERIES.
                  </p>
                )}
                {accessError ? (
                  <p className="mt-3 text-sm text-red-300" role="alert">
                    {accessError}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => void saveAccess()}
                  className="btn-primary mt-4"
                  disabled={savingAccess}
                >
                  {savingAccess ? "Saving…" : "Save"}
                </button>
              </div>
            ) : null}

            {selected.editable ? (
              <div className="mb-8">
                <p className="luxury-label">Thumbnail</p>
                {(() => {
                  const covers = GALLERY_MEDIA_KINDS.flatMap((item) =>
                    selected.files[item.id]
                      .filter(isStillImage)
                      .map((file) => ({ kind: item.id, file })),
                  );
                  if (covers.length === 0) {
                    return (
                      <p className="text-sm text-luxury-chrome">
                        Upload a photo, then choose it as the thumbnail.
                      </p>
                    );
                  }
                  return (
                    <div className="grid max-h-72 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
                      {covers.map((cover) => {
                        const active =
                          selected.thumbnail?.kind === cover.kind &&
                          selected.thumbnail.file === cover.file;
                        return (
                          <button
                            key={`${cover.kind}/${cover.file}`}
                            type="button"
                            aria-pressed={active}
                            aria-label={`Use ${cover.file} as the thumbnail`}
                            disabled={savingCover}
                            onClick={() => void chooseThumbnail(cover)}
                            className={`relative aspect-square overflow-hidden rounded-sm border ${
                              active ? "border-white" : "border-white/15 hover:border-white/50"
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/gallery/${selected.code}/${cover.kind}/${encodeURIComponent(cover.file)}`}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                            {active ? (
                              <span className="absolute bottom-1 left-1 rounded-sm bg-luxury-black/80 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.14em] text-white">
                                Cover
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            ) : null}

            <div className="mb-6 flex flex-wrap gap-3">
              {GALLERY_TABS.map((tab) => {
                const count = tab.kinds.reduce((sum, fileKind) => sum + selected.files[fileKind].length, 0);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTabId(tab.id)}
                    style={tab.id === "gifs-boomerangs" ? { textTransform: "none" } : undefined}
                    className={`filter-pill ${
                      tabId === tab.id
                        ? "filter-pill-active border border-white"
                        : "filter-pill-inactive border border-white/20 bg-transparent text-luxury-chrome hover:border-white/50 hover:text-white"
                    }`}
                  >
                    {tab.label} {count}
                  </button>
                );
              })}
            </div>

            <label
              className="mb-6 flex cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed border-white/20 bg-white/[0.03] px-6 py-12 text-center hover:border-accent-light"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (event.dataTransfer.files.length > 0) void uploadFiles(event.dataTransfer.files);
              }}
            >
              <span className="text-sm text-white">
                {uploading
                  ? "Uploading…"
                  : `Drop ${activeTab.id === "photos" ? "photos" : activeTab.label} here`}
              </span>
              <span className="mt-2 text-xs uppercase tracking-[0.16em] text-luxury-chrome">
                {accept} · up to 30 MB each
              </span>
              <input
                type="file"
                accept={accept}
                multiple
                className="sr-only"
                disabled={uploading || !selected.editable}
                onChange={(event) => {
                  if (event.target.files && event.target.files.length > 0) {
                    void uploadFiles(event.target.files);
                    event.target.value = "";
                  }
                }}
              />
            </label>
            {!selected.editable ? (
              <p className="mb-4 text-sm text-luxury-chrome">
                This album is built into the site. Create a new event to upload pictures.
              </p>
            ) : null}
            {uploadError ? (
              <p className="mb-4 text-sm text-red-300" role="alert">
                {uploadError}
              </p>
            ) : null}
            {files.length === 0 ? (
              <p className="text-sm text-luxury-chrome">Nothing in this tab yet.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {files.map((item) => {
                  const src = filePreviewUrl(selected.code, item.kind, item.file);
                  return (
                    <li key={`${item.kind}/${item.file}`} className="min-w-0">
                      <div className="relative aspect-square overflow-hidden rounded-sm border border-white/15 bg-white/[0.04]">
                        {isStillImage(item.file) ? (
                          // Event files are served by the gallery route, which the image optimizer does not use.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <video
                            src={`${src}#t=0.1`}
                            muted
                            playsInline
                            preload="metadata"
                            aria-hidden
                            className="h-full w-full object-cover"
                          />
                        )}
                        {selected.editable ? (
                          <button
                            type="button"
                            onClick={() => void removeFile(item.kind, item.file)}
                            className="absolute right-1.5 top-1.5 rounded-sm bg-black/80 px-2 py-1 text-[10px] uppercase tracking-[0.14em] text-white hover:bg-black"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : (
          <p className="text-luxury-chrome">Create an event to start uploading pictures.</p>
        )}
      </section>
    </div>
  );
}
