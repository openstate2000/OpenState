import { Pool, types } from "pg";

// Keep NUMERIC as a string; amounts are converted to BigInt in lib/format.ts.
types.setTypeParser(types.builtins.NUMERIC, (value) => value);
// DATE columns stay as "YYYY-MM-DD" strings instead of local-time Date objects.
types.setTypeParser(types.builtins.DATE, (value) => value);

declare global {
  // Reused across hot reloads in development.
  var openstatePool: Pool | undefined;
  var openstateAdminPool: Pool | undefined;
}

export function pool(): Pool {
  const connectionString = process.env.WEB_DATABASE_URL;
  if (!connectionString) {
    throw new Error("WEB_DATABASE_URL is not set");
  }
  // Serverless instances (Vercel) each hold their own pool: keep it small (PG_POOL_MAX=1).
  globalThis.openstatePool ??= new Pool({ connectionString, max: Number(process.env.PG_POOL_MAX ?? 5) });
  return globalThis.openstatePool;
}

/** True only on the admin instance, which listens on 127.0.0.1 and is reached through SSH. */
export function isAdminMode(): boolean {
  return process.env.ADMIN_MODE === "1";
}

/** Read-only pool for the admin dashboard (role admin_ro); never configured on the public instance. */
export function adminPool(): Pool {
  const connectionString = process.env.ADMIN_DATABASE_URL;
  if (!isAdminMode() || !connectionString) {
    throw new Error("admin database access is not enabled on this instance");
  }
  globalThis.openstateAdminPool ??= new Pool({ connectionString, max: 2 });
  return globalThis.openstateAdminPool;
}
