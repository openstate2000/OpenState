import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "เปิดรัฐ (OpenState) — งบประมาณแผ่นดิน",
  description: "ข้อมูลงบประมาณรายจ่ายประจำปีของประเทศไทยจากแหล่งทางการ อ่านง่าย ตรวจสอบย้อนกลับได้",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
