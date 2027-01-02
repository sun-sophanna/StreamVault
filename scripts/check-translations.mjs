import { readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const namespaces = [
  "common",
  "auth",
  "catalog",
  "player",
  "admin",
  "account",
  "telegramBrowser",
  "feed",
  "albums",
  "personal",
];
const root = join(import.meta.dirname, "../apps/web/src/locales");
let errors = 0;

function keys(value, prefix = "") {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child && typeof child === "object" && !Array.isArray(child)
      ? keys(child, path)
      : [path];
  });
}

for (const namespace of namespaces) {
  const english = JSON.parse(
    readFileSync(join(root, "en", `${namespace}.json`), "utf8"),
  );
  const khmer = JSON.parse(
    readFileSync(join(root, "km", `${namespace}.json`), "utf8"),
  );
  const enKeys = new Set(keys(english));
  const kmKeys = new Set(keys(khmer));
  for (const key of enKeys)
    if (!kmKeys.has(key)) {
      process.stderr.write(`Missing km: ${namespace}.${key}\n`);
      errors++;
    }
  for (const key of kmKeys)
    if (!enKeys.has(key)) {
      process.stderr.write(`Missing en: ${namespace}.${key}\n`);
      errors++;
    }
}
if (errors) process.exitCode = 1;
else
  process.stdout.write(
    `Khmer and English translation keys match in all ${namespaces.length} namespaces.\n`,
  );
