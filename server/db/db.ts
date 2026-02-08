import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import dotenv from "dotenv";

// Load environment variables from .env file (override system env)
dotenv.config({ override: true });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is not set");
}

// Create postgres client with connection pooling for better performance
const client = postgres(process.env.DATABASE_URL, {
  max: 20,              // Maximum number of connections in the pool
  min: 2,               // Minimum number of connections to keep ready
  idle_timeout: 30,     // Close idle connections after 30 seconds
  connect_timeout: 10,  // Timeout for establishing new connections (seconds)
  max_lifetime: 60 * 30, // Close connections after 30 minutes (seconds)
});

// Create drizzle instance with schema
export const db = drizzle(client, { schema });

// Export postgres client for transactions
export { client as sqlClient };

export type Database = typeof db;
export { schema };
