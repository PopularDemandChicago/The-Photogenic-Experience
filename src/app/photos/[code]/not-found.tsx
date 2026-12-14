import Link from "next/link";
import { headers } from "next/headers";
import { galleryBrowsePath } from "@/lib/gallery-host";

export default async function GalleryNotFound() {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");

  return (
    <section className="section-padding section-dark">
      <div className="mx-auto max-w-xl text-center">
        <p className="section-eyebrow">CLIENT GALLERIES</p>
        <h1 className="luxury-heading mb-6 text-4xl md:text-5xl">
          We couldn&apos;t find that gallery
        </h1>
        <p className="body-copy mx-auto mb-10 max-w-md">
          That link does not match an event. The gallery itself is open — no password.
        </p>
        <Link href={galleryBrowsePath(host)} className="btn-primary">
          CLIENT GALLERIES
        </Link>
      </div>
    </section>
  );
}
