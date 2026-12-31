import { desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { messages, players, presence, worldState } from "@/db/schema";
import { GALLERY_DOOR, galleryCollides, gallerySpawn, inGallery } from "@/game/gallery";
import { MAP_H, MAP_W, TILE, zoneAt } from "@/game/map";
import { blocked, isSeat, nearestFree, roomAt } from "@/game/rooms";
import { T } from "@/i18n/tn";
import { other, readWorld, viewFor, type Role } from "@/lib/activities";
import { countSharedMinute, revision, syncRows } from "@/lib/activities-server";
import { getMe } from "@/lib/auth";
import { tendBookshop } from "@/lib/bookshop-server";
import { viewBookshop } from "@/lib/bookshop";
import { CINEMA_KEY, readCinema, viewCinema } from "@/lib/cinema";
import { tendCinema } from "@/lib/cinema-server";
import { galleryUnlocked, midnightState } from "@/lib/midnight-server";
import { isStaged, REACTION_KEY, readReaction, viewReaction } from "@/lib/reactions";
import { tendReactionRow } from "@/lib/reactions-server";
import { crossSite, refused } from "@/lib/guard";
import { m012Sync } from "@/m012/server";
import { m018Sync } from "@/m018/server";
import { DIRS, EMOTES, HEARTBEAT_MS, OWNER_KEYS, PARTNER_TIMEOUT_MS, POSES, ZONE_IDS } from "@/lib/world";

export const dynamic = "force-dynamic";

type Body = {
  x?: number;
  y?: number;
  dir?: string;
  moving?: boolean;
  pose?: string;
  zone?: string;
  emote?: string | null;
  sinceMsg?: number;
  rev?: number;
  /** Cinema revision and row identity the client already has. */
  crev?: number;
  cid?: string;
  /** The same for shared reactions. */
  rrev?: number;
  rid?: string;
  /** Bookshop revision the client already holds. */
  brev?: number;
  /** M012 revision the client already holds. */
  m012?: number;
  m018?: number;
  /** This browser tab, and whether it is asking to be the one that drives the avatar. */
  tab?: string;
  claim?: boolean;
};

const num = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb);
const zoneOf = (p: { x: number; y: number }) => roomAt(p)?.id ?? zoneAt(Math.floor(p.x / TILE), Math.floor(p.y / TILE))?.id ?? "wild";

/**
 * One round-trip per tick: publish my state, receive my partner's state, new chat messages,
 * shared reactions (only when something happened), the shared activities (only when they changed),
 * the cinema screen (only when it changed) and the midnight clock. Everything else that used to poll
 * now rides on this request.
 */
export async function POST(req: Request) {
  const t1 = Date.now(); // with t2, lets the client estimate the server clock
  if (crossSite(req)) return refused();
  // Nothing about the world is read for a visitor who is not signed in.
  const me = await getMe();
  if (!me) return Response.json({ error: T.err.unauthorized }, { status: 401 });
  const b = ((await req.json().catch(() => null)) ?? {}) as Body;
  const [rows, both] = await Promise.all([
    syncRows(),
    db.select({ p: players, at: presence }).from(players).leftJoin(presence, eq(presence.playerId, players.id)),
  ]);
  const now = new Date();

  // --- one tab per player: a second screen takes over openly, it never fights over the avatar
  const tab = typeof b.tab === "string" && /^[\w-]{8,40}$/.test(b.tab) ? b.tab : null;
  if (tab) {
    const key = OWNER_KEYS[me.role as Role];
    const owner = (rows.find((r) => r.key === key)?.value as { tab?: string } | undefined)?.tab;
    if (owner && owner !== tab && !b.claim) return Response.json({ superseded: true });
    if (owner !== tab) {
      const set = { value: { tab }, updatedAt: now };
      await db.insert(worldState).values({ key, ...set }).onConflictDoUpdate({ target: worldState.key, set });
    }
  }
  const acted = readReaction(rows.find((r) => r.key === REACTION_KEY)?.value), staged = isStaged(acted, now.getTime());
  // Holding somebody is only believed while the server knows about it.
  const claim = POSES.includes(b.pose as never) ? (b.pose as string) : "none", pose = claim.includes("-") && !staged ? "none" : claim;

  // --- position: rooms are disjoint regions, the library is gated by the server clock
  const requested = { x: num(b.x, 0, Number.MAX_SAFE_INTEGER, 0), y: num(b.y, 0, Number.MAX_SAFE_INTEGER, 0) };
  const galleryRequested = inGallery(requested) || b.zone === "gallery";
  const room = roomAt(requested);
  let correction: { x: number; y: number; dir: string } | null = null;
  if (galleryRequested) {
    const open = galleryUnlocked(req, rows);
    const safe = open && inGallery(requested) && (!galleryCollides(requested) || isSeat(requested));
    if (!safe) correction = open ? gallerySpawn(me.role as Role) : { ...GALLERY_DOOR, dir: "down" };
  }
  let pos = correction ?? (room ? requested : { x: num(requested.x, 0, MAP_W * TILE, 0), y: num(requested.y, 0, MAP_H * TILE, 0) });
  // Nobody stands inside a wall: seats and the server's own plan for a shared reaction are the only exceptions.
  if (!correction && !staged && !isSeat(pos) && blocked(pos)) {
    const free = nearestFree(pos);
    correction = { ...free, dir: DIRS.includes(b.dir as never) ? (b.dir as string) : "down" };
    pos = free;
  }
  const place = { x: pos.x, y: pos.y };
  const claimed = ZONE_IDS.includes(b.zone as never) ? (b.zone as string) : "wild";
  const set = {
    ...place,
    dir: correction?.dir ?? (DIRS.includes(b.dir as never) ? (b.dir as string) : "down"),
    moving: !correction && !!b.moving,
    pose: correction ? "none" : pose,
    zone: correction || roomAt(place) ? zoneOf(place) : claimed,
    updatedAt: now,
    ...(b.emote && EMOTES.includes(b.emote as never) ? { emote: b.emote, emoteAt: now } : {}),
  };

  const since = typeof b.sinceMsg === "number" ? b.sinceMsg : 0;
  const partnerRole = me.role === "host" ? "guest" : "host";
  const mineAt = both.find((r) => r.p.id === me.id)?.at;
  const changed = !mineAt || "emote" in set || Math.abs(mineAt.x - set.x) > 0.05 || Math.abs(mineAt.y - set.y) > 0.05 ||
    mineAt.dir !== set.dir || mineAt.moving !== set.moving || mineAt.pose !== set.pose || mineAt.zone !== set.zone ||
    now.getTime() - mineAt.updatedAt.getTime() >= HEARTBEAT_MS;
  const [, msgRows] = await Promise.all([
    changed ? db.insert(presence).values({ playerId: me.id, ...set }).onConflictDoUpdate({ target: presence.playerId, set }) : null,
    since
      ? db.select().from(messages).where(gt(messages.id, since)).orderBy(messages.id).limit(50)
      : db.select().from(messages).orderBy(desc(messages.id)).limit(30).then((r) => r.reverse()),
  ]);

  const found = both.find((r) => r.p.role === partnerRole);
  const mate = found?.at ? { p: found.p, at: found.at } : null;
  const partnerOut = mate
    ? {
        name: mate.p.name,
        appearance: mate.p.appearance,
        online: now.getTime() - mate.at.updatedAt.getTime() < PARTNER_TIMEOUT_MS,
        x: mate.at.x,
        y: mate.at.y,
        dir: mate.at.dir,
        moving: mate.at.moving,
        pose: mate.at.pose,
        zone: mate.at.zone,
        emote: mate.at.emote,
        emoteAt: mate.at.emoteAt?.getTime() ?? 0,
      }
    : null;
  if (partnerOut?.online) await countSharedMinute(rows, now);
  const mine = me.role as Role;
  const reaction = mate ? await tendReactionRow(acted, { [mine]: true, [other(mine)]: partnerOut!.online } as Record<Role, boolean>, { [mine]: me.id, [other(mine)]: mate.p.id } as Record<Role, number>, now.getTime()) : acted;

  const rev = revision(rows);
  const inCinema = (p: { x: number; y: number }) => roomAt(p)?.id === "cinema-in";
  const watching = inCinema(place) || (!!partnerOut?.online && inCinema(partnerOut));
  const cinema = await tendCinema(readCinema(rows.find((r) => r.key === CINEMA_KEY)?.value), watching, now.getTime());
  const shopping = galleryUnlocked(req, rows) && (inGallery(place) || (!!partnerOut?.online && inGallery(partnerOut)));
  const bookshop = shopping ? await tendBookshop(now.getTime()) : null;
  return Response.json({
    t: now.getTime(),
    t1,
    t2: Date.now(),
    correction,
    partner: partnerOut,
    messages: msgRows.map((m) => ({ id: m.id, mine: m.playerId === me.id, text: m.text, at: m.createdAt.getTime() })),
    interactions: [], // a tab from before M007.4 may still be open; it has nothing to do here
    midnight: midnightState(req, rows),
    ...(await m012Sync(req, rows, mine, { online: true, zone: set.zone }, partnerOut, b.m012, bookshop)),
    ...(await m018Sync(rows, b.m018)),
    rev,
    ...(b.rev === rev ? {} : { world: viewFor(readWorld(rows), me.role as Role) }),
    ...(b.crev === cinema.rev && b.cid === cinema.id ? {} : { cinema: viewCinema(cinema) }),
    ...(b.rrev === reaction.rev && (b.rid ?? "") === reaction.id ? {} : { reaction: viewReaction(reaction) }),
    ...(bookshop && b.brev !== bookshop.rev ? { bookshop: viewBookshop(bookshop) } : {}),
  });
}
