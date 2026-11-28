import { timingSafeEqual } from "node:crypto";

import { revalidateTag } from "next/cache";

import { DATA_TAG } from "@/lib/data";

export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Called by `openstate-importer publish` and `load-glossary` so pages show the
// new data at once (Architecture 5.2). Without a configured secret the
// endpoint does not exist.
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    return new Response("Not Found", { status: 404 });
  }
  if (!authorized(request.headers.get("authorization"), secret)) {
    return Response.json({ revalidated: false }, { status: 401 });
  }
  revalidateTag(DATA_TAG, { expire: 0 });
  return Response.json({ revalidated: true });
}
