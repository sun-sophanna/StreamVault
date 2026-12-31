import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import process from "node:process";

const root = resolve(import.meta.dirname, "..");
const sourceRoots = [join(root, "apps", "web", "src"), join(root, "apps", "api", "src"), join(root, "packages", "shared", "src")];
const extensions = ["", ".ts", ".tsx", ".js", ".jsx", ".json", ".css", ".png", ".svg"];
const importPattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.[^"']+)["']/g;
const errors = [];

function walk(directory) {
  for (const name of readdirSync(directory)) {
    const file = join(directory, name);
    if (statSync(file).isDirectory()) walk(file);
    else if ([".ts", ".tsx", ".js", ".jsx"].includes(extname(file))) checkFile(file);
  }
}

function checkFile(file) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(importPattern)) {
    const target = match[1];
    const base = resolve(dirname(file), target);
    const resolved = extensions.map((extension) => `${base}${extension}`)
      .concat(extensions.map((extension) => join(base, `index${extension}`)))
      .find((candidate) => existsSync(candidate) && !statSync(candidate).isDirectory());
    if (!resolved) continue;
    let parent = root;
    for (const segment of relative(root, resolved).split(sep)) {
      if (!readdirSync(parent).includes(segment)) {
        errors.push(`${relative(root, file)}: ${target} has incorrect casing at ${segment}`);
        break;
      }
      parent = join(parent, segment);
    }
  }
}

for (const directory of sourceRoots) walk(directory);
if (errors.length) {
  for (const error of errors) process.stderr.write(`${error}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Relative import casing matches file names.\n");
}
