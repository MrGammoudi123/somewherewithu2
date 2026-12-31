import { describe, expect, it } from "vitest";
import { KINDS, lengthOf } from "@/game/choreography";
import { REACT_SYNC_MS, syncDelay } from "@/game/net";
import { ReactionLink } from "@/game/reaction-link";
import type { Role } from "@/lib/activities";
import { applyReaction, BLOOM_MS, duetTime, emptyReaction, isLive, isStaged, LEAD_MS, parseReaction, partOf, readReaction, tendReaction, viewReaction, wearsBloom, type Body, type ReactionCommand, type ReactionState } from "@/lib/reactions";
import { EMOTES, INTERACT_TTL_MS, POSES } from "@/lib/world";

const T0 = 1_798_000_000_000;
const here = (x: number, y = 470, o: Partial<Body> = {}): Body => ({ x, y, sitting: false, online: true, ...o });
const NEAR = { host: here(440), guest: here(468) };
let n = 0;
const send = (s: ReactionState, role: Role, cmd: ReactionCommand, now = T0, bodies: Record<Role, Body | null> = NEAR, cmdId = `cmd-${++n}-xxxx`) => applyReaction(s, { cmd, cmdId, at: null }, { role, now, bodies });
const ok = (o: ReturnType<typeof send>) => { if (!o.ok) throw Error(o.error); return o.state; };
const asked = (kind: (typeof KINDS)[number], by: Role = "host", now = T0) => ok(send(emptyReaction(), by, { type: "invite", kind }, now));
const other = (r: Role): Role => (r === "host" ? "guest" : "host");
const begun = (kind: (typeof KINDS)[number], by: Role = "host", now = T0) => { const s = asked(kind, by, now); return ok(send(s, other(by), { type: "answer", id: s.ask!.id, accept: true }, now)); };
const both = { host: true, guest: true };

describe("asking and answering", () => {
  it("needs a yes from the other person, for every shared reaction", () => {
    for (const kind of KINDS) {
      const s = asked(kind);
      expect(s.duet).toBeNull(); expect(s.ask).toMatchObject({ kind, by: "host" });
      const self = send(s, "host", { type: "answer", id: s.ask!.id, accept: true });
      expect(self).toMatchObject({ ok: false, error: "reactGone" }); // nobody can say yes for the other one
      const d = ok(send(s, "guest", { type: "answer", id: s.ask!.id, accept: true })).duet!;
      expect(d).toMatchObject({ kind, by: "host", startAt: T0 + LEAD_MS });
      expect(d.endAt).toBe(kind === "hands" ? null : d.startAt + d.stage.walk + lengthOf(kind, d.stage));
    }
  });
  it("respects a no, and tells only what is needed", () => {
    const s = asked("kiss"), out = send(s, "guest", { type: "answer", id: s.ask!.id, accept: false });
    expect(ok(out)).toMatchObject({ ask: null, duet: null, last: { outcome: "declined", who: "guest", by: "host" } });
    expect(out.ok && out.ledger).toEqual([{ kind: "kiss", by: "host", status: "declined", at: T0 }]);
  });
  it("answers once: double taps, second tabs and retries change nothing", () => {
    const s = asked("flower"), id = s.ask!.id, yes = send(s, "guest", { type: "answer", id, accept: true }, T0, NEAR, "same-command");
    const after = ok(yes);
    expect(yes.ok && yes.ledger).toHaveLength(1);
    const retry = send(after, "guest", { type: "answer", id, accept: true }, T0 + 50, NEAR, "same-command");
    expect(retry).toMatchObject({ ok: true, changed: false }); expect(retry.state).toBe(after);
    expect(send(after, "guest", { type: "answer", id, accept: true }, T0 + 60)).toMatchObject({ ok: false, error: "reactGone" });
    const again = send(s, "host", { type: "invite", kind: "flower" });
    expect(again).toMatchObject({ ok: true, changed: false }); // asking twice is asking once
  });
  it("turns the same wish at the same moment into a yes, and lets a different one wait", () => {
    const s = asked("hug", "host");
    const match = ok(send(s, "guest", { type: "invite", kind: "hug" }, T0 + 5));
    expect(match.duet).toMatchObject({ kind: "hug", by: "host" }); expect(match.ask).toBeNull();
    expect(send(s, "guest", { type: "invite", kind: "dance" }, T0 + 5)).toMatchObject({ ok: false, error: "reactAnswer" });
  });
  it("lets the inviter change their mind", () => {
    const s = asked("hug"), swap = send(s, "host", { type: "invite", kind: "kiss" }, T0 + 900);
    expect(ok(swap).ask).toMatchObject({ kind: "kiss" }); expect(ok(swap).ask!.id).toBeGreaterThan(s.ask!.id);
    expect(swap.ok && swap.ledger).toEqual([{ kind: "hug", by: "host", status: "cancelled", at: T0 }]);
    expect(send(ok(swap), "guest", { type: "answer", id: s.ask!.id, accept: true })).toMatchObject({ error: "reactGone" }); // yes to a question that is gone
    const gone = ok(send(s, "host", { type: "cancel", id: s.ask!.id }));
    expect(gone).toMatchObject({ ask: null, last: { outcome: "cancelled" } });
    expect(send(s, "guest", { type: "cancel", id: s.ask!.id })).toMatchObject({ ok: true, changed: false }); // only the one who asked
  });
  it("checks distance, room and presence when asking and again when answering", () => {
    const s = asked("hug"), yes = { type: "answer", id: s.ask!.id, accept: true } as const;
    expect(send(emptyReaction(), "host", { type: "invite", kind: "hug" }, T0, { host: here(440), guest: here(560) })).toMatchObject({ error: "reactFar" });
    expect(send(s, "guest", yes, T0 + 900, { host: here(440), guest: here(620) })).toMatchObject({ error: "reactFar" });
    expect(send(s, "guest", yes, T0 + 900, { host: here(200, 384), guest: here(2200, 180) })).toMatchObject({ error: "reactFar" });
    expect(send(s, "guest", yes, T0 + 900, { host: here(440, 470, { online: false }), guest: here(468) })).toMatchObject({ error: "reactAway" });
    expect(send(s, "guest", yes, T0 + 900, { host: null, guest: here(468) })).toMatchObject({ error: "reactAway" });
    expect(ok(send(s, "guest", yes, T0 + 2000)).duet).not.toBeNull(); // walked back: the invitation was still open
  });
  it("forgets an invitation after thirty seconds", () => {
    const s = asked("hug");
    expect(send(s, "guest", { type: "answer", id: s.ask!.id, accept: true }, T0 + INTERACT_TTL_MS)).toMatchObject({ error: "reactGone" });
    const out = tendReaction(s, { now: T0 + INTERACT_TTL_MS, online: both });
    expect(out.state).toMatchObject({ ask: null, last: { outcome: "expired" } }); expect(out.ledger[0].status).toBe("expired");
    expect(tendReaction(out.state, { now: T0 + INTERACT_TTL_MS + 500, online: both }).changed).toBe(false);
  });
});

describe("while it plays", () => {
  it("lets either of them stop, once, and ignores a late stop for something else", () => {
    for (const who of ["host", "guest"] as const) {
      const s = begun("dance"), out = ok(send(s, who, { type: "stop", id: s.duet!.id }, T0 + 5000));
      expect(out).toMatchObject({ duet: null, last: { outcome: "stopped", who } });
      expect(send(out, other(who), { type: "stop", id: s.duet!.id }, T0 + 5010)).toMatchObject({ ok: true, changed: false });
      const next = ok(send(ok(send(out, "host", { type: "invite", kind: "hug" }, T0 + 6000)), "guest", { type: "answer", id: out.seq + 1, accept: true }, T0 + 6500));
      expect(ok(send(next, "guest", { type: "stop", id: s.duet!.id }, T0 + 6600)).duet).toEqual(next.duet);
    }
  });
  it("ends by itself, and when somebody disappears", () => {
    const s = begun("hug"), end = s.duet!.endAt!;
    expect(isLive(s.duet, end - 1)).toBe(true); expect(isLive(s.duet, end)).toBe(false);
    expect(tendReaction(s, { now: end - 1, online: both }).changed).toBe(false);
    expect(tendReaction(s, { now: end, online: both }).state).toMatchObject({ duet: null, last: { outcome: "done" } });
    const h = begun("hands");
    expect(tendReaction(h, { now: T0 + 3_600_000, online: both }).changed).toBe(false); // hand in hand has no time limit
    expect(tendReaction(h, { now: T0 + 9000, online: { host: true, guest: false } }).state).toMatchObject({ duet: null, last: { outcome: "lost", who: "guest" } });
    expect(isStaged(h, T0 + 9000)).toBe(true); expect(isStaged(emptyReaction(), T0)).toBe(false);
  });
  it("lets the follower take the lead", () => {
    const s = begun("hands", "host");
    expect(s.duet!.lead).toBe("host");
    const g = ok(send(s, "guest", { type: "lead", id: s.duet!.id }));
    expect(g.duet!.lead).toBe("guest");
    expect(send(g, "guest", { type: "lead", id: s.duet!.id })).toMatchObject({ ok: true, changed: false });
    expect(send(begun("hug"), "guest", { type: "lead", id: 1 })).toMatchObject({ error: "reactGone" });
  });
  it("flows from one reaction into the next", () => {
    const h = begun("hands"), k = ok(send(h, "guest", { type: "invite", kind: "kiss" }, T0 + 4000));
    expect(k.duet!.kind).toBe("hands"); // still holding hands while asking
    const kiss = ok(send(k, "host", { type: "answer", id: k.ask!.id, accept: true }, T0 + 5000));
    expect(kiss.duet!.kind).toBe("kiss"); expect(kiss.last).toMatchObject({ kind: "hands", outcome: "done" });
  });
  it("puts the rose in the hair of whoever received it, for ten minutes", () => {
    const s = begun("flower", "guest"), at = s.bloom!.at;
    expect(s.bloom!.on).toBe("host"); expect(wearsBloom(s, "host", at - 1)).toBe(false);
    expect(wearsBloom(s, "host", at)).toBe(true); expect(wearsBloom(s, "guest", at)).toBe(false); expect(wearsBloom(s, "host", at + BLOOM_MS)).toBe(false);
    expect(ok(send(s, "host", { type: "stop", id: s.duet!.id }, at - 500)).bloom).toBeNull(); // interrupted before it got there
    expect(ok(send(s, "host", { type: "stop", id: s.duet!.id }, at + 500)).bloom).not.toBeNull();
  });
  it("gives a late or refreshed screen the same moment", () => {
    const s = begun("dance"), stored = readReaction(JSON.parse(JSON.stringify(s))), now = s.duet!.startAt + s.duet!.stage.walk + 7321;
    expect(duetTime(stored.duet!, now)).toBe(7321); expect(stored).toEqual(s);
    expect(partOf(stored.duet!, "host")).toBe("p"); expect(partOf({ kind: "flower", by: "guest" }, "host")).toBe("q");
    expect("recent" in viewReaction(s)).toBe(false);
    expect(readReaction(null)).toEqual(emptyReaction()); expect(readReaction({ v: 9 })).toEqual(emptyReaction());
  });
});

describe("requests", () => {
  it("accept the old shape and refuse everything malformed", () => {
    const id = () => "generated-1";
    expect(parseReaction({ action: "request", kind: "hug" }, id)).toEqual({ cmd: { type: "invite", kind: "hug" }, cmdId: "generated-1", at: null });
    expect(parseReaction({ action: "respond", id: 4, accept: true, cmdId: "abcdefgh", x: 1, y: 2 }, id)).toEqual({ cmd: { type: "answer", id: 4, accept: true }, cmdId: "abcdefgh", at: { x: 1, y: 2 } });
    for (const bad of [null, "x", {}, { action: "request", kind: "slap" }, { action: "respond", id: "4", accept: true }, { action: "respond", id: 4 }, { action: "stop" }, { action: "stop", id: 1.5 }, { action: "request", kind: "hug", cmdId: "no" }, { action: "request", kind: "hug", cmdId: "'; drop--" }]) expect(parseReaction(bad, id), JSON.stringify(bad)).toBeNull();
    expect(parseReaction({ action: "request", kind: "hug", x: Infinity, y: 2 }, id)!.at).toBeNull();
  });
  it("cover every pose and emote the screens can send", () => {
    for (const k of KINDS) { expect(POSES).toContain(`${k}-a`); expect(POSES).toContain(`${k}-b`); }
    expect([...EMOTES]).toEqual(expect.arrayContaining(["wave", "heart", "laugh", "flower", "sparkle", "sleepy", "popcorn", "shy", "sad"]));
  });
  it("sync quickly enough to notice a stop, without spending more when nothing happens", () => {
    const calm = { moving: false, partnerOnline: true, hidden: false, quietMs: 60_000 };
    expect(syncDelay({ ...calm, reacting: true })).toBe(REACT_SYNC_MS); expect(syncDelay(calm)).toBe(3000); expect(syncDelay({ ...calm, reacting: true, hidden: true })).toBe(3000);
  });
});

describe("what one screen remembers", () => {
  it("keeps the newest state, whatever order replies arrive in", () => {
    const l = new ReactionLink(), a = viewReaction(asked("hug")), b = viewReaction(begun("hug"));
    expect(l.apply({ ...b, id: a.id })).toBe(true); expect(l.apply(a)).toBe(false); expect(l.duet).not.toBeNull();
  });
  it("lets go at once, stays free if the old state arrives again, and does not block the next one", () => {
    const l = new ReactionLink(), sent: ReactionCommand[] = [], s = viewReaction(begun("hug"));
    l.send = async (c) => { sent.push(c); return { ok: false }; };
    l.apply(s); l.leave(); l.leave();
    expect(l.duet).toBeNull(); expect(sent).toEqual([{ type: "stop", id: s.duet!.id }]);
    l.apply({ ...s, rev: s.rev + 1 }); expect(l.duet).toBeNull(); // the server had not heard yet
    l.apply({ ...s, rev: s.rev + 2, duet: { ...s.duet!, id: 99 } }); expect(l.duet!.id).toBe(99);
  });
  it("leads immediately and gives it back if the server refuses", async () => {
    const l = new ReactionLink(), s = viewReaction(begun("hands"));
    l.apply(s);
    expect(l.leads(s.duet!, "guest")).toBe(false);
    l.send = async () => ({ ok: false });
    l.takeLead(); expect(l.leads(s.duet!, "guest")).toBe(true);
    await Promise.resolve(); await Promise.resolve(); expect(l.leads(s.duet!, "guest")).toBe(false);
  });
});
