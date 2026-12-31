// Apply only narrow M018 hooks after authenticated restoration; fail closed on source drift.
import {readFileSync,writeFileSync} from "node:fs";
const changes=new Map();
function patch(file,before,after,marker=after) {
  const source=changes.get(file) ?? readFileSync(file,"utf8");
  if(source.includes(marker)) return;
  if(source.split(before).length!==2) throw Error("[M018] anchor mismatch: "+file);
  changes.set(file,source.replace(before,()=>after));
}
const A="src/lib/activities-server.ts";
patch(A,'import { LIVE_KEY } from "@/m012/state";','import { LIVE_KEY } from "@/m012/state";\nimport { M018_KEY } from "@/m018/state";');
patch(A,'export type StateRow =','SYNC_KEYS.push(M018_KEY);\nexport type StateRow =','SYNC_KEYS.push(M018_KEY);');
patch(A,'r.key !== LIVE_KEY &&','r.key !== LIVE_KEY && r.key !== M018_KEY &&');
const S="src/app/api/world/sync/route.ts";
patch(S,'import { m012Sync } from "@/m012/server";','import { m012Sync } from "@/m012/server";\nimport { m018Sync } from "@/m018/server";');
patch(S,'  m012?: number;','  m012?: number;\n  m018?: number;');
patch(S,'    ...(await m012Sync(req, rows, mine, { online: true, zone: set.zone }, partnerOut, b.m012, bookshop)),','    ...(await m012Sync(req, rows, mine, { online: true, zone: set.zone }, partnerOut, b.m012, bookshop)),\n    ...(await m018Sync(rows, b.m018)),');
const N="src/game/net.ts";
patch(N,'import type { Live } from "@/m012/state";','import type { Live } from "@/m012/state";\nimport { m018 } from "@/m018/link";\nimport type { State as M018State } from "@/m018/state";');
patch(N,'m012: m012.rev(this.bridge)','m012: m012.rev(this.bridge), m018: m018.rev(this.bridge)');
patch(N,'    m012.apply(this.bridge, (d as { m012?: Live }).m012);','    m012.apply(this.bridge, (d as { m012?: Live }).m012);\n    m018.apply(this.bridge, (d as { m018?: M018State }).m018);');
const G="src/game/createGame.ts";
patch(G,'import { attachM010 } from "@/m010/attach";','import { attachM010 } from "@/m010/attach";\nimport { attachM018 } from "@/m018/attach";');
patch(G,'  attachM010(game);','  attachM010(game);\n  attachM018(game);');
for(const [file,source] of changes)writeFileSync(file,source);
console.log("[M018] integrated",changes.size,"files");
