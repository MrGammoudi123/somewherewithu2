/**
 * Story text. Imported only by the server route (and the in-memory rehearsal), so nothing here is in
 * the game's browser bundle before midnight. These lines are new writing inspired by everyday themes;
 * none claims that a particular moment happened. The couple's own words are typed by the owner in
 * "Prepare" and stay in their database, never in this public repository.
 */
import type { FlowerId, GiftId, StarId } from "./state";

export const FLOWERS: Record<FlowerId, { title: string; line: string }> = {
  arrived: { title: "Wsolt?", line: "Kol ma tkoun fel thniya, 9albi yab9a m3ak 7atta t9olli wsolt." },
  coffee: { title: "9ahwa", line: "Kass skhoun, kursi 7dhaya, w 7keya ma tofech." },
  pizza: { title: "Pizza", line: "El 9at3a el lekhra? Lyoum mte3ek, bla negach." },
  bookshop: { title: "El maktba", line: "Ken el 3omr ktab, n7eb nab9a m3ak fi kol saf7a." },
  study: { title: "9raya", line: "Chwaya chwaya. Nti 9adha, w ena fa5our bik." },
  film: { title: "Film", line: "Mouch mouhem anehou film. El mouhem chkoun 9a3ed 7dhek." },
  rose: { title: "El warda", line: "Kol warda 3andha farachaa tdour 3liha. W ena l9it warda mte3i." },
};
export const STARS: Record<StarId, string> = {
  care: "Klit? Chrobt el me? As2la sghira, ama ma3neha kbir.",
  brave: "Nhar elli thess rou7ek t3ebt, tfakker elli fama chkoun met2aked fik.",
  laugh: "Dho7ktek. Heka el sout elli n7eb nasma3ou kol nhar.",
  night: "Tosbe7 3la khir. W 7atta el ghodwa, n7eb nebda biha m3ak.",
  together: "Ma yelzemch na3mlou 7aja kbira. Yekfi na3mlouha m3a ba3dhna.",
  quiet: "7atta el skout m3ak mrayya7.",
  next: "El 7keya mazelt ma wfatech. N7eb nektbou el ba9i zouz.",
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
export const DEFAULT_MOTIF = "Kol warda 3andha farachaa tdawer 3liha.";
export const SUNRISE_LINE = "3am kemel 9odemna, w ena n7eb n3ich kol nhar fih m3ak.";
