/**
 * Extract the files of a shadcn registry item into a target directory.
 *
 * The React Bits registry serves each component as JSON with the source in
 * `files[].content`. Writing those files verbatim is the documented manual
 * installation path, and it keeps the component byte-identical to the
 * published source (no interactive CLI, no generated Tailwind config).
 *
 * Usage: node scripts/extract-registry.cjs <registry.json> <outDir> [nameMap]
 */
const fs = require("node:fs");
const path = require("node:path");

const [, , source, outDir] = process.argv;
if (!source || !outDir) {
  console.error("usage: extract-registry.cjs <registry.json> <outDir>");
  process.exit(1);
}

const registry = JSON.parse(fs.readFileSync(source, "utf8"));
fs.mkdirSync(outDir, { recursive: true });

for (const file of registry.files ?? []) {
  const name = path.basename(file.path);
  const target = path.join(outDir, name);
  fs.writeFileSync(target, file.content, "utf8");
  console.log(`wrote ${target}`);
}

console.log(
  `dependencies: ${JSON.stringify(registry.dependencies ?? [])} ${JSON.stringify(
    registry.devDependencies ?? []
  )}`
);
