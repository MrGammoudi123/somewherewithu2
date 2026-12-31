/**
 * A stand-in for the server, for the review preview only. It never imports the database and never
 * calls an API: everything lives in this tab. The rules are the real ones — the same reducers that
 * run on the server decide about the café, the cinema and the reactions.
 *
 * One player: Maram is simulated. Two players: the page holds one of these and its two frames share it.
 */
import type { Appearance } from "@/db/schema";
import type { Dir, PartnerState } from "@/game/bridge";
import { perform, lengthOf, type Kind } from "@/game/choreography";
import { SHOP_DEMO_SPAWN } from "@/game/gallery";
import { alongRoute, walkPath, WALK_SPEED } from "@/game/reaction-plan";
import {apply as resolveActivity,emptyState as newActivities} from "@/m018/state";
import { blocked, LOVE_SEATS, nearestFree, roomAt, ROOMS } from "@/game/rooms";
import { errText, T } from "@/i18n/tn";
import { applyAct, emptyWorld, other, viewFor, type Act, type Role } from "./activities";
import { aiBookshopGoal, applyBookshop, applyBookshopOnce, atStation, emptyBookshop, tickBookshop, viewBookshop, type BookshopCmd, type BookshopState } from "./bookshop";
import { applyCinema, emptyCinema, parseEnvelope, viewCinema, type CinemaCommand, type CinemaState } from "./cinema";
import { validShowCode } from "@/manual/pin";
import { MIDNIGHT_AT, REHEARSAL_MS, type MidnightState } from "./midnight";
import { applyReaction, duetTime, emptyReaction, isLive, parseReaction, partOf, tendReaction, viewReaction, type Body, type ReactionCommand } from "./reactions";
import { PARTNER_TIMEOUT_MS } from "./world";
import { apply as applyM012, emptyLive, observe, type Cmd } from "@/m012/state";
import { checkPhoto, PHOTO_LIMIT } from "@/m012/photo-rules";
import { apply as applyM014, cleanWords, emptyProgress, type Words } from "@/m014/state";
import { viewFor as viewM014, type Content } from "@/m014/view";
import { CAPSULE_IDS, FLOWER_IDS, GIFT_IDS, STAR_IDS } from "@/m014/state";

/** Story substitutes. The real lines are loaded only by an explicit review build, so a production
 * build's static files never contain them. */
const named = <K extends string, V>(ids: readonly K[], f: (id: K) => V) => Object.fromEntries(ids.map((id) => [id, f(id)])) as Record<K, V>;
let story: Content = {
  FLOWERS: named(FLOWER_IDS, (id) => ({ title: `Demo ${id}`, line: "Demo line (synthetic)." })),
  STARS: named(STAR_IDS, (id) => `Demo star ${id} (synthetic).`),
  GIFTS: named(GIFT_IDS, (id) => ({ title: `Demo ${id}`, line: "Demo gift (synthetic)." })),
  BLANK_LETTER: "Demo letter (synthetic).", DEFAULT_MOTIF: "Demo motif (synthetic).", SUNRISE_LINE: `Demo (${CAPSULE_IDS.length})`,
};
if (process.env.SWY_REVIEW_BUILD === "true") void import("@/m014/content").then((real) => { story = real; });

export const DEMO: Record<Role, { name: string; appearance: Appearance }> = {
  host: { name: "Iheb", appearance: { skin: "#f0c39a", hair: "#3b2a2a", hairStyle: "short", outfit: "#4f7cd9" } },
  guest: { name: "Maram", appearance: { skin: "#f4cfb0", hair: "#5a2e2e", hairStyle: "long", outfit: "#e0709a" } },
};
/** Buttons of the review panel. */
export type DemoPress = "pause" | "play" | "skip" | "spawn-guest" | "order" | "drop" | { perform: Kind } | { ask: Kind } | { answers: boolean } | { tour: readonly Kind[] };
export type DemoWindow = Window & { __swyDemo?: DemoServer };

type Walker = { x: number; y: number; dir: Dir; zone: string; pose: string; moving: boolean; emote: string | null; emoteAt: number; seen: number };
const walker = (x: number, y: number): Walker => ({ x, y, dir: "down", zone: "plaza", pose: "none", moving: false, emote: null, emoteAt: 0, seen: 0 });
const json = (data: unknown, status = 200) => Response.json(data, { status });
const cmdId = () => `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
/** What she does when he expresses something. Sadness is answered with an invitation instead. */
const ECHO: Record<string, string> = { wave: "wave", heart: "shy", laugh: "laugh", sparkle: "sparkle", flower: "heart", shy: "heart", sleepy: "sleepy", popcorn: "popcorn" };

export class DemoServer {
  private world = emptyWorld();
  private rev = 1;
  private next = 1;
  private eventAt: number | null = Date.now() - 1000;
  private lit = { host: true, guest: true };
  private screen: CinemaState = emptyCinema();
  private shop: BookshopState = emptyBookshop(Date.now());
  private reaction = emptyReaction();
  private activities=newActivities();
  private m012 = emptyLive(Date.now());
  private m014 = { host: emptyProgress(), guest: emptyProgress() };
  private words: Words = {};
  private notes = new Map<string, string>();
  private photos = new Map<string, { image: string; caption: string; by: Role; at: number }>();
  private who: Record<Role, Walker> = {
    host: walker(SHOP_DEMO_SPAWN.host.x, SHOP_DEMO_SPAWN.host.y),
    guest: walker(SHOP_DEMO_SPAWN.guest.x, SHOP_DEMO_SPAWN.guest.y),
  };
  private lastAiAct = 0;
  private letter = "";
  private manualReview = false;
  private previewCode: string | null = null;
  private frames: Record<string, { caption: string; photo: string | null }> = Object.fromEntries(["library", "pizza", "months"].map((id) => [id, { caption: "", photo: null }]));
  private chat: { id: number; text: string; at: number; by: Role }[] = [];
  private journal: { id: number; title: string; body: string; at: number; by: Role }[] = [];
  // the simulated partner
  private ticked = 0;
  private entered: number | null = null;
  private answerAt = 0;
  private says = true;
  private reply: { emote: string; at: number } | null = null;
  private tour: Kind[] = [];
  private restUntil = 0;
  private placed = false;

  /** Review switches. They arrive in the address so that they survive a teleport. */
  private absent = false;
  private offlineUntil = 0;

  constructor(private duo = false) {
    const q = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
    this.absent = q.get("partner") === "off";
    this.letter = "Hedha message tajriba (demo). El message el 7a9i9i mazel mkhabbi 🤍";
    try { const kept = JSON.parse(sessionStorage.getItem("swy-demo-m014") ?? "null"); if (kept) { this.m014 = kept.m014; this.words = kept.words; } } catch { /* first visit */ }
    const mid = q.get("mid");
    if (mid === "manual") {
      this.manualReview = true;
      this.eventAt = null;
      this.lit = {host:false,guest:false};
    } else if (mid === "rehearsal") { this.eventAt = Date.now() + REHEARSAL_MS; this.lit = { host: false, guest: false }; }
    else if (mid === "locked") { this.eventAt = Date.now() + 36 * 3_600_000; this.lit = { host: false, guest: false }; }
    if (typeof window !== "undefined" && !duo) window.addEventListener("swy-demo-partner", (e) => this.press((e as CustomEvent<DemoPress>).detail));
  }

  private press(p: DemoPress) {
    const now = Date.now(), filmId = this.screen.film?.id;
    if (p === "drop") { this.offlineUntil = now + 8000; return; }
    if (p === "order") return this.playOrder();
    if (p === "spawn-guest") {
      applyBookshop(this.shop, { type: "spawn_now" }, { role: "guest", now });
      return;
    }
    if (typeof p === "string") {
      if (!filmId) return;
      const s = this.screen, at = s.playing ? s.position + Math.max(0, now - s.at) / 1000 : s.position;
      const cmd: CinemaCommand = p === "skip" ? { type: "seek", filmId, position: at + 30 } : { type: p, filmId };
      const out = applyCinema(s, { cmd, cmdId: cmdId(), baseRev: s.rev }, { role: "guest", now });
      if (out.ok) this.screen = out.state;
    } else if ("answers" in p) this.says = p.answers;
    else if ("ask" in p) this.command(other(this.activeRole()), { type: "invite", kind: p.ask }, now);
    else { const me = this.activeRole(); this.says = true; this.tour = "tour" in p ? [...p.tour] : [p.perform]; this.restUntil = 0; if (this.reaction.duet) this.command(me, { type: "stop", id: this.reaction.duet.id }, now); }
  }

  /** One whole order, step by step, through the real shop rules, played by the other shopkeeper. */
  private playOrder() {
    const role = other(this.activeRole());
    const run = (cmd: BookshopCmd) => applyBookshop(this.shop, cmd, { role, now: Date.now() });
    this.shop.hands[role] = null;
    if (!this.shop.customers.some((c) => c.phase === "waiting" || c.phase === "browsing" || c.phase === "entering")) run({ type: "spawn_now" });
    const c = this.shop.customers.find((x) => x.phase === "waiting" || x.phase === "browsing" || x.phase === "entering");
    if (!c) return;
    const steps: BookshopCmd[] = [{ type: "welcome", customerId: c.id }, ...c.items.map((item) => ({ type: "pick" as const, item })),
      ...(c.wantWrap ? [{ type: "wrap" as const, bow: "rose" as const }] : []), { type: "serve", customerId: c.id }, { type: "checkout", customerId: c.id, given: c.paid - c.total }];
    steps.forEach((cmd, i) => setTimeout(() => run(cmd), i * 1800));
  }

  /* ------------------------------------------------------------ reactions */

  private command(role: Role, cmd: ReactionCommand, now: number, id = cmdId()) {
    const body = (r: Role): Body => { const w = this.who[r]; return { x: w.x, y: w.y, sitting: w.pose === "sit", online: now - w.seen < PARTNER_TIMEOUT_MS }; };
    const out = applyReaction(this.reaction, { cmd, cmdId: id, at: null }, { role, now, bodies: { host: body("host"), guest: body("guest") } });
    this.reaction = out.state;
    if (out.ok && out.ledger.some((l) => l.kind === "flower" && l.status === "accepted")) { this.world.flowers.n++; this.rev++; }
    return out;
  }

  private activeRole(): Role {
    if (typeof window === "undefined") return "guest";
    return new URLSearchParams(window.location.search).get("as") === "host" ? "host" : "guest";
  }

  /** Smart solo partner simulation: runs whichever role the user isn't playing (Iheb or Maram). Never runs in Duo! */
  private simulate(now: number, myRole: Role) {
    const aiRole = other(myRole), me = this.who[myRole], her = this.who[aiRole], dt = Math.min(700, now - this.ticked) / 1000, room = roomAt(me);
    this.ticked = now; her.seen = now; her.moving = false;
    const { ask, duet } = this.reaction;
    if (ask?.by === myRole) {
      this.answerAt ||= now + (this.tour.length ? 500 : 1300);
      if (now >= this.answerAt) { this.answerAt = 0; this.command(aiRole, { type: "answer", id: ask.id, accept: this.says }, now); }
    } else this.answerAt = 0;
    if (isLive(duet, now)) {
      const s = duet.stage, t = duetTime(duet, now), part = partOf(duet, aiRole), end = lengthOf(duet.kind, s);
      this.restUntil = now + 1400;
      if (duet.kind === "hands" && t > end) {
        Object.assign(her, { x: me.x + 11, y: me.y, dir: me.dir, moving: me.moving, pose: "link-b" });
        if (this.tour.length && t > end + 4000) this.command(myRole, { type: "stop", id: duet.id }, now);
      } else if (t >= 0) { const a = perform(duet.kind, Math.min(t, end), s)[part]; Object.assign(her, { x: s.x + a.x, y: s.y + a.y, dir: a.rig.face, pose: duet.kind === "comfort" && t > end - 900 ? "sit" : "none" }); }
      return;
    }
    if (this.tour.length && !ask && now > this.restUntil) this.command(myRole, { type: "invite", kind: this.tour.shift()! }, now);
    if (this.reply && now >= this.reply.at) {
      if (this.reply.emote === "comfort") this.command(aiRole, { type: "invite", kind: "comfort" }, now);
      else Object.assign(her, { emote: this.reply.emote, emoteAt: now });
      this.reply = null;
    }
    this.entered = room?.id === "cinema-in" ? this.entered ?? now : null;
    if (room?.id === "cinema-in") return void Object.assign(her, this.cinemaMate(now, me));

    // Inside Maram's Bookshop: AI runs the other shopkeeper role smoothly in-world!
    if (room?.id === "gallery") {
      if (roomAt(her)?.id !== "gallery") {
        Object.assign(her, SHOP_DEMO_SPAWN[aiRole], { pose: "none" });
        this.placed = true;
      }
      const plan = aiBookshopGoal(this.shop, aiRole, now);
      if (plan) {
        const goal = nearestFree(plan.target);
        const gap = Math.hypot(goal.x - her.x, goal.y - her.y);
        if (gap > 6) {
          const path = walkPath(her, goal);
          if (path) {
            const at = alongRoute(path.flatMap((p) => [p.x, p.y]), Math.min(1, (WALK_SPEED * 0.95 * dt) / Math.max(1, gap)));
            Object.assign(her, { x: at.x, y: at.y, moving: true, dir: Math.abs(at.dx) > Math.abs(at.dy) ? (at.dx < 0 ? "left" : "right") : at.dy < 0 ? "up" : "down" });
          } else {
            Object.assign(her, goal);
          }
        } else {
          her.dir = plan.dir;
          if (plan.action && now - this.lastAiAct > 1400) {
            this.lastAiAct = now;
            applyBookshop(this.shop, plan.action, { role: aiRole, now });
          }
        }
      }
      return;
    }

    const d = Math.hypot(me.x - her.x, me.y - her.y);
    if (her.pose === "sit" && d < 40 && me.pose === "sit") return;
    if (room?.id === "vista" && me.pose === "sit") { const s = room.seats.find((q) => Math.hypot(q.x - me.x, q.y - me.y) > 4)!; return void Object.assign(her, { x: s.x, y: s.y, dir: s.dir, pose: "sit" }); }
    her.pose = "none";
    if (!this.placed || roomAt(her) !== room || d > 260) { this.placed = true; Object.assign(her, nearestFree({ x: me.x + 34, y: me.y + 4 })); }
    // Comes closer when he walks off, and stops at a natural distance.
    const goal = nearestFree({ x: me.x + (her.x >= me.x ? 27 : -27), y: me.y + 3 });
    const gap = Math.hypot(goal.x - her.x, goal.y - her.y);
    if (d > 48 || (d < 14 && gap > 6)) {
      const path = walkPath(her, goal);
      if (path) { const at = alongRoute(path.flatMap((p) => [p.x, p.y]), (WALK_SPEED * 1.1 * dt) / Math.max(1, gap)); Object.assign(her, { x: at.x, y: at.y, moving: true, dir: Math.abs(at.dx) > Math.abs(at.dy) ? (at.dx < 0 ? "left" : "right") : at.dy < 0 ? "up" : "down" }); }
    } else her.dir = Math.abs(me.x - her.x) > 6 ? (me.x < her.x ? "left" : "right") : "down";
  }
  /** Walks in shortly after you and takes the other half of the love sofa. */
  private cinemaMate(now: number, me: { x: number; y: number }) {
    const room = ROOMS["cinema-in"], mine = room.seats.find((s) => s.id === LOVE_SEATS.guest)!;
    const seat = Math.hypot(me.x - mine.x, me.y - mine.y) < 3 ? room.seats.find((s) => s.id === LOVE_SEATS.host)! : mine;
    const door = { x: room.exit.x + 12, y: room.exit.y - 4 }, lane = { x: seat.stand.x, y: room.y + 198 };
    const k = this.entered === null ? 0 : Math.max(0, Math.min(1, (now - this.entered - 1200) / 2200));
    if (k >= 1) return { x: seat.x, y: seat.y, dir: seat.dir, moving: false, pose: "sit" };
    const [from, to, t] = k < 0.7 ? [door, lane, k / 0.7] : [lane, seat.stand, (k - 0.7) / 0.3];
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, dir: "up" as const, moving: k > 0, pose: "none" };
  }

  /* ------------------------------------------------------------- requests */

  private midnight(): MidnightState { return { mode: this.manualReview ? "live" : "rehearsal", realAt: MIDNIGHT_AT, eventAt: this.eventAt, serverNow: Date.now(), lit: { ...this.lit } }; }

  async request(role: Role, path: string, init?: RequestInit): Promise<Response> {
    if (Date.now() < this.offlineUntil) throw new TypeError("review: connection dropped");
    const now = Date.now(), body = typeof init?.body === "string" ? JSON.parse(init.body) : {}, method = init?.method ?? "GET", me = this.who[role], mate = this.who[other(role)];
    const url = new URL(path, "https://preview.invalid");
    const eligible = this.eventAt !== null && now >= this.eventAt;
    const online = now - mate.seen < PARTNER_TIMEOUT_MS;
    switch (url.pathname) {
      case "/api/world/m014": {
        if (method === "POST") {
          if (body.type === "words") {
            if (role !== "host") return json({ code: "locked" }, 403);
            this.words = cleanWords(body.words);
          } else {
            const out = applyM014(this.m014[role], body, { role, now, eligible, mate: this.m014[other(role)] });
            if (!out.ok) return json({ code: out.code }, out.code === "locked" ? 403 : 409);
            this.m014[role] = out.state;
          }
          // Review only: keep this tab's synthetic discoveries while the panel reloads between places.
          try { sessionStorage.setItem("swy-demo-m014", JSON.stringify({ m014: this.m014, words: this.words })); } catch { /* no storage */ }
        }
        return json(viewM014({ content: story, role, now, eventAt: this.eventAt, me: this.m014[role], mate: this.m014[other(role)], words: this.words }));
      }
      case "/api/world/m018": {
        const result=resolveActivity(this.activities,body,role,{now,me:{...me,online:true},partner:{...mate,online},walkable:(x,y)=>!blocked({x,y})});
        if(!result.ok)return json({code:result.code},409);
        this.activities=result.state;
        return json(result);
      }
      case "/api/world/m012": {
        if (method === "GET") {
          if (url.searchParams.get("part") === "lines") return json({ lines: { flower: "A little thing (demo).", answer: "Always (demo).", sunrise: eligible ? "Good morning (demo)." : "" } });
          if (url.searchParams.get("part") === "note") {
            const id = url.searchParams.get("id") || "", gift = this.m012.gifts.find((g) => g.id === id);
            return gift && (gift.from === role || gift.collected !== null) ? json({note: this.notes.get(id) ?? ""}) : json({code:"locked"},403);
          }
          return json({state:this.m012});
        }
        const note = typeof body.note === "string" ? body.note.trim().slice(0,160) : "";
        const cmd = body.type === "gift" ? { ...body, noted: !!note } : body;
        const out = applyM012(this.m012, cmd as Cmd, role, { now, eligible, me: {...me, online:true}, partner: {...mate, zone: this.duo ? mate.zone : me.zone, online} });
        if (!out.ok) return json({code:out.code},409);
        this.m012 = out.state;
        if (out.event !== "duplicate" && body.type === "gift" && note) this.notes.set(body.id,note);
        for (const id of out.removed) this.notes.delete(id);
        return json({ok:true,event:out.event,state:out.state,awayMs:out.awayMs});
      }
      case "/api/world/m012/photos": {
        const id = url.searchParams.get("id") || "";
        if (method === "DELETE") {
          if (this.photos.get(id)?.by !== role) return json({code:"notyours"},403);
          this.photos.delete(id);return json({ok:true});
        }
        if (method === "POST") {
          const checked = checkPhoto(body);
          if (!checked.ok) return json({code:checked.code},400);
          if (this.photos.has(checked.id)) return json({ok:true,event:"duplicate"});
          if (this.photos.size >= PHOTO_LIMIT) return json({code:"full"},409);
          this.photos.set(checked.id,{ image:checked.image, caption:checked.caption, by:role, at:now });
          return json({ok:true});
        }
        if (id) return this.photos.has(id) ? json(this.photos.get(id)) : json({code:"missing"},404);
        return json({limit:PHOTO_LIMIT,photos:[...this.photos.entries()].map(([id,{caption,by,at}])=>({id,caption,by,at})).sort((a,b)=>b.at-a.at)});
      }
      case "/api/auth/login": return String(body.code ?? "").trim().length >= 4 ? json({ ok: true }) : json({ error: T.err.badCode }, 401);
      case "/api/auth/logout": return json({ ok: true });
      case "/api/me": return json({ ok: true });
      // In-memory review only. Never accepts a real credential from the live game.
      case "/api/world/show": {
        if (!this.manualReview || role !== "host") return json({}, 403);
        if (method === "GET") return json({configured:this.previewCode !== null});
        if (!validShowCode(body.code)) return json({},400);
        if (body.action === "setup" && !this.previewCode) {
          this.previewCode = body.code;
          return json({configured:true},201);
        }
        if (body.action !== "launch" || body.code !== this.previewCode) return json({error:"Incorrect show password."},403);
        this.eventAt ??= now + 5000;
        return json(this.midnight());
      }
      case "/api/world/midnight":
        if (this.manualReview && method === "POST" && body.action === "start") return json({},403);
        if (method === "POST") {
          if (body.action === "start") { this.eventAt = now + REHEARSAL_MS; this.lit = { host: false, guest: false }; }
          if (body.action === "light") this.lit = this.duo ? { ...this.lit, [role]: true } : { host: true, guest: true };
        }
        return json(this.midnight());
      case "/api/world/sync": {
        Object.assign(me, { x: body.x, y: body.y, dir: body.dir, moving: body.moving, pose: body.pose, zone: body.zone, seen: now });
        if (body.emote) {
          Object.assign(me, { emote: body.emote, emoteAt: now });
          if (!this.duo) this.reply = { emote: body.emote === "sad" ? "comfort" : ECHO[body.emote] ?? "wave", at: now + (body.emote === "sad" ? 2600 : 1500) };
        }
        tickBookshop(this.shop, now);
        if (!this.duo && !this.absent) this.simulate(now, role);
        if (this.absent && !this.duo) mate.seen = 0;
        const online = now - mate.seen < PARTNER_TIMEOUT_MS;
        this.reaction = tendReaction(this.reaction, { now, online: { [role]: true, [other(role)]: online } as Record<Role, boolean> }).state;
        const partner: PartnerState = { ...DEMO[other(role)], online, x: mate.x, y: mate.y, dir: mate.dir, moving: mate.moving, pose: mate.pose, zone: this.duo ? mate.zone : me.zone, emote: mate.emote, emoteAt: mate.emoteAt };
        const pair = <T,>(a: T, b: T) => ({ [role]: a, [other(role)]: b }) as Record<Role,T>;
        this.m012 = observe(this.m012, {now, eligible, eventAt:this.eventAt, online:pair(true,online), zone:pair(me.zone,partner.zone),
          lanterns:{host:null,guest:null}, treePlantedAt:this.world.garden.plantedAt, served:this.world.cafe.served,
          dancingSince:this.reaction.duet?.kind === "dance" ? this.reaction.duet.startAt : null,
          filmSince:this.screen.show && this.screen.playing ? this.screen.startedAt : null,
          saleAt:this.shop.lastEvent?.kind === "cash" ? this.shop.lastEvent.at : null},role) ?? this.m012;
        return json({
          ...(body.m018===this.activities.rev?{}:{m018:this.activities}),
          ...(body.m012 === this.m012.rev ? {} : {m012:this.m012}),
          t: now, t1: now, t2: now, partner, messages: this.chat.filter((m) => m.id > (body.sinceMsg ?? 0)).map((m) => ({ id: m.id, text: m.text, at: m.at, mine: m.by === role })), interactions: [], midnight: this.midnight(), rev: this.rev,
          ...(body.rev === this.rev ? {} : { world: viewFor(this.world, role) }),
          ...(body.crev === this.screen.rev && body.cid === this.screen.id ? {} : { cinema: viewCinema(this.screen) }),
          ...(body.rrev === this.reaction.rev && (body.rid ?? "") === this.reaction.id ? {} : { reaction: viewReaction(this.reaction) }),
          ...(body.brev === this.shop.rev ? {} : { bookshop: viewBookshop(this.shop) }),
        });
      }
      case "/api/world/interact": {
        const env = parseReaction(body, cmdId);
        if (!env) return json({ error: T.err.generic }, 400);
        if (env.at) Object.assign(me, env.at);
        const out = this.command(role, env.cmd, now, env.cmdId), reply = { reaction: viewReaction(out.state), t1: now, t2: now };
        return out.ok ? json({ ok: true, ...reply }) : json({ error: errText(out.error, DEMO[other(role)].name), code: out.error, ...reply }, 409);
      }
      case "/api/world/cinema": {
        const env = parseEnvelope(body);
        if (!env) return json({ error: T.err.cinemaRequest }, 400);
        if (roomAt(me)?.id !== "cinema-in") return json({ error: T.err.cinemaFar, code: "far" }, 409);
        const out = applyCinema(this.screen, env, { role, now });
        this.screen = out.state;
        const reply = { cinema: viewCinema(this.screen), t1: now, t2: Date.now() };
        return out.ok ? json({ ok: true, ...reply }) : json({ error: errText(out.error), code: out.error, ...reply }, 409);
      }
      case "/api/world/bookshop": {
        const { cmdId: id, x, y, ...cmd } = body;
        if (typeof x === "number" && !atStation(cmd as BookshopCmd, { x, y })) return json({ error: T.err.far, code: "far" }, 409);
        const out = applyBookshopOnce(this.shop, cmd as BookshopCmd, id ?? null, { role, now });
        return out.ok
          ? json({ ok: true, event: out.event, bookshop: viewBookshop(this.shop) })
          : json({ error: T.err.generic, code: out.error, bookshop: viewBookshop(this.shop) }, 409);
      }
      case "/api/world/act": {
        const act = body as Act, apply = (a: Act, r: Role) => applyAct(this.world, a, { role: r, now, near: () => true, deckSize: T.deck.length });
        const res = apply(act, role);
        if (!res.ok) return json({ error: errText(res.error), world: viewFor(this.world, role) }, 409);
        if (!this.duo) switch (act.type) {
          case "cafe.task": if (this.world.cafe.step === act.step) apply({ ...act, side: act.side === "a" ? "b" : "a" }, "guest"); break;
          case "cafe.together": apply(act, "guest"); break;
          case "garden.dig": apply({ type: "garden.seed" }, "guest"); break;
          case "garden.water": apply(act, "guest"); break;
          case "deck.answer": apply({ ...act, text: "Nhar behi m3a b3adhna (demo)." }, "guest"); break;
        }
        this.rev++;
        return json({ ok: true, event: res.event, world: viewFor(this.world, role) });
      }
      case "/api/world/chat": this.chat.push({ id: this.next++, text: String(body.text ?? ""), at: now, by: role }); return json({ ok: true });
      case "/api/journal":
        if (method === "POST") this.journal.unshift({ id: this.next++, title: String(body.title ?? ""), body: String(body.body ?? ""), at: now, by: role });
        return json({ entries: this.journal.map(({ by, ...j }) => ({ ...j, author: DEMO[by].name, mine: by === role })) });
      case "/api/world/memories":
        if (method === "PUT") {
          if (body.id === "finale") this.letter = String(body.message ?? "");
          else if (body.id in this.frames) this.frames[body.id] = { ...this.frames[body.id], ...(typeof body.caption === "string" ? { caption: body.caption } : {}), ...(body.photo !== undefined ? { photo: body.photo } : {}) };
          return json({ ok: true });
        }
        return json({ unlocked: this.eventAt !== null && now >= this.eventAt, message: this.letter, frames: this.frames });
      default: return json({ error: "Not available in demo" }, 404);
    }
  }
}

export async function demoRequest(path: string, init?: RequestInit): Promise<Response> {
  const w = window as DemoWindow, around = w.parent as DemoWindow;
  // Side by side, both frames talk to the one server in the page around them.
  const server = around !== w && around.__swyDemo ? around.__swyDemo : (w.__swyDemo ??= new DemoServer());
  const role: Role = new URLSearchParams(w.location.search).get("as") === "host" ? "host" : "guest";
  return server.request(role, path, init);
}
