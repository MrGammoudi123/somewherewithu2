/**
 * Story text. Imported only by the server route (and the in-memory rehearsal), so nothing here is in
 * the game's browser bundle before midnight. These lines are generic new writing for this independent world;
 * none claims that a particular moment happened. The couple's own words are typed by the owner in
 * "Prepare" and stay in their database, never in this public repository.
 */
import type { FlowerId, GiftId, StarId } from "./state";

export const FLOWERS: Record<FlowerId, { title: string; line: string }> = {
  arrived: { title: "Wsolt?", line: "Kol thneya tnajjem tebda b 7aja behya." },
  coffee: { title: "9ahwa", line: "9ahwa sghira w wa9t bech nasma3ou b3adhna." },
  pizza: { title: "Pizza", line: "7aja sghira net9asmouha b far7a." },
  bookshop: { title: "El maktba", line: "Kol ktab fih saf7a jdida." },
  study: { title: "9raya", line: "B ra7tek, rabi ysahellek." },
  film: { title: "Film", line: "Film w chweya wa9t merte7." },
  rose: { title: "El warda", line: "Warda sghira, w barcha amel." },
};
export const STARS: Record<StarId, string> = {
  care: "Dima radd belek 3la rou7ek.",
  brave: "O5ou wa9tek, kol 7aja tji b chwaya.",
  laugh: "Netmannalek dho7ka men 9albek.",
  night: "Tosbe7 3la khir, w ghodwa nhar jdid.",
  together: "Chwaya wa9t m3a b3adhna ykafi.",
  quiet: "El ra7a w el i7tiram aham 7aja.",
  next: "Netmanna el jey ykoun a7la.",
};
export const GIFTS: Record<GiftId, { title: string; line: string }> = {
  teddy: { title: "Dabdoub sghir", line: "Bach ykoun fi Darna. 3anne9ou wa9tma t7eb." },
  bouquet: { title: "Bouquet", line: "Ward ma yedhbolch. Bach tal9ah dima fi Darna." },
  butterfly: { title: "Farachaa", line: "Titba3 fik wa9tma t7eb enti." },
  crown: { title: "Taj ward", line: "Libssou wala 5abbih, el ikhtiyar mte3ek." },
  frame: { title: "Cadre 2027", line: "Lel tsawer mta3 el 3am el jdid." },
  letter: { title: "Jawab", line: "Jawab 5assa bik." },
  key: { title: "El mefte7", line: "Famma flouka testanna 7dha el port." },
};
export const BLANK_LETTER = "Had el war9a mazelt bidha… testanna Iheb yekteb fiha.";
export const DEFAULT_MOTIF = "Kol warda t7eb wa9tha bech t7el.";
export const SUNRISE_LINE = "Kol 3am w enti 7ayya b5ir ya Maram.";
