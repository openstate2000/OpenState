import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DetailView } from "@/components/DetailView";
import { UnavailableView } from "@/components/site";
import { getGlossary, getNodePage } from "@/lib/data";
import { load, UNAVAILABLE } from "@/lib/load";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ year: string; pathKey: string }>;
  searchParams: Promise<{ after?: string | string[] }>;
}

// Reject anything that is not a well-formed key before it reaches SQL (TC-SEC-006).
async function parse({ params, searchParams }: Props) {
  const { year, pathKey } = await params;
  const { after } = await searchParams;
  if (!/^\d{4}$/.test(year) || !/^[0-9a-f]{64}$/.test(pathKey)) {
    return null;
  }
  if (after !== undefined && (typeof after !== "string" || !/^\d{1,9}$/.test(after))) {
    return null;
  }
  return { year: Number(year), pathKey, after: after === undefined ? null : Number(after) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const input = await parse(props);
  const found = input ? await load(() => getNodePage(input.year, input.pathKey, null)) : null;
  const page = found === UNAVAILABLE ? null : found;
  return { title: page ? `${page.node.name} — เปิดรัฐ (OpenState)` : "ไม่พบหน้านี้ — เปิดรัฐ (OpenState)" };
}

export default async function BudgetNodePage(props: Props) {
  const input = await parse(props);
  if (!input) {
    notFound();
  }
  const loaded = await load(() => Promise.all([getNodePage(input.year, input.pathKey, input.after), getGlossary()]));
  if (loaded === UNAVAILABLE) {
    return <UnavailableView />;
  }
  const [page, glossary] = loaded;
  if (!page) {
    notFound();
  }
  return <DetailView page={page} glossary={glossary} />;
}
