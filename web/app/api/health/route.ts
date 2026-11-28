import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

// Liveness for the uptime monitor (Architecture 8, TC-OPS-003). The body never
// carries error details (NFR-003); the server log has them.
export async function GET() {
  try {
    const result = await pool().query("SELECT count(*)::int AS published FROM web.published_version");
    return Response.json({ status: "ok", publishedVersions: result.rows[0].published });
  } catch (error) {
    console.error("health check failed", error);
    return Response.json({ status: "error" }, { status: 503 });
  }
}
