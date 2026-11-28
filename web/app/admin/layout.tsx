import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdminMode } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ผู้ดูแลระบบ — เปิดรัฐ (OpenState)",
  robots: { index: false, follow: false },
};

// The public instance answers 404 for every /admin URL. The admin instance is
// bound to 127.0.0.1 on the server and reached through an SSH tunnel, so SSH
// keys are the authentication (FR-022, Architecture OI-006).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!isAdminMode()) {
    notFound();
  }
  return (
    <main className="page admin">
      <header className="site-header">
        <p className="brand">
          <Link href="/admin">เปิดรัฐ · ผู้ดูแลระบบ</Link>
        </p>
        <p className="tagline">อ่านอย่างเดียว การนำเข้าและเผยแพร่ทำด้วยคำสั่ง openstate-importer</p>
      </header>
      {children}
    </main>
  );
}
