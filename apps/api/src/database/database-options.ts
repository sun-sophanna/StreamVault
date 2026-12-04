import { join } from "node:path";
import type { DataSourceOptions } from "typeorm";
import { User } from "../users/user.entity";

export function databaseOptions(url: string): DataSourceOptions {
  return {
    type: "postgres",
    url,
    uuidExtension: "pgcrypto",
    installExtensions: false,
    entities: [User],
    migrations: [join(__dirname, "migrations", "*.{ts,js}")],
    migrationsRun: false,
    synchronize: false,
  };
}
