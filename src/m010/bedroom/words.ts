/**
 * English system labels; Tunisian Arabizi for everything said inside the world.
 * The host is addressed in the masculine and the guest in the feminine, as in the rest of the game.
 */
import type { ActKind, BedroomState, NoteKey, Refusal, Role } from "./state";

export const LABEL: Record<ActKind, string> = {
  cuddle: "Cuddle", hug: "Hug", kiss: "Kiss", forehead: "Forehead kiss", hands: "Hold hands", goodnight: "Goodnight",
  morning: "Morning kiss", private: "Private moment", pillowfight: "Pillow fight", pillowtalk: "Pillow talk", hair: "Stroke hair",
  wake: "Wake up gently", breakfast: "Breakfast in bed",
};

export const REFUSED: Record<Refusal, string> = {
  "not-here": "Reconnecting to the bedroom…",
  alone: "Your partner is not by the bed right now.",
  busy: "One thing at a time. Stop the current one first.",
  gone: "That is no longer there.",
  "no-tray": "Make coffee or breakfast first.",
  brewing: "Still brewing, a few seconds more.",
  "answer-first": "Answer their request first.",
  "not-asleep": "Nobody is asleep.",
};

const g = (r: Role, m: string, f: string) => (r === "guest" ? f : m);

/** What the person asking says. */
export const ASK_LINE: Record<ActKind, (to: Role) => string> = {
  cuddle: (to) => g(to, "Ija 7dhaya chwaya…", "Ija 7dhaya chwaya…"),
  hug: () => "7odhni?",
  kiss: () => "Bousa?",
  forehead: (to) => g(to, "9arreb rassek…", "9arrbi rassek…"),
  hands: () => "Hat yeddek.",
  goodnight: () => "Nor9dou?",
  morning: () => "Sba7 el ward… bousa?",
  private: () => "Lahdha lina a7na zouz?",
  pillowfight: (to) => g(to, "Testaaref b'el mkhadda?", "Testaarfi b'el mkhadda?"),
  pillowtalk: () => "Na7kiw chwaya?",
  hair: (to) => g(to, "Khallini nel3eb b cha3rek.", "Khallini nel3eb b cha3rek."),
  wake: (to) => g(to, "Fi9… wa7achtek.", "Fi9i… wa7achtek."),
  breakfast: (to) => g(to, "Brit lik fotour el fer.", "Brit lik fotour fel fer."),
};

type Cue = readonly [at: number, who: "by" | "them", text: (by: Role, them: Role) => string];
const SCRIPT: Partial<Record<ActKind, readonly Cue[]>> = {
  cuddle: [[1600, "them", () => "Hné a7sen blasa fel denya."], [6500, "by", () => "Ma tet7arrekch, khallik haka."], [16000, "them", () => "9albek yedo9 bel chwaya…"], [28000, "by", () => "N7ebbek."]],
  hands: [[1400, "by", () => "Yeddik skhounin."], [6500, "them", (_b, t) => g(t, "Ma tsayyebhech.", "Ma tsayyebhech.")]],
  hug: [[2200, "them", () => "Mmm… wa7achtek."], [5200, "by", () => "Ena akther."]],
  kiss: [[3900, "them", () => "Mwah 🙈"]],
  forehead: [[3600, "them", (_b, t) => g(t, "Haka n7ess rou7i mertah.", "Haka n7ess rou7i mertaha.")]],
  goodnight: [[400, "by", (_b, t) => g(t, "Tosbah 3la khir, ya 3omri.", "Tosb7i 3la khir, ya 3omri.")], [2600, "them", () => "W enti men ahlou."], [5600, "by", () => "N7ebbek."]],
  morning: [[900, "them", () => "Mmm… chnowa el wa9t?"], [2800, "by", (_b, t) => g(t, "Sba7 el fell, ya noum el 9ayla.", "Sba7 el fell, ya noum el 9ayla.")], [6100, "them", () => "Haka n7eb nfi9 kol youm."]],
  pillowfight: [[600, "by", () => "Hak 3lik!"], [2400, "them", () => "Ah heka? Stanna!"], [5800, "by", () => "Ahayaaa, ghech!"], [8600, "them", () => "Sallemt, sallemt! 😂"]],
  hair: [[2600, "them", () => "Ma tawa9efch…"], [9000, "by", () => "Cha3rek rtab."], [17000, "them", () => "Bech norgod haka."]],
  wake: [[300, "by", (_b, t) => g(t, "Fi9! El 9ahwa bech tebred.", "Fi9i! El 9ahwa bech tebred.")], [2100, "them", () => "5 d9aye9 okhrin…"], [3600, "them", () => "Behi behi, fe9t."]],
  private: [[800, "by", () => "…"]],
  breakfast: [[200, "by", () => "Sob7ia el 3asal. Tfadhal, sokhoun."], [2800, "them", () => "Ya3tik essa7a, 3omri."], [7500, "them", () => "Bnina barcha!"], [11000, "by", () => "Bel 7ab sna3tha."]],
};

const TALK: readonly (readonly [string, string])[] = [
  ["Chnowa a7la 7aja saretlek lyoum?", "Hedhi. Taw, hné, m3ak."],
  ["Tetfakker awel marra 7kina?", "Kifech nensaha? W b9ina lel fajr."],
  ["Ki nabdew fi dar wa7da, chkoun yaghsel el mwe3en?", "Enti akid. La la, bel dawra!"],
  ["N7eb nesma3 el mtar w enti 7dhaya.", "Mela ghammedh 3inik, ena hné."],
  ["Chnowa t7eb tefter ghodwa?", "Mlawi bel 3sal… w bousa."],
  ["Wa7achtni 7atta w enti 7dhaya.", "Mahboul. Ena zeda."],
  ["Win nemchiw awel ma nit9ablou?", "Sidi Bou Said, nechrbou tey bel bondok."],
  ["A7kili 7keya bech norgod.", "Ken ya makan, zouz fi jzira sghira…"],
  ["Chnowa el 7aja elli t7ebha fiya?", "Kifech tod7ek. W kifech t9oul esmi."],
];

/** The line being said right now, the same on both screens because it only depends on the shared clock. */
export function line(s: Pick<BedroomState, "act" | "ask" | "note">, now: number): { who: Role; text: string } | null {
  const other = (r: Role): Role => (r === "host" ? "guest" : "host");
  if (s.ask && now - s.ask.at < 6000) return { who: s.ask.by, text: ASK_LINE[s.ask.kind](other(s.ask.by)) };
  const a = s.act;
  if (a && now >= a.at) {
    const t = now - a.at, them = other(a.by);
    if (a.kind === "pillowtalk") {
      // Which conversation they start on depends on the moment, so it is not always the same one.
      const turn = Math.floor(t / 4500), pair = TALK[(Math.floor(a.at / 1000) + Math.floor(turn / 2)) % TALK.length];
      return t % 4500 < 4000 ? { who: turn % 2 ? them : a.by, text: pair[turn % 2] } : null;
    }
    const cue = [...(SCRIPT[a.kind] ?? [])].reverse().find(([at]) => t >= at && t - at < 2800);
    return cue ? { who: cue[1] === "by" ? a.by : them, text: cue[2](a.by, them) } : null;
  }
  const n = s.note;
  if (n && now - n.at < 3200) {
    const text: Record<NoteKey, string> = {
      no: "Mazel chwaya 🙈", lights: "Haka a7la.", lightsOff: "Dhaw el 9mar ykaffi.", rain: "Chouf el mtar…",
      brewing: "Stannani, bech n7adher 7aja.", asleep: "Ena bech norgod chwaya…", awake: "Ahla, fe9t.",
    };
    return { who: n.by, text: text[n.key] };
  }
  return null;
}
