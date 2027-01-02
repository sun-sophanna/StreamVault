import { neon } from "@neondatabase/serverless";
import type { PersonalBindings } from "./types";

export type DbParam = string | number | boolean | null;

export async function rows<T>(env: PersonalBindings, statement: string, params: DbParam[] = []): Promise<T[]> {
  const sql = neon(env.DATABASE_URL);
  const result = await sql.query(statement, params);
  return result as T[];
}
