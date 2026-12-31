// M016 is a visual-only adapter applied after the authenticated chapter restoration.
// No client entry, server route, timing, state, or release encryption is changed.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
const root = process.env.SWY_M016_ROOT || process.cwd();
const file = join(root, "confidential/client/art.ts");
const marker = "/* M016 authorized sprite renderer */";
if (!existsSync(file)) {
  if (process.env.VERCEL_ENV === "production" && process.env.SWY_INDEPENDENT_COPY !== "1") throw Error("[m016] Restored chapter art is required.");
  console.log("[m016] Isolated public build: no chapter art available.");
  process.exit(0);
}
const source = readFileSync(file, "utf8");
if (source.includes(marker)) { console.log("[m016] Already connected."); process.exit(0); }
const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const plans = [
  {name:"paintKid", params:["c","looks","g","pose","view","cream"], call:"renderM016(c, looks, g, pose, view, cream)"},
  {name:"kidTexture", params:["scene","looks","g","pose","dir","cream"], call:"textureM016(scene, looks, g, pose, dir, cream)"},
];
const patches = plans.map(({name,params,call}) => {
  const nodes = sf.statements.filter(n => ts.isFunctionDeclaration(n) && n.name?.text===name && n.body);
  if (nodes.length!==1) throw Error("[m016] Expected one function: "+name);
  const node=nodes[0], got=node.parameters.map(p=>p.name.getText(sf));
  if (JSON.stringify(got)!==JSON.stringify(params)) throw Error("[m016] Signature changed: "+name);
  if (!node.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)) throw Error("[m016] Export changed: "+name);
  return {start:node.body.getStart(sf),end:node.body.end,text:"{ return "+call+"; }"};
});
let output=source;
for (const p of patches.sort((a,b)=>b.start-a.start)) output=output.slice(0,p.start)+p.text+output.slice(p.end);
output=marker+'\nimport { paintKid as renderM016, kidTexture as textureM016 } from "@/m016/painter";\n'+output;
writeFileSync(file, output);
console.log("[m016] Original chapter connected to approved M016 painter.");
