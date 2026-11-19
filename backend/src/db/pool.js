import pg from "pg";
import { config } from "../config.js";

const { Pool } = pg;

export function createPool(databaseUrl = config.databaseUrl) {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL nao configurada.");
  }

  return new Pool({
    connectionString: databaseUrl,
    ssl: process.env.PGSSLMODE === "require" ? { rejectUnauthorized: false } : undefined
  });
}
