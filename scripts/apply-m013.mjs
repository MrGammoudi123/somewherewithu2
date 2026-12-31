/** M013 applies reviewed, precise public changes after the authenticated release.
 * Never replaces a protected file wholesale. Any ambiguous/missing anchor fails the build.
 * Do not print protected source, secrets, or values. Safe to run again.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = process.env.SWY_M013_ROOT ?? process.cwd();
const edits = JSON.parse(readFileSync(new URL("./m013-edits.json", import.meta.url), "utf8"));
const source = new Map(), originals = new Map(), errors = [];
for (const { file, line, before, after } of edits) {
  if (!source.has(file)) {
    const original = readFileSync(join(root, file), "utf8");
    originals.set(file, original); source.set(file, original);
  }
  const value = source.get(file);
  if (value.includes(after)) continue;
  const count = value.split(before).length - 1;
  if (count !== 1) { errors.push(`${file} (public anchor at line ${line}, matches ${count})`); continue; }
  source.set(file, value.replace(before, () => after));
}
if (errors.length) {
  console.error("[m013] Nothing changed. M013 anchors need reconciliation:", errors.join("; "));
  process.exit(1);
}
let count = 0;
for (const [file, value] of source) if (value !== originals.get(file)) { writeFileSync(join(root, file), value); count++; }
console.log(count ? `[m013] connected ${count} file(s).` : "[m013] already connected.");
