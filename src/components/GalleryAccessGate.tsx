"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type GalleryAccessGateProps = {
  code: string;
  title: string;
  dateLabel?: string;
  venue?: string;
};

export default function GalleryAccessGate({
  code,
  title,
  dateLabel,
  venue,
}: GalleryAccessGateProps) {
  const router = useRouter();
  const [accessCode, setAccessCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/gallery/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, accessCode }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        setError(payload?.error || "That password doesn’t match.");
        return;
      }

      router.refresh();
    } catch {
      setError("We couldn’t check that code. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="section-padding section-dark">
      <div className="mx-auto max-w-xl text-center">
        <p className="section-eyebrow">Private gallery</p>
        <h1 className="luxury-heading mb-4 text-4xl md:text-6xl">{title}</h1>
        {dateLabel || venue ? (
          <p className="mb-6 text-[11px] font-semibold uppercase tracking-[0.28em] text-luxury-chrome">
            {[dateLabel, venue].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        <p className="body-copy mx-auto mb-10 max-w-md">
          This gallery is private. Enter the password that came with your event link.
        </p>
        <form onSubmit={onSubmit} className="mx-auto w-full max-w-md text-left">
          <label htmlFor="access-code" className="luxury-label">
            Password
          </label>
          <input
            id="access-code"
            name="accessCode"
            value={accessCode}
            onChange={(event) => setAccessCode(event.target.value)}
            autoComplete="off"
            className="luxury-input"
          />
          {error ? (
            <p className="mt-3 text-sm text-red-300" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn-primary mt-6 w-full" disabled={loading}>
            {loading ? "Checking…" : "Open gallery"}
          </button>
        </form>
      </div>
    </section>
  );
}
