// Build-time narrow patch. The underlying protected source remains sealed and is
// never committed to the public repository. All anchors must match before writing.
import { existsSync,readFileSync,writeFileSync } from "node:fs";
const server="confidential/server/index.ts";
if (!existsSync(server)) {
  if (process.env.VERCEL_ENV === "production" && process.env.SWY_INDEPENDENT_COPY !== "1") throw Error("Manual chapter: missing restored protected source");
  console.log("Manual chapter: public-only preview"); process.exit(0);
}
const sources=new Map();
function edit(path,before,after){
 const src=sources.get(path)??readFileSync(path,"utf8");
 if(src.includes(after))return;
 if(src.split(before).length!==2)throw Error("Manual chapter anchor mismatch: "+path);
 sources.set(path,src.replace(before,()=>after));
}
edit(server,'import { eventNow } from "@/lib/event-clock";','import { eventNow } from "@/lib/event-clock";\nimport { RELEASE, releasedAt } from "@/manual/release";\nimport { manualOpen } from "@/manual/pin";');
edit(server,'export const isOpen = (now = eventNow()) => now >= UNLOCK_AT;','export const isOpen = (now = eventNow(), at: number | null = null) => manualOpen(now, at);');
edit(server,'role: Role, now: number): Result {','role: Role, now: number, at: number | null = null): Result {');
edit(server,'if (now < UNLOCK_AT) return no("turn");','if (!isOpen(now, at)) return no("turn");');
edit(server,'if (!isOpen(now)) return {};','if (!isOpen(now, releasedAt(rows))) return {};');
edit(server,'const before = readState(row?.value), now = eventNow(), r = reduce(before, cmd, role, now);','const starts = await tx.select({key: worldState.key, value: worldState.value}).from(worldState).where(eq(worldState.key, RELEASE)).limit(1);\n    const before = readState(row?.value), now = eventNow(), r = reduce(before, cmd, role, now, releasedAt(starts));');
const api="src/app/api/world/chapter/route.ts";
edit(api,'import { getMe } from "@/lib/auth";','import { getMe } from "@/lib/auth";\nimport { releaseRows, releasedAt } from "@/manual/release";');
edit(api,'const gate = async (req: Request) => (crossSite(req) || !isOpen() ? null : getMe());','const gate = async (req: Request) => {\n  if (crossSite(req)) return null;\n  const me = await getMe();\n  return me && isOpen(undefined, releasedAt(await releaseRows())) ? me : null;\n};');
const client="confidential/client/main.ts";
edit(client,'if (!met && !sent.has("reveal")) {','if (!met && !sent.has("reveal")) {\n        // All content unlocks at the same server instant. Let the original fireworks/card\n        // finish first; the subsequent presentation must not cover it.\n        if (b.finaleOpen || b.manualEventAt === null || t < b.manualEventAt + 16000) return;');
// M018.1 surface audio is also restored to the older version by the private archive.
edit("src/game/audio.ts",'  music = false;\n  sfxOn = true;','  music = false;\n  surfaceStep?:()=>boolean;\n  sfxOn = true;');
edit("src/game/audio.ts",'case "step": this.hiss(t, 0.05, 0.035, 700 + Math.random() * 500, 1.2); break;','case "step": if(this.surfaceStep?.())break; this.hiss(t, 0.05, 0.035, 700 + Math.random() * 500, 1.2); break;');
for(const [path,source] of sources)writeFileSync(path,source);
console.log("Manual chapter: same release gate for sync, bundle, actions and presentation");
