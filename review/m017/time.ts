// Production adapters must pass a fresh authenticated server timestamp.
// The rehearsal clock is deliberately in a separate entry.
export const UNLOCK=Date.parse("2027-01-01T00:15:00+01:00");
export const START=UNLOCK-180000;
export function released(serverNow:number){return Number.isFinite(serverNow)&&serverNow>=UNLOCK;}
export function advance(now:number,delta:number,fast:boolean){
  const before=Math.max(0,UNLOCK-now),rate=fast?30:1;
  return now+Math.min(before,delta*rate)+Math.max(0,delta-before/rate);
}
