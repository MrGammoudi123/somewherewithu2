import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { apply, ASK_TTL_MS, BREW_MS, DURATION, emptyBedroom, KINDS, LEAD_MS, parseCommand, SEEN_TIMEOUT_MS, tick, type BedroomState, type Command, type Role } from "@/m010/bedroom/state";
import { line } from "@/m010/bedroom/words";

let n = 0;
type Press = Command extends infer C ? (C extends Command ? Omit<C, "op"> : never) : never;
function world(start = Date.UTC(2026, 11, 25, 12)) {
  const w = {
    now: start,
    s: emptyBedroom() as BedroomState,
    do(role: Role, press: Press, op = `op-${++n}-xxxx`) {
      const out = apply(w.s, role, { ...press, op } as Command, w.now);
      w.s = out.state;
      return out.error;
    },
    wait(ms: number) {
      // both screens keep pinging while time passes
      for (let t = 0; t < ms; t += 5000) {
        w.now += Math.min(5000, ms - t);
        for (const r of ["host", "guest"] as const) if (w.s.p[r].place !== "out") w.do(r, { type: "ping" });
      }
      w.s = tick(w.s, w.now).state;
    },
    together() { w.do("host", { type: "join" }); w.do("guest", { type: "join" }); return w; },
    agree(kind: (typeof KINDS)[number], by: Role = "host") {
      expect(w.do(by, { type: "ask", kind })).toBeUndefined();
      expect(w.do(by === "host" ? "guest" : "host", { type: "accept", id: w.s.ask!.id })).toBeUndefined();
    },
  };
  return w;
}

describe("M010 bedroom rules", () => {
  it("works on any date: there is no unlock time", () => {
    for (const date of [Date.UTC(2026, 9, 1), Date.UTC(2026, 11, 31, 22, 59), Date.UTC(2028, 0, 1)]) {
      const w = world(date).together();
      w.agree("cuddle");
      expect(w.s.act?.kind).toBe("cuddle");
    }
  });

  it("needs the other one to say yes, for every shared action", () => {
    for (const kind of KINDS.filter((k) => k !== "breakfast" && k !== "wake")) {
      const w = world().together();
      expect(w.do("host", { type: "ask", kind })).toBeUndefined();
      expect(w.s.act).toBeNull();
      expect(w.do("host", { type: "accept", id: w.s.ask!.id })).toBe("gone"); // nobody accepts for them
      w.do("guest", { type: "accept", id: w.s.ask!.id });
      expect(w.s.act).toMatchObject({ kind, by: "host", at: w.now + LEAD_MS });
    }
  });

  it("can be declined, cancelled, or left to expire", () => {
    const w = world().together();
    w.do("host", { type: "ask", kind: "kiss" });
    w.do("guest", { type: "decline", id: w.s.ask!.id });
    expect([w.s.ask, w.s.act, w.s.note?.key]).toEqual([null, null, "no"]);
    w.do("host", { type: "ask", kind: "kiss" });
    w.do("host", { type: "cancel", id: w.s.ask!.id });
    expect(w.s.ask).toBeNull();
    w.do("host", { type: "ask", kind: "kiss" });
    const id = w.s.ask!.id;
    w.wait(ASK_TTL_MS + 100);
    expect(w.do("guest", { type: "accept", id })).toBe("gone");
  });

  it("lets either one stop or walk away at any moment, without moving the other", () => {
    for (const leaver of ["host", "guest"] as const) {
      const other: Role = leaver === "host" ? "guest" : "host";
      for (const press of ["stop", "getUp", "leave"] as const) {
        const w = world().together();
        w.agree("cuddle");
        expect(w.do(leaver, { type: press })).toBeUndefined();
        expect(w.s.act).toBeNull();
        expect(w.s.p[other].place).toBe("bed");
        expect(w.do(other, { type: "getUp" })).toBeUndefined();
      }
    }
  });

  it("applies a retried command once", () => {
    const w = world().together();
    w.do("host", { type: "lights" }, "retry-000001");
    w.do("host", { type: "lights" }, "retry-000001");
    expect(w.s.lights).toBe(1);
  });

  it("treats two identical wishes at the same moment as a yes, and never holds two requests", () => {
    const w = world().together();
    w.do("host", { type: "ask", kind: "hug" });
    expect(w.do("guest", { type: "ask", kind: "kiss" })).toBe("answer-first");
    w.do("guest", { type: "ask", kind: "hug" });
    expect([w.s.ask, w.s.act?.kind]).toEqual([null, "hug"]);
  });

  it("does not let a short action be interrupted by a new request, but allows one over a cuddle", () => {
    const w = world().together();
    w.agree("kiss");
    expect(w.do("guest", { type: "ask", kind: "hug" })).toBe("busy");
    w.do("guest", { type: "stop" });
    w.agree("cuddle");
    w.agree("forehead", "guest");
    expect(w.s.act?.kind).toBe("forehead");
  });

  it("ends timed actions by itself and keeps what goodnight and morning change", () => {
    const w = world().together();
    w.agree("goodnight");
    w.wait(DURATION.goodnight + LEAD_MS + 10);
    expect([w.s.act, w.s.lights, w.s.p.host.asleep, w.s.p.guest.asleep]).toEqual([null, 2, true, true]);
    expect(w.do("host", { type: "wakeUp" })).toBeUndefined();
    w.agree("wake");
    w.wait(DURATION.wake + LEAD_MS + 10);
    expect(w.s.p.guest.asleep).toBe(false);
    w.agree("morning");
    w.wait(DURATION.morning + LEAD_MS + 10);
    expect([w.s.lights, w.s.curtains]).toEqual([0, true]);
  });

  it("serves breakfast only after it is made, by the one who made it, and clears the tray", () => {
    const w = world().together();
    expect(w.do("host", { type: "ask", kind: "breakfast" })).toBe("no-tray");
    w.do("host", { type: "brew", item: "coffee" });
    expect(w.do("guest", { type: "brew", item: "coffee" })).toBe("busy");
    expect(w.do("host", { type: "ask", kind: "breakfast" })).toBe("brewing");
    w.wait(BREW_MS);
    expect(w.do("guest", { type: "ask", kind: "breakfast" })).toBe("no-tray");
    w.agree("breakfast");
    w.wait(DURATION.breakfast + LEAD_MS + 10);
    expect([w.s.tray, w.s.act]).toEqual([null, null]);
  });

  it("releases everything when one disconnects, and lets them come back", () => {
    const w = world().together();
    w.agree("cuddle");
    for (let t = 0; t <= SEEN_TIMEOUT_MS; t += 5000) { w.now += 5000; w.do("host", { type: "ping" }); }
    expect([w.s.act, w.s.p.guest.place, w.s.p.host.place]).toEqual([null, "out", "bed"]);
    expect(w.do("guest", { type: "ping" })).toBe("not-here");
    expect(w.do("guest", { type: "join" })).toBeUndefined();
    expect(w.do("host", { type: "ask", kind: "hug" })).toBeUndefined();
  });

  it("keeps your place and the running action through a refresh", () => {
    const w = world().together();
    w.agree("cuddle");
    const act = w.s.act;
    w.now += 3000;
    w.do("guest", { type: "join" });
    expect(w.s.p.guest.place).toBe("bed");
    expect(w.s.act).toEqual(act);
  });

  it("writes nothing for an ordinary ping", () => {
    const w = world().together();
    const out = apply(w.s, "host", { op: "quiet-00001", type: "ping" }, w.now + 1000);
    expect(out.changed).toBe(false);
  });

  it("refuses malformed commands", () => {
    for (const bad of [null, {}, { op: "x", type: "join" }, { op: "abcdefgh", type: "drop" }, { op: "abcdefgh", type: "ask", kind: "nope" }, { op: "abcdefgh", type: "brew", item: "tea" }, { op: "abcdefgh", type: "accept" }]) expect(parseCommand(bad)).toBeNull();
    expect(parseCommand({ op: "abcdefgh", type: "lights", extra: 1 })).toEqual({ op: "abcdefgh", type: "lights" });
  });

  it("says the same dialogue on both screens, addressed in the right gender", () => {
    const w = world().together();
    w.agree("goodnight", "host");
    expect(line(w.s, w.s.act!.at + 500)?.text).toContain("Tosb7i");
    w.do("host", { type: "stop" });
    w.agree("goodnight", "guest");
    expect(line(w.s, w.s.act!.at + 500)?.text).toContain("Tosbah");
  });
});

describe("M010 integration script", () => {
  const run = (file: string) => execFileSync("node", ["scripts/apply-m010.mjs"], { env: { ...process.env, SWY_M010_TARGET: file }, stdio: "pipe" });
  const temp = (text: string) => { const f = join(mkdtempSync(join(tmpdir(), "m010-")), "createGame.ts"); writeFileSync(f, text); return f; };
  vi.setConfig({ testTimeout: 20_000 });

  it("wraps createGame once and leaves the original logic untouched", () => {
    const body = `const A = 1;\nexport function createGame(parent: HTMLElement, bridge: B): G {\n  return make(parent, bridge, A);\n}\n`;
    const f = temp(body);
    run(f);
    const once = readFileSync(f, "utf8");
    run(f);
    expect(readFileSync(f, "utf8")).toBe(once);
    expect(once).toContain("function createGameBeforeM010(parent: HTMLElement, bridge: B): G {\n  return make(parent, bridge, A);\n}");
    expect(once.match(/export function createGame\(/g)).toHaveLength(1);
  });

  it("stops without changing anything when the game looks different", () => {
    const f = temp("export const createGame = () => null;\n");
    expect(() => run(f)).toThrow();
    expect(readFileSync(f, "utf8")).toBe("export const createGame = () => null;\n");
  });
});
