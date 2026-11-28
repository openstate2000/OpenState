import Link from "next/link";

import { Header } from "@/components/site";

export default function NotFound() {
  return (
    <main className="page">
      <Header />
      <h1>ไม่พบหน้านี้</h1>
      <p>ลิงก์อาจไม่ถูกต้อง หรือข้อมูลรุ่นนี้ไม่ได้เผยแพร่แล้ว</p>
      <p>
        <Link href="/">กลับไปหน้าภาพรวม</Link>
      </p>
    </main>
  );
}
