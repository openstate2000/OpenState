import type { Metadata } from "next";

import { Header, UnavailableView } from "@/components/site";
import { getGlossary } from "@/lib/data";
import { load, UNAVAILABLE } from "@/lib/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "คำอธิบายศัพท์ — เปิดรัฐ (OpenState)" };

export default async function GlossaryPage() {
  const glossary = await load(getGlossary);
  if (glossary === UNAVAILABLE) {
    return <UnavailableView />;
  }
  const terms = [...glossary.values()].sort((a, b) => a.termTh.localeCompare(b.termTh, "th"));
  return (
    <main className="page">
      <Header />
      <h1>คำอธิบายศัพท์</h1>
      <p className="explain">
        คำอธิบายเขียนด้วยภาษาที่เข้าใจง่าย โดยยึดความหมายตามกฎหมายและเอกสารทางการ ทุกคำมีแหล่งอ้างอิงให้ตรวจสอบได้
        และแสดงเฉพาะคำที่ผ่านการตรวจทานแล้ว
      </p>
      {terms.length === 0 ? (
        <p>คำอธิบายศัพท์อยู่ระหว่างการตรวจทาน</p>
      ) : (
        <dl className="glossary">
          {terms.map((term) => (
            <div key={term.termId} id={term.termId}>
              <dt>{term.termTh}</dt>
              <dd>
                {term.explanation}
                <span className="exact">
                  ที่มา:{" "}
                  {term.referenceUrl ? (
                    <a href={term.referenceUrl} rel="noopener noreferrer">
                      {term.referenceNote ?? term.referenceUrl}
                    </a>
                  ) : (
                    term.referenceNote
                  )}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </main>
  );
}
