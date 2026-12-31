import {existsSync,readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
const file="confidential/dist/chapter.js";
if(!existsSync("confidential/client/art.ts")){
  if(process.env.VERCEL_ENV === "production" && process.env.SWY_INDEPENDENT_COPY !== "1")throw Error("[m017] Missing restored chapter");
  console.log("[m017] Public-only build; private check skipped.");process.exit(0);
}
const markers=["living17","m17-peekaboo","m17-star","m17-bloom"];
const content=readFileSync(file,"utf8");
if(markers.some(m=>!content.includes(m)))throw Error("[m017] Approved protected art or moments missing");
const walk=dir=>existsSync(dir)?readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]):[];
if(!existsSync(".next/static"))throw Error("[m017] Missing public static output");
for(const f of [...walk(".next/static"),...walk("public")])if(/\.(js|mjs|map|html|htm|json|txt|css)$/.test(f)){
  const data=readFileSync(f,"utf8");if(markers.some(m=>data.includes(m)))throw Error("[m017] Protected moments leaked to public output.");
}
console.log("[m017] Approved art and moments available only in protected bundle.");
