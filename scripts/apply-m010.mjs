/**
 * Connects M010 to the game. Run AFTER the authenticated release has been restored:
 *   node scripts/unseal-release.mjs && node scripts/apply-m010.mjs && next build
 *
 * It only renames `createGame` to `createGameBeforeM010` and appends a wrapper that calls the
 * original and then `attachM010`. No existing logic is edited. Safe to run twice.
 * If the expected export is not found, the build stops instead of shipping half a feature.
 */
import "./apply-m011.mjs"; // M011 hooks; runs first, also after the authenticated restore
import "./apply-m012.mjs"; // M012 hooks; after M011, also after the authenticated restore
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const FILE = process.env.SWY_M010_TARGET ?? "src/game/createGame.ts";
const MARK = "createGameBeforeM010";
const ANCHOR = /export function createGame\s*\(/g;

function fail(message) {
  console.error(`[m010] ${message}`);
  process.exit(1);
}

if (!existsSync(FILE)) fail(`${FILE} not found. Nothing was changed.`);
const source = readFileSync(FILE, "utf8");
if (source.includes(MARK)) {
  console.log("[m010] already connected.");
  process.exit(0);
}
const found = source.match(ANCHOR)?.length ?? 0;
if (found !== 1) fail(`expected exactly one "export function createGame(" in ${FILE}, found ${found}. Nothing was changed; see docs/M010.md for the manual hook.`);

const patched = `import { attachM010 } from "@/m010/attach";
${source.replace(ANCHOR, `function ${MARK}(`).trimEnd()}

/** M010: the game as it was, then the bedroom door and island atmosphere. */
export function createGame(...args: Parameters<typeof ${MARK}>): ReturnType<typeof ${MARK}> {
  const game = ${MARK}(...args);
  attachM010(game);
  return game;
}
`;
writeFileSync(FILE, patched);
console.log(`[m010] connected through ${FILE}.`);
