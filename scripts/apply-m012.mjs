/**
 * M012 — connects src/m012/* to the game through small, exact replacements. Same contract as
 * apply-m011: safe to run repeatedly, runs after the authenticated restore, and ALL OR NOTHING —
 * a missing or ambiguous anchor writes nothing and fails the build, so the running site is untouched.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.env.SWY_M012_ROOT ?? process.cwd();
/** [file, anchor, replacement, marker that shows it is already there] */
export const EDITS = [];
const edit = (file, before, after, marker = after) => EDITS.push([file, before, after, marker]);

const A = "src/lib/activities-server.ts";
edit(A, `import { CINEMA_KEY } from "./cinema";`, `import { CINEMA_KEY } from "./cinema";\nimport { LIVE_KEY } from "@/m012/state";`);
edit(A, `OWNER_KEYS.host, OWNER_KEYS.guest];`, `OWNER_KEYS.host, OWNER_KEYS.guest, LIVE_KEY];`, "LIVE_KEY];");
edit(A, `r.key !== REACTION_KEY && `, `r.key !== REACTION_KEY && r.key !== LIVE_KEY && `);

const S = "src/app/api/world/sync/route.ts";
edit(S, `import { crossSite, refused } from "@/lib/guard";`, `import { crossSite, refused } from "@/lib/guard";\nimport { m012Sync } from "@/m012/server";`);
edit(S, `  brev?: number;\n`, `  brev?: number;\n  /** M012 revision the client already holds. */\n  m012?: number;\n`);
edit(S, `    rev,\n    ...(b.rev === rev`, `    ...(await m012Sync(req, rows, mine, { online: true, zone: set.zone }, partnerOut, b.m012, bookshop)),\n    rev,\n    ...(b.rev === rev`, `await m012Sync(`);

const N = "src/game/net.ts";
edit(N, `import { ageEventIn, eventAlarm } from "@/m011/event";`, `import { ageEventIn, eventAlarm } from "@/m011/event";\nimport { m012 } from "@/m012/link";\nimport type { Live } from "@/m012/state";`, `import { m012 } from "@/m012/link";`);
edit(N, `claim: this.claim }),`, `claim: this.claim, m012: m012.rev(this.bridge) }),`, "m012: m012.rev(this.bridge)");
edit(N, `    if (d.superseded) return true;\n    this.claim = false;\n`, `    if (d.superseded) return true;\n    this.claim = false;\n    m012.apply(this.bridge, (d as { m012?: Live }).m012);\n`);

const G = "src/components/GameView.tsx";
edit(G, `import Midnight from "./Midnight";`, `import Midnight from "./Midnight";\nimport M012 from "@/m012/M012";`);
edit(G, `      game = createGame(host.current, b);\n`, `      game = createGame(host.current, b);\n      const running = game as import("phaser").Game;\n      void import("@/m012/stage").then((m) => { if (!disposed) m.attachM012(running, b); });\n`, `m.attachM012(running, b)`);
edit(G, `      <div ref={host} className="absolute inset-0" />\n`, `      <div ref={host} className="absolute inset-0" />\n      {engine && <M012 bridge={engine.bridge} net={engine.net} role={role} names={names} say={say} hidden={!!panel || inCinema || tray || menu || !!hud.playing} />}\n`, `<M012 bridge=`);

export function plan(read) {
  const files = new Map(), failures = [];
  for (const [file, before, after, marker] of EDITS) {
    let source = files.get(file) ?? read(file);
    if (source === null) { failures.push(`${file}: not found`); continue; }
    if (!source.includes(marker)) {
      const found = source.split(before).length - 1;
      if (found === 1) source = source.replace(before, () => after);
      else if (file === A && before === "OWNER_KEYS.host, OWNER_KEYS.guest];") {
        // The authenticated release can add its own sync keys. Preserve all of them.
        const arrays = [...source.matchAll(/export\s+const\s+SYNC_KEYS\s*=\s*\[([\s\S]*?)\]\s*;/g)];
        if (arrays.length !== 1) failures.push(`${file}: cannot locate unique SYNC_KEYS array`);
        else if (!/\bLIVE_KEY\b/.test(arrays[0][1])) {
          const match = arrays[0][0];
          const replacement = match.replace(/,?\s*\]\s*;$/, ", LIVE_KEY];");
          source = source.replace(match, () => replacement);
        }
      } else if (file === N && before === "claim: this.claim }),") {
        // Production may have additional sync fields after claim. Never replace them.
        const claims = [...source.matchAll(/\bclaim\s*:\s*this\.claim\b/g)];
        const revisions = [...source.matchAll(/\brev\s*:\s*this\.bridge\.worldRev\b/g)];
        const match = claims.length === 1 ? claims[0][0] : revisions.length === 1 ? revisions[0][0] : null;
        if (!match) failures.push(`${file}: cannot locate unique sync command field`);
        else source = source.replace(match, () => match + ", m012: m012.rev(this.bridge)");
      } else failures.push(`${file}: expected one match, found ${found}, near ${JSON.stringify(before.slice(0, 70))}`);
    }
    files.set(file, source);
  }
  return { files, failures };
}

const read = (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : null);
const { files, failures } = plan(read);
if (failures.length) {
  console.error("[m012] Nothing was changed by M012. The restored source differs from what it expects:");
  for (const f of failures) console.error("[m012]   " + f);
  process.exit(1);
}
let changed = 0;
for (const [file, source] of files) if (source !== read(file)) { writeFileSync(join(root, file), source); changed++; }
console.log(changed ? `[m012] connected ${changed} file(s).` : "[m012] already connected.");
