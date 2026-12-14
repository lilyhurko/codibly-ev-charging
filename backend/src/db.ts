import "dotenv/config"
import pg from "pg"

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error("Brak DATABASE_URL w konfiguracji backendu.")
}

export const pool = new pg.Pool({ connectionString })