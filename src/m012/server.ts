/**
 * Server side of M012. Uses the existing world_state table (no migration). Every change happens
 * under a lock on one row, so simultaneous requests, retries and replays apply once.
 */
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { KEYS } from "@/lib/activities";
import { CINEMA_KEY, readCinema } from "@/lib/cinema";
import { galleryUnlocked, LANTERN_KEYS, midnightState } from "@/lib/midnight-server";
import { readReaction, REACTION_KEY } from "@/lib/reactions";
import { emptyLive, LIVE_KEY, observe, readLive, type Live, type Role } from "./state";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function locked<T>(run: (tx: Tx, live: Live, save: (next: Live) => Promise<void>) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    const now = Date.now();
    await tx.insert(worldState).values({ key: LIVE_KEY, value: emptyLive(now), updatedAt: new Date(now) }).onConflictDoNothing();
    const rows = await tx.execute(sql`select value from world_state where key = ${LIVE_KEY} for update`);
    const live = readLive((rows.rows[0] as { value?: unknown } | undefined)?.value, now);
    return run(tx, live, async (next) => {
      await tx.update(worldState).set({ value: next, updatedAt: new Date() }).where(eq(worldState.key, LIVE_KEY));
    });
  });
}

type Row = { key: string; value: unknown; updatedAt: Date };
type Seen = { online: boolean; zone: string };

/**
 * Rides on the existing sync request: the rows are already loaded, so an ordinary tick costs no
 * extra read and no write. A new document is sent only when the screen's revision differs.
 * Never throws: M012 must not be able to stop presence or chat.
 */
export async function m012Sync(req: Request, rows: Row[], me: Role, mine: Seen, partner: Seen | null, has: unknown, bookshop: { lastEvent?: { kind: string; at: number; amount?: number } | null } | null): Promise<{ m012?: Live }> {
  try {
    const now = Date.now();
    const row = rows.find((r) => r.key === LIVE_KEY);
    let live = row ? readLive(row.value, now) : null;
    const value = (key: string) => rows.find((r) => r.key === key);
    const night = midnightState(req, rows);
    const reaction = readReaction(value(REACTION_KEY)?.value), cinema = readCinema(value(CINEMA_KEY)?.value);
    const garden = (value(KEYS.garden)?.value ?? {}) as { plantedAt?: number | null };
    const cafe = (value(KEYS.cafe)?.value ?? {}) as { served?: { recipe: "coffee" | "pizza"; at: number } | null };
    const other: Role = me === "host" ? "guest" : "host";
    const pair = <T,>(a: T, b: T) => ({ [me]: a, [other]: b }) as Record<Role, T>;
    const sale = bookshop?.lastEvent?.kind === "cash" ? bookshop.lastEvent.at : null;
    const evidence = {
      now,
      online: pair(mine.online, !!partner?.online),
      zone: pair(mine.zone, partner?.zone ?? ""),
      eligible: galleryUnlocked(req, rows),
      eventAt: night.eventAt,
      lanterns: { host: value(LANTERN_KEYS.host)?.updatedAt.getTime() ?? null, guest: value(LANTERN_KEYS.guest)?.updatedAt.getTime() ?? null },
      treePlantedAt: garden.plantedAt ?? null,
      served: cafe.served ?? null,
      dancingSince: reaction.duet?.kind === "dance" ? reaction.duet.startAt : null,
      filmSince: cinema.show && cinema.playing ? cinema.startedAt : null,
      saleAt: sale,
    };
    if (!live || observe(live, evidence, me)) {
      live = await locked(async (_tx, current, save) => {
        const next = observe(current, evidence, me);
        if (next) await save(next);
        return next ?? current;
      });
    }
    return has === live.rev ? {} : { m012: live };
  } catch (e) {
    console.error("[m012] sync skipped", e instanceof Error ? e.name : "");
    return {};
  }
}

/**
 * The couple's own lines. They are private: never in the repository or a client bundle. They come
 * from a server environment variable and are only sent to a signed-in player. The defaults are plain.
 */
export type Lines = { flower: string; answer: string; sunrise: string };
const PLAIN: Lines = { flower: "Warda w farachaa.", answer: "Dima nerja3lha.", sunrise: "3am kemel 9odemna, w ena n7eb n3ich kol nhar fih m3ak." };
export function privateLines(raw = process.env.SWY_M012_PRIVATE_LINES): Lines {
  try {
    const v = JSON.parse(raw || "null") as Partial<Lines> | null;
    const pick = (k: keyof Lines) => (typeof v?.[k] === "string" && v[k]!.trim() ? v[k]!.trim().slice(0, 200) : PLAIN[k]);
    return { flower: pick("flower"), answer: pick("answer"), sunrise: pick("sunrise") };
  } catch {
    return PLAIN;
  }
}
