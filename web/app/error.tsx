"use client";

// Generic message only: no stack trace, SQL or connection details (NFR-003).
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page">
      <h1>ขออภัย ระบบขัดข้องชั่วคราว</h1>
      <p>ไม่สามารถแสดงข้อมูลได้ในขณะนี้ กรุณาลองใหม่อีกครั้งภายหลัง</p>
      <p>
        <button type="button" onClick={reset}>
          ลองอีกครั้ง
        </button>
      </p>
    </main>
  );
}
