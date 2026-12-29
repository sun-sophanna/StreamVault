import "reflect-metadata";
import "dotenv/config";
import { DataSource } from "typeorm";
import { databaseOptions } from "./database-options";

async function main(): Promise<void> {
  const url = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_MIGRATION_URL or DATABASE_URL is required");
  const database = new DataSource(databaseOptions(url));
  await database.initialize();
  try {
    const migrations = await database.runMigrations();
    process.stdout.write(`Applied ${migrations.length} migration(s)\n`);
  } finally {
    await database.destroy();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : "Migration failed"}\n`,
  );
  process.exitCode = 1;
});
