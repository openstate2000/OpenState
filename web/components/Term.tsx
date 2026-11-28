import Link from "next/link";

import type { Glossary } from "@/lib/data";

/**
 * A glossary term with its plain-language explanation (FR-009).
 * <details> opens by click, tap and keyboard (Enter/Space) with no script
 * (TC-WEB-010). Unreviewed terms are not in the glossary, so they render as
 * plain text.
 */
export function Term({ id, glossary, children }: { id: string; glossary: Glossary; children: React.ReactNode }) {
  const term = glossary.get(id);
  if (!term) {
    return <>{children}</>;
  }
  return (
    <details className="term">
      <summary>
        {children}
        <span className="term-mark" aria-hidden="true">?</span>
        <span className="visually-hidden"> (คำอธิบาย)</span>
      </summary>
      <span className="term-body">
        {term.explanation}{" "}
        <Link href={`/glossary#${encodeURIComponent(term.termId)}`}>ที่มา</Link>
      </span>
    </details>
  );
}
