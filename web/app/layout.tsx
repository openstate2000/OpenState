import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import "./globals.css";

// Downloaded at build time and served from this site; pages make no request to Google.
const font = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "เปิดรัฐ (OpenState) — งบประมาณแผ่นดิน",
  description: "ข้อมูลงบประมาณรายจ่ายประจำปีของประเทศไทยจากแหล่งทางการ อ่านง่าย ตรวจสอบย้อนกลับได้",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
