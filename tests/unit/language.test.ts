import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { T } from "@/i18n/tn";
import { ZONE_IDS } from "@/lib/world";

const flatten = (v: unknown): string[] => (typeof v === "string" ? [v] : typeof v === "function" ? [String((v as (...a: unknown[]) => unknown)("Maram", "guest"))] : v && typeof v === "object" ? Object.values(v).flatMap(flatten) : []);
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });

describe("Tunisian strings", () => {
  const all = flatten(T).filter((s) => s !== T.title);
  it("are written in Latin Arabizi, without Arabic script or stray characters", () => {
    for (const s of all) expect(s, s).not.toMatch(/[\u0600-\u06ff]/);
  });
  it("keeps the system and consent actions English, with Tunisian world text", () => {
    expect(T.menu.journal).toBe("Shared journal"); expect(T.menu.look).toBe("Change my look");
    expect(T.menu.chatOn).toBe("Chat history"); expect(T.menu.leave).toBe("Leave for now");
    expect(T.actions.hug).toBe("Hug"); expect(T.actions.hands).toBe("Hold Hands");
    // Names chosen by the owner for M007.4.
    expect(T.actions.dance).toBe("Slow Dance"); expect(T.actions.flower).toBe("Give a Flower");
    expect([T.actions.kiss, T.actions.laugh, T.actions.comfort, T.actions.five]).toEqual(["Kiss", "Laugh Together", "Comfort", "High Five"]);
    expect(T.midnight.start).toBe("Start rehearsal");
    expect(T.zones.plaza.blurb).toContain("Kol thneya");
  });
  it("name every place the server can report", () => {
    for (const z of ZONE_IDS) { expect(T.zones[z]?.name, z).toBeTruthy(); expect(T.zones[z]?.blurb, z).toBeTruthy(); }
  });
  it("are centralized: components and routes hold no visible sentences of their own", () => {
    for (const f of [...files("src/components"), ...files("src/app/api")]) {
      const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      const jsxText = [...src.matchAll(/(?<!=)>\s*([A-Za-z][A-Za-z' ]{3,})\s*</g)].map((m) => m[1].trim()).filter((t) => !["Somewhere", "With You"].includes(t) && !/^(string|number|void|boolean)/.test(t));
      const attrs = [...src.matchAll(/(?:aria-label|placeholder|title|alt)="([^"]+)"/g)].map((m) => m[1]).filter((t) => /[A-Za-z]/.test(t));
      const errors = [...src.matchAll(/error: "([^"]+)"/g)].map((m) => m[1]);
      expect([...jsxText, ...attrs, ...errors], f).toEqual([]);
    }
  });
});
