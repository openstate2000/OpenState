import Link from "next/link";

import type { Glossary } from "@/lib/data";

/**
 * A glossary term with its plain-language explanation (FR-009).
 *
 * A <button> with the native popover attribute: it may sit inside a sentence,
 * heading or table cell (phrasing content, unlike <details>, which caused
 * invalid nesting inside <p> and <h1>), and it opens by click, tap and
 * keyboard and closes with Esc or a click elsewhere, with no script
 * (TC-WEB-010). Unreviewed terms are not in the glossary, so they render as
 * plain text.
 */
export function Term({ id, glossary, children }: { id: string; glossary: Glossary; children: React.ReactNode }) {
  const term = glossary.get(id);
  if (!term) {
    return <>{children}</>;
  }
  const popoverId = `term-${id.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  return (
    <span className="term">
      <button type="button" className="term-trigger" popoverTarget={popoverId}>
        {children}
        <span className="term-mark" aria-hidden="true">
          ?
        </span>
        <span className="visually-hidden"> (คำอธิบาย)</span>
      </button>
      <span id={popoverId} popover="auto" className="term-popover">
        <strong className="term-title">{term.termTh}</strong>
        <span className="term-text">{term.explanation}</span>
        <Link href={`/glossary#${encodeURIComponent(term.termId)}`}>ที่มาและคำอื่น ๆ</Link>
      </span>
    </span>
  );
}
