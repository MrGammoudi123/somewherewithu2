"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Creator from "@/components/Creator";
import Gate from "@/components/Gate";
import GameView, { type Info } from "@/components/GameView";
import Intro from "@/components/Intro";
import { TOGETHER } from "@/components/Reactions";
import { KINDS, type Kind } from "@/game/choreography";
import { GALLERY_DOOR, SHOP_DEMO_SPAWN } from "@/game/gallery";
import { nearestFree, ROOMS } from "@/game/rooms";
import { T } from "@/i18n/tn";
import { DEMO, DemoServer, type DemoPress, type DemoWindow } from "@/lib/demo-request";

const points = {
  gallery: SHOP_DEMO_SPAWN.guest,
  study: ROOMS.gallery.seats[0].stand,
  island: { x: 440, y: 470 },
  cafe: { x: ROOMS["cafe-in"].x + 126, y: 122 },
  garden: { x: 240, y: 170 },
  home: { x: ROOMS["home-in"].x + 144, y: 118 },
  pier: { x: ROOMS.vista.x + 240, y: 420 },
  cinema: { x: ROOMS["cinema-in"].door.x, y: ROOMS["cinema-in"].door.y + 6 },
  midnight: GALLERY_DOOR,
  arrival: { x: 29.5 * 16, y: 38 * 16 },
  plaza: { x: 29.5 * 16, y: 25 * 16 },
  hill: { x: 29.5 * 16, y: 8 * 16 },
};
type Place = keyof typeof points;
const HOURS = { day: 11, sunset: 18.4, night: 22 } as const;
/** Review switches that stay on while moving between places. */
const KEPT = ["time", "mid", "partner"] as const;
function kept(patch: Partial<Record<(typeof KEPT)[number], string>> = {}) {
  const now = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  return KEPT.map((k) => { const v = k in patch ? patch[k] : now.get(k); return v ? `&${k}=${v}` : ""; }).join("");
}
const night = (p: Place) => {
  const time = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("time");
  const hour = time && time in HOURS ? HOURS[time as keyof typeof HOURS] : p === "midnight" || p === "pier" || (p === "gallery" || p === "study") ? 22 : null;
  return (hour === null ? "" : `&hour=${hour}`) + kept();
};
const press = (detail: DemoPress) => window.dispatchEvent(new CustomEvent("swy-demo-partner", { detail }));
const noChange = () => () => {};
const readQuery = () => location.search;
const B = "min-h-8 bg-[#574580] px-2 py-1 hover:bg-[#6b57a0]";

/** Both screens at once: one shared demo server in this page, one frame for Maram and one for Iheb. */
function SideBySide({ place, extra }: { place: Place; extra: string }) {
  const [ready] = useState(() => { (window as DemoWindow).__swyDemo = new DemoServer(true); return true; });
  return (
    <main className="fixed inset-0 grid grid-rows-2 gap-1 bg-[#0a0d2a] landscape:grid-cols-2 landscape:grid-rows-1">
      {ready && (["guest", "host"] as const).map((r) => (
        <section key={r} className="relative min-h-0 min-w-0">
          <iframe title={T.bookshop.demo.screenTitle(DEMO[r].name)} src={`/rehearsal-preview?as=${r}&frame&place=${place}${night(place)}${extra}`} className="h-full w-full border-0" allow="autoplay; fullscreen" />
          <p className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 bg-[#28204b]/90 px-2 text-xs text-white">
            {T.bookshop.demo.screenTitle(DEMO[r].name)}
          </p>
        </section>
      ))}
    </main>
  );
}

function ReviewPanel({ place, role }: { place: Place; role: "host" | "guest" }) {
  const [yes, setYes] = useState(true);
  const [open, setOpen] = useState(false);
  const d = T.bookshop.demo, r = T.review;
  const q = new URLSearchParams(window.location.search);
  const go = (patch: Parameters<typeof kept>[0], at: Place = place) => {
    const time = patch && "time" in patch ? patch.time : q.get("time");
    const hour = time && time in HOURS ? HOURS[time as keyof typeof HOURS] : null;
    return `?as=${role}&place=${at}${hour === null ? "" : `&hour=${hour}`}${kept(patch)}`;
  };
  const link = (label: string, href: string, on = false) => <a key={label} className={`${B} grid place-items-center ${on ? "bg-[#d99a45] font-bold text-[#2a1a0c]" : ""}`} href={href}>{label}</a>;

  return (
    <div className="fixed left-2 top-2 z-50 flex flex-col items-start gap-1">
      <div className="chip flex items-center gap-0.5 px-1 py-1 text-[11px] sm:gap-1 sm:px-1.5">
        <a className={`px-1.5 py-0.5 font-bold sm:px-2 ${role === "guest" ? "bg-[#e0668f] text-white" : "text-[#fff3e0]/80 hover:text-white"}`} href={`?as=guest&place=${place}${night(place)}`}>{DEMO.guest.name}</a>
        <a className={`px-1.5 py-0.5 font-bold sm:px-2 ${role === "host" ? "bg-[#3f86b8] text-white" : "text-[#fff3e0]/80 hover:text-white"}`} href={`?as=host&place=${place}${night(place)}`}>{DEMO.host.name}</a>
        <a className="bg-[#a83f68] px-1.5 py-0.5 font-bold text-white hover:brightness-110 sm:px-2" href={`?duo&place=${place}${night(place)}`}>{T.bookshop.demo.duoShort}</a>
        <button className="px-1.5 py-0.5 font-bold text-[#ffe0a0] hover:text-white sm:px-2" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span>{T.bookshop.demo.shortBadge}</span>
          <span className="hidden sm:inline">{` · ${DEMO.guest.name} & ${DEMO.host.name}`}</span>
        </button>
      </div>
      {open && (
        <aside className="panel max-h-[calc(100dvh-10rem)] max-w-[min(17rem,calc(100vw-16px))] overflow-y-auto px-2.5 py-2 text-xs text-white shadow-lg">

      <p className="font-bold text-[#ffd27a]">{r.time}</p>
      <div className="mt-1 flex flex-wrap gap-1">{(["day", "sunset", "night"] as const).map((t) => link(r[t], go({ time: t }), q.get("time") === t))}</div>
      <p className="mt-2 font-bold text-[#ffd27a]">{r.midnight}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {link(r.rehearsal, go({ mid: "rehearsal" }, "arrival"), q.get("mid") === "rehearsal")}
        {link(r.before, go({ mid: "locked" }, "midnight"), q.get("mid") === "locked")}
        {link(r.after, go({ mid: "" }, "hill"), !q.get("mid"))}
      </div>
      <p className="mt-2 font-bold text-[#ffd27a]">{r.world}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {link(q.get("partner") === "off" ? r.partnerOn : r.partnerOff, go({ partner: q.get("partner") === "off" ? "" : "off" }))}
        <button className={B} onClick={() => press("drop")}>{r.drop}</button>
        {place === "gallery" && <button className={`${B} bg-[#a83f68]`} onClick={() => press("order")}>{r.order}</button>}
        {link(r.login, "?screen=login")}
        {link(r.reset, "?")}
      </div>
      <p className="mt-2 font-bold text-[#ffd27a]">{d.playAs}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        <a className={`${B} grid place-items-center ${role === "guest" ? "bg-[#e0668f] font-bold" : ""}`} href={`?as=guest&place=${place}${night(place)}`}>{d.maramBtn}</a>
        <a className={`${B} grid place-items-center ${role === "host" ? "bg-[#3f86b8] font-bold" : ""}`} href={`?as=host&place=${place}${night(place)}`}>{d.ihebBtn}</a>
        <a className={`${B} grid w-full place-items-center bg-[#a83f68] font-bold`} href={`?duo&place=${place}${night(place)}`}>{d.duoBtn}</a>
      </div>

      {place === "gallery" && (
        <button className={`${B} mt-1.5 w-full bg-[#3f86b8] font-bold`} onClick={() => press("spawn-guest")}>
          {d.inviteGuest}
        </button>
      )}

      <p className="mt-2 font-bold text-[#ffd27a]">{d.placesHeading}</p>
      <nav className="mt-1 flex flex-wrap gap-1">
        {(Object.keys(points) as Place[]).map((p) => (
          <a key={p} className={`${B} grid place-items-center ${place === p ? "bg-[#d99a45] font-bold text-[#2a1a0c]" : ""}`} href={`?as=${role}&place=${p}${night(p)}`}>
            {p === "study" ? "Study corner" : T.bookshop.places[p]}
          </a>
        ))}
      </nav>

      <p className="mt-2 font-bold text-[#ffd27a]">{d.watchHeading}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {TOGETHER.map(([k]) => <button key={k} className={B} onClick={() => press({ perform: k })}>{T.actions[k]}</button>)}
        <button className={`${B} bg-[#a83f68]`} onClick={() => press({ tour: KINDS })}>{d.playAll}</button>
      </div>

      <p className="mt-2 font-bold text-[#ffd27a]">{d.askHeading}</p>
      <div className="mt-1 flex flex-wrap gap-1">{TOGETHER.map(([k]) => <button key={k} className={B} onClick={() => press({ ask: k })}>{T.actions[k]}</button>)}</div>
      <label className="mt-1.5 flex min-h-8 items-center gap-2">
        <input type="checkbox" checked={yes} onChange={(e) => { setYes(e.target.checked); press({ answers: e.target.checked }); }} />
        {d.saysYes}
      </label>

      <p className="mt-1.5 font-bold text-[#ffd27a]">{d.cinemaHeading}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        <button className={B} onClick={() => press("pause")}>{d.pauses}</button>
        <button className={B} onClick={() => press("play")}>{d.plays}</button>
        <button className={B} onClick={() => press("skip")}>{d.skips}</button>
      </div>

          <p className="mt-2 leading-snug text-white/75">{d.aiNote}</p>
          <p className="mt-1 leading-snug text-white/65">{d.noDbNote}</p>
        </aside>
      )}
    </div>
  );
}

export default function RehearsalPreview() {
  const [sampleNow] = useState(() => Date.now());
  const search = useSyncExternalStore(noChange, readQuery, () => null);
  const q = new URLSearchParams(search ?? "");
  const raw = q.get("place");
  const normalized = raw === "bookshop" ? "gallery" : raw;
  const place: Place = normalized && normalized in points ? (normalized as Place) : "gallery";
  const react = KINDS.find((k): k is Kind => k === q.get("react"));
  const [stage, setStage] = useState<"gate" | "intro" | "creator" | "game" | "edit" | null>(null);
  const [look, setLook] = useState(0);

  useEffect(() => {
    if (!react) return;
    const t = setTimeout(() => press({ perform: react }), 2500);
    return () => clearTimeout(t);
  }, [react]);

  if (search === null) return null;
  if (q.has("duo")) return <SideBySide place={place} extra={q.has("probe") ? "&probe" : ""} />;

  // Default directly to Maram (Owner) inside the live Bookshop & Stationery Store!
  const role = q.get("as") === "host" ? ("host" as const) : ("guest" as const);
  const mate = role === "host" ? ("guest" as const) : ("host" as const);
  // Review shortcut: ?at=x,y stands you at an exact spot (M014 discoveries are small places).
  const spot = q.get("at")?.split(",").map(Number);
  const pos = spot?.length === 2 && spot.every(Number.isFinite)
    ? { ...nearestFree({ x: spot[0], y: spot[1] }), dir: "down" as const }
    : place === "gallery"
    ? SHOP_DEMO_SPAWN[role]
    : place === "study" ? { ...ROOMS.gallery.seats[role === "host" ? 0 : 1].stand, dir: "up" as const }
    : { ...(role === "guest" ? nearestFree({ x: points[place].x + 28, y: points[place].y + 2 }) : points[place]), dir: place === "cinema" ? ("up" as const) : ("down" as const) };

  const info: Info = {
    me: { id: role === "host" ? 1 : 2, role, onboarded: true, ...DEMO[role] },
    partner: { role: mate, ...DEMO[mate] },
    position: pos,
    relationship: { startDate: "2025-01-15", serverNow: sampleNow, sample: true },
  };

  const step = stage ?? (q.get("screen") === "login" ? "gate" : q.get("screen") === "intro" ? "intro" : q.get("screen") === "creator" ? "creator" : "game");
  if (step === "gate") return <Gate onEnter={() => setStage("intro")} />;
  if (step === "intro") return <Intro name={DEMO[role].name} onDone={() => setStage("creator")} />;
  if (step === "creator" || step === "edit") return <Creator initialName={DEMO[role].name} initial={DEMO[role].appearance} onCancel={step === "edit" ? () => setStage("game") : undefined} onDone={() => { setLook((n) => n + 1); setStage("game"); }} />;

  return (
    <>
      <GameView key={look} info={info} onLogout={() => setStage("gate")} onEditLook={() => setStage("edit")} />
      {!q.has("frame") && <ReviewPanel place={place} role={role} />}
    </>
  );
}
