import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const original = [
  "export function paintKid(c: unknown, looks: unknown, g: unknown, pose: unknown, view: unknown, cream: unknown) { return 1; }",
  "export function kidTexture(scene: unknown, looks: unknown, g: unknown, pose: unknown, dir: unknown, cream = false) { return 2; }",
  "export function keepOtherOriginalArt() { return 'unchanged'; }",
].join("\n");
function fixture(text: string, fn: (file:string, root:string)=>void) {
  const root = mkdtempSync(join(tmpdir(),"m016-hook-")), file = join(root,"confidential/client/art.ts");
  try { mkdirSync(join(root,"confidential/client"),{recursive:true}); writeFileSync(file,text);fn(file,root); }
  finally { rmSync(root,{recursive:true,force:true}); }
}
const run = (root:string) => execFileSync(process.execPath,["scripts/apply-m016.mjs"],{env:{...process.env, SWY_M016_ROOT:root},stdio:"pipe"});
describe("M016 protected chapter build hook",()=>{
  it("delegates only the two painter functions and is idempotent",()=>fixture(original,(file,root)=>{
    run(root);const after=readFileSync(file,"utf8");
    expect(after).toContain("return renderM016(c, looks, g, pose, view, cream)");
    expect(after).toContain("return textureM016(scene, looks, g, pose, dir, cream)");
    expect(after).toContain("export function keepOtherOriginalArt() { return 'unchanged'; }");
    run(root);expect(readFileSync(file,"utf8")).toBe(after);
  }));
  it("fails without writing if the original contract changed",()=>fixture(original.replace("scene: unknown","unexpected: unknown"),(file,root)=>{
    const before=readFileSync(file,"utf8");expect(()=>run(root)).toThrow();expect(readFileSync(file,"utf8")).toBe(before);
  }));
});
