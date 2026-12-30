import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import console from "node:console";
import { readdirSync } from "node:fs";
import process from "node:process";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";

const apiDirectory = fileURLToPath(new URL("../", import.meta.url));
const testDirectory = fileURLToPath(new URL("../test/", import.meta.url));
const testFiles = readdirSync(testDirectory)
  .filter((name) => /\.(unit|e2e|integration)-spec\.ts$/.test(name))
  .map((name) => `test/${name}`);
const password = randomBytes(24).toString("hex");
let containerId;
let testProcess;

function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8", env: { ...process.env, POSTGRES_PASSWORD: password } }).trim();
}

function stopDatabase() {
  if (!containerId) return;
  try { docker("stop", "-t", "1", containerId); } catch { /* container may already be stopped */ }
  containerId = undefined;
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    testProcess?.kill(signal);
    stopDatabase();
    process.exit(signal === "SIGINT" ? 130 : 143);
  });
}

try {
  containerId = docker(
    "run", "--rm", "-d", "--name", `streamvault-test-${randomBytes(6).toString("hex")}`,
    "-e", "POSTGRES_PASSWORD", "-e", "POSTGRES_USER=streamvault_test",
    "-e", "POSTGRES_DB=postgres", "-p", "127.0.0.1::5432", "postgres:18",
  );
  const port = docker("port", containerId, "5432/tcp").match(/:(\d+)$/)?.[1];
  if (!port) throw new Error("Could not determine the test database port");
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      docker("exec", containerId, "pg_isready", "-U", "streamvault_test", "-d", "postgres");
      ready = true;
      break;
    } catch {
      await setTimeout(250);
    }
  }
  if (!ready) throw new Error("Disposable PostgreSQL did not become ready");
  const databaseUrl = `postgres://streamvault_test:${password}@127.0.0.1:${port}/postgres`;
  const testEnvironment = { ...process.env, DATABASE_URL: databaseUrl, STREAMVAULT_DISPOSABLE_TEST_DB: "1", TELEGRAM_LIVE_TEST: "0" };
  delete testEnvironment.ALBUMS_TEST_DATABASE_URL;
  console.log("Running API tests with disposable PostgreSQL");
  const code = await new Promise((resolve, reject) => {
    testProcess = spawn(process.execPath, [
      "--require", "ts-node/register", "--test", "--test-concurrency=2",
      "src/health/health.controller.spec.ts", ...testFiles,
    ], {
      cwd: apiDirectory,
      stdio: "inherit",
      env: testEnvironment,
    });
    testProcess.once("error", reject);
    testProcess.once("close", resolve);
  });
  process.exitCode = code ?? 1;
} catch {
  console.error("API tests could not start disposable PostgreSQL. Make sure Docker is running and postgres:18 is available.");
  process.exitCode = 1;
} finally {
  stopDatabase();
}
