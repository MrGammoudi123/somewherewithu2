// Optional staging hook only. Run immediately after scripts/apply-m016.mjs,
// before the authenticated bundle is compiled. No public entry or URL changes.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const from='import { paintKid as renderM016, kidTexture as textureM016 } from "@/m016/painter";';
const to=from.replace("@/m016/painter","../../review/m017/art");
export function patch(input){
  if(!input.startsWith("/* M016 authorized sprite renderer */\n"))throw Error("Apply the approved M016 hook first");
  for(const call of ["renderM016(c, looks, g, pose, view, cream)","textureM016(scene, looks, g, pose, dir, cream)"]){
    if(input.split(call).length!==2)throw Error("Unexpected protected renderer signature");
  }
  if(input.split(to).length===2&&!input.includes(from))return input;
  if(input.split(from).length!==2||input.includes(to))throw Error("Ambiguous protected painter import");
  return input.replace(from,to);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.env.VERCEL_ENV==="production"||process.env.CONTEXT==="production")throw Error("Staging only");
  const file=join(process.cwd(),"confidential/client/art.ts");
  const source=readFileSync(file,"utf8"),next=patch(source);
  if(next!==source)writeFileSync(file,next);
}
