import type { Metadata } from "next";
import { cookies } from "next/headers";
import AdminDashboard from "@/components/AdminDashboard";
import { ADMIN_COOKIE, hasAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CLIENT GALLERIES",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const jar = await cookies();
  const authed = hasAdminSession(jar.get(ADMIN_COOKIE)?.value);

  return (
    <div className="min-h-screen bg-luxury-black">
      <header className="border-b border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 md:px-10">
          <div className="flex flex-col">
            <span className="font-display text-lg font-light tracking-[0.12em] text-white">
              THE PHOTOGENIC
            </span>
            <span className="text-[10px] uppercase tracking-[0.35em] text-luxury-silver">
              CLIENT GALLERIES
            </span>
          </div>
        </div>
      </header>
      <main className="section-dark px-6 py-12 md:px-10">
        <AdminDashboard initialAuthed={authed} />
      </main>
    </div>
  );
}
