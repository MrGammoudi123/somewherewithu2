// Reapply the manual event gate after authenticated release restoration.
// Reject ambiguous edits instead of shipping a partially gated build.
import { readFileSync, writeFileSync } from "node:fs";
const files = new Map();
function edit(path, old, next) {
  const s = files.get(path) ?? readFileSync(path, "utf8");
  if (s.includes(next)) return;
  if (s.split(old).length !== 2) throw Error("Manual launch anchor mismatch in " + path);
  files.set(
    path,
    s.replace(old, () => next),
  );
}
const clock = "src/lib/midnight-server.ts";
edit(clock, "import { MIDNIGHT_AT,", 'import { releasedAt } from "@/manual/release";\nimport { MIDNIGHT_AT,');
edit(clock, "eventTime(req: Request) {", "eventTime(req: Request, rows: { key: string; value?: unknown }[] = []) {");
edit(clock, "? rehearsal().at : MIDNIGHT_AT;", "? rehearsal().at : releasedAt(rows);");
edit(
  clock,
  "galleryUnlocked(req: Request) {\n  const at = eventTime(req);",
  "galleryUnlocked(req: Request, rows: { key: string; value?: unknown }[] = []) {\n  const at = eventTime(req, rows);",
);
edit(
  clock,
  "midnightState(req: Request, rows: { key: string }[])",
  "midnightState(req: Request, rows: { key: string; value?: unknown }[])",
);
edit(clock, "eventAt: MIDNIGHT_AT,", "eventAt: eventTime(req, rows),");
const a = "src/lib/activities-server.ts";
edit(a, "import { LANTERN_KEYS }", 'import { RELEASE } from "@/manual/release";\nimport { LANTERN_KEYS }');
edit(a, "SYNC_KEYS.push(M018_KEY);", "SYNC_KEYS.push(M018_KEY);\nSYNC_KEYS.push(RELEASE);");
const route = (name) => "src/app/api/world/" + name + "/route.ts";
const api = route("midnight");
edit(api, "import { MIDNIGHT_AT, REHEARSAL_MS,", 'import { RELEASE } from "@/manual/release";\nimport { REHEARSAL_MS,');
edit(api, "select({ key: worldState.key })", "select({ key: worldState.key, value: worldState.value })");
edit(
  api,
  "inArray(worldState.key, Object.values(LANTERN_KEYS))",
  "inArray(worldState.key, [...Object.values(LANTERN_KEYS), RELEASE])",
);
edit(api, "const eventAt = isRehearsal ? rehearsal().at : MIDNIGHT_AT;", "const eventAt = (await state(req)).eventAt;");
edit(route("sync"), "const open = galleryUnlocked(req);", "const open = galleryUnlocked(req, rows);");
edit(
  route("sync"),
  "const shopping = inGallery(place) || (!!partnerOut?.online && inGallery(partnerOut));",
  "const shopping = galleryUnlocked(req, rows) && (inGallery(place) || (!!partnerOut?.online && inGallery(partnerOut)));",
);
edit("src/m012/server.ts", "eligible: galleryUnlocked(req),", "eligible: galleryUnlocked(req, rows),");
for (const name of ["memories", "bookshop", "m012", "m014", "m018"]) {
  edit(route(name), "import { getMe }", 'import { releaseRows } from "@/manual/release";\nimport { getMe }');
}
edit(
  route("memories"),
  "const unlocked = galleryUnlocked(req);",
  "const unlocked = galleryUnlocked(req, await releaseRows());",
);
for (const name of ["memories", "bookshop"])
  edit(route(name), "!galleryUnlocked(req)", "!galleryUnlocked(req, await releaseRows())");
edit(route("m012"), "sunrise: galleryUnlocked(req) ?", "sunrise: galleryUnlocked(req, await releaseRows()) ?");
edit(
  route("m012"),
  "  const result = await locked(",
  "  const eligible = galleryUnlocked(req, await releaseRows());\n  const result = await locked(",
);
edit(route("m012"), "eligible: galleryUnlocked(req) }", "eligible }");
edit(route("m014"), "import { eventTime }", 'import { RELEASE } from "@/manual/release";\nimport { eventTime }');
edit(route("m014"), "[KEY.host, KEY.guest, WORDS]", "[KEY.host, KEY.guest, WORDS, RELEASE]");
edit(route("m014"), "eventAt: eventTime(req),", "eventAt: eventTime(req, rows),");
edit(route("m014"), "const at = eventTime(req),", "const at = eventTime(req, await releaseRows()),");
const ui = "src/components/Midnight.tsx";
edit(
  ui,
  'const automatic = reached && zone === "hill" && closedEvent !== eventKey;',
  'const automatic = reached && (zone === "hill" || (sample?.mode === "live" && watchEvent === at && !quiet && !hide)) && closedEvent !== eventKey;',
);
edit(
  ui,
  "  const [mono, setMono]",
  "  const [watchEvent, setWatchEvent] = useState<number | null>(null);\n  const [mono, setMono]",
);
edit(
  ui,
  "    last.current = s.serverNow;",
  '    last.current = s.serverNow;\n    if (s.mode === "live" && s.eventAt !== null && s.serverNow < s.eventAt + 16000) setWatchEvent(s.eventAt);',
);
edit(ui, "import Fireworks from", 'import StartShow from "@/manual/StartShow";\nimport Fireworks from');
edit(
  ui,
  "    if (s.serverNow < last.current)",
  '    if (held.current?.eventAt != null && s.eventAt === null && s.mode === "live") return;\n    if (s.serverNow < last.current)',
);
edit(
  ui,
  "    b.galleryUnlocked = confirmed;",
  "    b.manualEventAt = sample.eventAt;\n    b.galleryUnlocked = confirmed;",
);
edit(
  ui,
  "  if (!sample) return null;",
  `  if (!sample) return null;
  if (sample.mode === "live" && at === null) {
    if (role !== "host" || quiet || hide) return null;
    return <StartShow started={s => { accept(s); bridge.current?.wake(); }} />;
  }`,
);
edit("src/game/bridge.ts", "  midnight: { lit:", "  manualEventAt: number | null = null;\n  midnight: { lit:");
edit(route("m018"), "import { quietWindow }", 'import { releasedAt } from "@/manual/release";\nimport { quietWindow }');
edit(route("m018"), "quietWindow(Date.now())", "quietWindow(Date.now(), releasedAt(await releaseRows()))");
for (const [file, source] of files) writeFileSync(file, source);
console.log("Manual New Year gate applied", files.size);
