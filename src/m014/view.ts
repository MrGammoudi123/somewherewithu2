/** What one signed-in person is allowed to see right now. Pure; used by the route and the rehearsal. */
/** The shape of content.ts, with plain strings so the rehearsal can pass substitutes. */
export type Content = {
  FLOWERS: Record<FlowerId, { title: string; line: string }>; STARS: Record<StarId, string>; GIFTS: Record<GiftId, { title: string; line: string }>;
  BLANK_LETTER: string; DEFAULT_MOTIF: string; SUNRISE_LINE: string;
};
import { capsuleDates, CAPSULE_IDS, FLOWER_IDS, GIFT_IDS, roseReady, STAR_IDS, type CapsuleId, type FlowerId, type GiftId, type Progress, type Role, type StarId, type Words } from "./state";

export type View = {
  serverNow: number;
  eventAt: number | null;
  open: boolean;
  me: Progress | null;
  mate: Progress | null;
  text: {
    flowers: Partial<Record<FlowerId, { title: string; line: string }>>;
    stars: Partial<Record<StarId, string>>;
    gifts: Partial<Record<GiftId, { title: string; line: string }>>;
    motif: string;
    letter: string;
  };
  capsule: { id: CapsuleId; at: number | null; released: boolean; text: string }[];
  wishes: { mine: string; theirs: string };
  /** The owner's own drafts, for the Prepare screen. Never sent to anyone else. */
  draft?: Words;
};

export function viewFor(a: { role: Role; now: number; eventAt: number | null; me: Progress; mate: Progress; words: Words; motif?: string; content: Content }): View {
  const { BLANK_LETTER, DEFAULT_MOTIF, FLOWERS, GIFTS, STARS } = a.content;
  const { role, now, eventAt, me, words } = a;
  const open = eventAt !== null && now >= eventAt;
  const draft = role === "host" ? words : undefined;
  const none: View["text"] = { flowers: {}, stars: {}, gifts: {}, motif: "", letter: "" };
  if (!open) return { serverNow: now, eventAt, open, me: null, mate: null, text: none, capsule: [], wishes: { mine: "", theirs: "" }, draft };
  // A partner's wish stays sealed until the last day of the year.
  const yearEnd = now >= capsuleDates(words).yearend!;
  const mate: Progress = { ...a.mate, wish: "" };
  const text: View["text"] = { flowers: {}, stars: {}, gifts: {}, motif: "", letter: "" };
  for (const id of FLOWER_IDS) if (me.flowers[id] || mate.flowers[id]) text.flowers[id] = { title: FLOWERS[id].title, line: words.flowers?.[id] || FLOWERS[id].line };
  for (const id of STAR_IDS) if (me.stars[id]) text.stars[id] = words.stars?.[id] || STARS[id];
  for (const id of GIFT_IDS) if (me.gifts[id] || mate.gifts[id]) text.gifts[id] = GIFTS[id];
  if (roseReady(me)) text.motif = words.motif || a.motif || DEFAULT_MOTIF;
  if (me.gifts.letter || mate.gifts.letter) text.letter = words.letter || BLANK_LETTER;
  const dates = capsuleDates(words);
  const capsule = CAPSULE_IDS.map((id) => {
    const at = dates[id], released = at !== null && now >= at;
    return { id, at, released, text: released ? words.capsule?.[id] ?? "" : "" };
  });
  return { serverNow: now, eventAt, open, me, mate, text, capsule, wishes: { mine: me.wish, theirs: yearEnd ? a.mate.wish : "" }, draft };
}
