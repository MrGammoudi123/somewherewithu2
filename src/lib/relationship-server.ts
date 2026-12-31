import { validRelationshipDate, tunisDate } from "./relationship";

/** Only call after authenticating a player. Never put the real date in a public build. */
export function relationshipInfo(now = Date.now()) {
  const startDate = validRelationshipDate(process.env.RELATIONSHIP_START_DATE);
  return startDate && startDate <= tunisDate(now) ? { startDate, serverNow: now } : null;
}
