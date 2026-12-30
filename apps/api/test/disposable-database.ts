export function disposableDatabaseUrl(): URL {
  if (process.env.STREAMVAULT_DISPOSABLE_TEST_DB !== "1") {
    throw new Error("Run database end-to-end tests through pnpm test with disposable PostgreSQL");
  }
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("Disposable test DATABASE_URL is missing");
  const url = new URL(value);
  if (!["127.0.0.1", "localhost", "::1"].includes(url.hostname)) {
    throw new Error("Database end-to-end tests require a loopback PostgreSQL server");
  }
  return url;
}
