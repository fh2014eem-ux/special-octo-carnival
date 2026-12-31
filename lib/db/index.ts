import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import * as schema from "./schema"

function getDatabaseConnectionString() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) return undefined

  try {
    const url = new URL(connectionString)
    const sslMode = url.searchParams.get("sslmode")?.toLowerCase()
    // pg-connection-string currently aliases these modes to verify-full and warns
    // that a future major version will change their semantics. Make the current
    // security behavior explicit instead of relying on the compatibility alias.
    if (sslMode && ["prefer", "require", "verify-ca"].includes(sslMode)) {
      url.searchParams.set("sslmode", "verify-full")
    }
    return url.toString()
  } catch {
    return connectionString
  }
}

export const pool = new Pool({ connectionString: getDatabaseConnectionString() })
export const db = drizzle(pool, { schema })
