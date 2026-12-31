// Additional shared moments use the established, serialized chapter act command.
// No migrations, new endpoints, extra polling or writes are required.
import type {Choice} from "./life";
export const M017_ACTS = {
  "m17-peekaboo":9000,"m17-comfort":6500,"m17-copy":9000,"m17-star":10000,
  "m17-bloom":12500,"m17-explore":10000,"m17-rest":10000,"m17-nap":18000,
  "m17-wave":6500,"m17-laugh":6500,"m17-shy":6500,
} as const;
export type Moment = keyof typeof M017_ACTS;
export const MOMENTS: readonly [Choice,Moment][] = [
  ["Peekaboo","m17-peekaboo"],["Comfort","m17-comfort"],["Copy me","m17-copy"],
  ["Catch a star","m17-star"],["Bring a bloom","m17-bloom"],["Explore","m17-explore"],
  ["Rest","m17-rest"],["Nap","m17-nap"],["Wave","m17-wave"],["Laugh","m17-laugh"],["Shy","m17-shy"],
];
export const isMoment = (v: unknown): v is Moment => typeof v==="string" && Object.hasOwn(M017_ACTS,v);
export const choiceFor = (v: Moment): Choice => MOMENTS.find(([,key])=>key===v)![0];
