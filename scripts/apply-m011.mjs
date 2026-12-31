/**
 * M011 — New Year reliability. Connects src/m011/* to the game through small, exact replacements.
 *
 * Why a script: production restores an authenticated release over some source files AFTER checkout.
 * Running these hooks after that restore keeps the restored work and still applies the fixes.
 * The same edits are already committed in the repository, so on public sources this changes nothing.
 *
 * All or nothing: if any anchor is missing or ambiguous, no file is written and the build stops,
 * which leaves the current production deployment serving.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.env.SWY_M011_ROOT ?? process.cwd();
/** [file, anchor, replacement] */
export const EDITS = [];
const edit = (file, before, after) => EDITS.push([file, before, after]);

// --- midnight ------------------------------------------------------------------------------------
const M = "src/components/Midnight.tsx";
edit(M, `import { loadMemories } from "./Memories";`,
  `import { laggingSample } from "@/m011/event";
import { useLateInvite, useMidnightConfirm, useSlowConfirm } from "@/m011/hooks";
import { loadLetter } from "@/m011/letter";
import { LateInvite } from "@/m011/ui";
import { M011 } from "@/m011/words";`);
edit(M, `  const last = useRef(0);
`, `  const last = useRef(0);
  const held = useRef<Sample | null>(null);
  const sealed = useRef(false);
  const isSealed = useCallback(() => sealed.current, []);
`);
edit(M, `    const receivedAt = performance.now();
    setSample({ ...s, receivedAt });`, `    const receivedAt = performance.now();
    // A long-delayed answer may still carry news about lanterns, but must not rewind the clock.
    if (laggingSample(held.current, s, receivedAt)) { setSample((p) => p && { ...p, lit: s.lit }); return; }
    held.current = { ...s, receivedAt };
    setSample({ ...s, receivedAt });`);
edit(M, `  const poll = useCallback(async () => {
    try {
      const r = await gameRequest("/api/world/midnight", { cache: "no-store" });
      if (r.ok) accept((await r.json()) as MidnightState);
    } catch { /* countdown remains anchored; wait for server confirmation */ }
  }, [accept]);
`, `  const { check: poll, urge, retry } = useMidnightConfirm(accept, isSealed);
`);
edit(M, `  const celebration = (reached && elapsed >= 1500) || (replayAt !== null && playback >= 1500);
`, `  const celebration = (reached && elapsed >= 1500) || (replayAt !== null && playback >= 1500);
  useEffect(() => { sealed.current = confirmed; }, [confirmed]);
  const slow = useSlowConfirm(!confirmed && left <= 0);
  const [invite, dismissInvite] = useLateInvite(eventKey, showing, confirmed && zone !== "hill" && !quiet && !hide);
`);
edit(M, `    if (!urgent) return;
    const t = setInterval(() => void poll(), 500);
    return () => clearInterval(t);
  }, [urgent, poll]);`, `    urge(urgent);
    return () => urge(false);
  }, [urgent, urge]);`);
edit(M, `    void loadMemories().then((m) => {`, `    void loadLetter().then((m) => {`);
edit(M, `  }, [showing, message, attempt]);`, `  }, [showing, message, attempt, confirmed]);`);
edit(M, `          {confirmed ? (
`, `          {invite ? <LateInvite onWatch={() => { dismissInvite(); replay(); }} onLater={dismissInvite} /> : confirmed ? (
`);
edit(M, `: T.midnight.follow}</p>
`, `: T.midnight.follow}</p>
                  {seconds === 0 && <div role="status">{slow && <p className="mt-1 text-xs text-[#ffe0a0]">{M011.confirming}</p>}<button className="btn btn-sm mt-1 !min-h-10" onClick={retry}>{M011.retry}</button></div>}
`);

// --- transport -----------------------------------------------------------------------------------
const N = "src/game/net.ts";
edit(N, `import type { Sent } from "./reaction-link";`, `import type { Sent } from "./reaction-link";
import { ageEventIn, eventAlarm } from "@/m011/event";`);
edit(N, `  private eventIn: number | null = null;
`, `  private eventIn: number | null = null;
  private eventSeenAt = 0;
  /** The clock that draws shared things, for screens that must agree with it. */
  serverNow = () => this.bridge.now();
`);
edit(N, `      const msToMidnight = this.eventIn;
`, `      const msToMidnight = ageEventIn(this.eventIn, this.eventSeenAt, now);
`);
edit(N, `        await this.sleepUntilWanted(why === "idle" ? "paused" : "online");
`, `        // An untouched screen still wakes for midnight. Hidden and replaced tabs stay asleep.
        const cancel = why === "idle" ? eventAlarm(msToMidnight, () => this.resume?.()) : undefined;
        await this.sleepUntilWanted(why === "idle" ? "paused" : "online");
        cancel?.();
`);
edit(N, `    this.eventIn = d.midnight.eventAt === null ? null : d.midnight.eventAt - d.midnight.serverNow;
`, `    this.eventIn = d.midnight.eventAt === null ? null : d.midnight.eventAt - d.midnight.serverNow;
    this.eventSeenAt = received;
`);
// A re-delivered command must not borrow the reward of whatever happened since.
edit(N, `amount: d.bookshop?.lastEvent?.amount,`, `amount: d.event === "duplicate" ? undefined : d.bookshop?.lastEvent?.amount,`);

// --- bookshop ------------------------------------------------------------------------------------
edit("src/lib/bookshop.ts", `      if (!c) return { ok: false, error: "missing" };
      const given = `, `      if (!c) return { ok: false, error: "missing" };
      if (!atCounter(c, now)) return { ok: false, error: "walking" };
      const given = `);
edit("src/lib/bookshop.ts", `export const BOOKSHOP_KEY = `, `import { atCounter } from "@/m011/register";

export const BOOKSHOP_KEY = `);
const B = "src/components/Bookshop.tsx";
edit(B, `import Modal from "./Modal";`, `import Modal from "./Modal";
import { useArrived, useTender } from "@/m011/hooks";
import { M011 } from "@/m011/words";`);
edit(B, `  const [given, setGiven] = useState(0);
`, `  const [given, setGiven] = useTender(paying?.id);
  const arrived = useArrived(net, paying);
`);
edit(B, `  const submit = async () => {
    if (busy) return;`, `  const submit = async () => {
    if (busy || !arrived) return;`);
edit(B, `      if (ev === "exact") say(T.bookshop.exactToast(gained));`, `      if (ev === "duplicate") say(M011.alreadySold);
      else if (ev === "exact") say(T.bookshop.exactToast(gained));`);
edit(B, `        disabled={busy}
        onClick={() => void submit()}
      >
        <Icon name="bell" size={16} />
        {T.bookshop.ringBell}`, `        disabled={busy || !arrived}
        onClick={() => void submit()}
      >
        <Icon name="bell" size={16} />
        {arrived ? T.bookshop.ringBell : M011.walking(def?.name ?? "")}`);

// --- memories and letter -------------------------------------------------------------------------
const R = "src/app/api/world/memories/route.ts";
edit(R, `import { crossSite, refused } from "@/lib/guard";`, `import { crossSite, refused } from "@/lib/guard";
import { readLetter } from "@/m011/letter-server";`);
edit(R, `  const rows = await db.select().from(worldState).where(like(worldState.key, PREFIX + "%"));`, `  // Same session and release checks as above; the finale does not need three photographs.
  if (req.headers.get("x-swy-part") === "letter") return json({ unlocked, message: await readLetter() });
  const rows = await db.select().from(worldState).where(like(worldState.key, PREFIX + "%"));`);
const G = "src/components/Memories.tsx";
edit(G, `import { useCallback, useEffect, useState } from "react";`, `import { useEffect, useState } from "react";
import { useDraft, useLoaded } from "@/m011/hooks";
import { MemoryStatus } from "@/m011/ui";
import { M011 } from "@/m011/words";`);
edit(G, `  const [caption, setCaption] = useState(value.caption);`, `  // Only a caption somebody actually typed is sent, so saving a photo cannot undo the other's words.
  const draft = useDraft(value.caption), caption = draft.text;`);
edit(G, `await put({ id, caption, ...(photo === undefined ? {} : { photo }) });`, `await put({ id, ...(draft.dirty ? { caption } : {}), ...(photo === undefined ? {} : { photo }) });`);
edit(G, `if (!e) { setPhoto(undefined); onSaved(); }`, `if (!e) { setPhoto(undefined); draft.sent(caption); onSaved(); }`);
edit(G, `onChange={(e) => setCaption(e.target.value)}`, `onChange={(e) => draft.type(e.target.value)}`);
edit(G, `  const [m, setM] = useState<Memories | null>(null);
  const [edit, setEdit] = useState(false);
  const load = useCallback(() => loadMemories().then(setM), []);
  useEffect(() => { void loadMemories().then(setM); }, []);`, `  const { data: m, failed, reload: load } = useLoaded(loadMemories);
  const [edit, setEdit] = useState(false);`);
edit(G, `      <Picture id={id} photo={f.photo} />
      <p className={\`mt-4 whitespace-pre-wrap break-words text-center \${f.caption ? "text-base" : "text-sm text-[#ffeedd]/80"}\`}>{f.caption || T.library.empty[id]}</p>`, `      {!m ? <MemoryStatus failed={failed} onRetry={() => void load()} /> : (<>
      <Picture id={id} photo={f.photo} />
      <p className={\`mt-4 whitespace-pre-wrap break-words text-center \${f.caption ? "text-base" : "text-sm text-[#ffeedd]/80"}\`}>{f.caption || T.library.empty[id]}</p>
      </>)}`);
edit(G, `  const load = () => loadMemories().then(setM);
  useEffect(() => { void loadMemories().then((d) => { setM(d); if (d) setText(d.message); else setMsg(T.err.generic); }); }, []);`, `  const [tries, setTries] = useState(0);
  const load = () => loadMemories().then((d) => { if (d) setM(d); });
  useEffect(() => { void loadMemories().then((d) => { setM(d); if (d) { setText(d.message); setMsg(""); } else setMsg(T.err.generic); }); }, [tries]);`);
edit(G, `{T.surprise.note(mate)}</p>`, `{T.surprise.note(mate)}</p>
      {!m && msg && <button className="btn btn-sm mt-2 !min-h-10" onClick={() => { setMsg(""); setTries((n) => n + 1); }}>{M011.tryAgain}</button>}`);

/** Computes every file first; returns the failures. */
export function plan(read) {
  const files = new Map(), failures = [];
  for (const [file, before, after] of EDITS) {
    let source = files.get(file) ?? read(file);
    if (source === null) { failures.push(`${file}: not found`); continue; }
    if (!source.includes(after)) {
      const found = source.split(before).length - 1;
      if (found === 1) source = source.replace(before, () => after);
      else failures.push(`${file}: expected one match, found ${found}, near ${JSON.stringify(before.slice(0, 70))}`);
    }
    files.set(file, source);
  }
  return { files, failures };
}

const read = (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : null);
const { files, failures } = plan(read);
if (failures.length) {
  console.error("[m011] Nothing was changed. The restored source differs from what these fixes expect:");
  for (const f of failures) console.error("[m011]   " + f);
  process.exit(1);
}
let changed = 0;
for (const [file, source] of files) if (source !== read(file)) { writeFileSync(join(root, file), source); changed++; }
console.log(changed ? `[m011] connected ${changed} file(s).` : "[m011] already connected.");
