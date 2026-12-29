import "reflect-metadata";
import "dotenv/config";
import { DataSource } from "typeorm";
import { databaseOptions } from "./database-options";

export default new DataSource(
  databaseOptions(process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL ?? ""),
);
