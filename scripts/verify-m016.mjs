// Fail the build before publication if the approved painter is absent from the gated
// chapter or its marker is included in static files. Never log private chapter bytes.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const protectedBundle="confidential/dist/chapter.js";
if (!existsSync("confidential/client/art.ts")) {
  if (process.env.VERCEL_ENV === "production" && process.env.SWY_INDEPENDENT_COPY !== "1") throw Error("[m016] Missing restored chapter.");
  console.log("[m016] Public-only preview: private output check skipped.");
  process.exit(0);
}
const marker=/"m016"|'m016'/;
if (!existsSync(protectedBundle) || !marker.test(readFileSync(protectedBundle,"utf8"))) {
  throw Error("[m016] Approved painter was not found in the protected chapter bundle.");
}
const walk=(dir)=>existsSync(dir)?readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]):[];
if (!existsSync(".next/static")) throw Error("[m016] Missing static build output.");
for(const file of [...walk(".next/static"),...walk("public")]){
  if (/\.(js|mjs|map|html|htm|json|txt|css)$/.test(file) && marker.test(readFileSync(file,"utf8"))) {
    throw Error("[m016] Character output detected outside the gated chapter. Build not published.");
  }
}
console.log("[m016] Protected chapter contains approved painter; no character marker in public static output.");
