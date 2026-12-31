import {test} from "node:test";
import assert from "node:assert/strict";
import {patch} from "./attach-after-restore.mjs";
const fake='/* M016 authorized sprite renderer */\nimport { paintKid as renderM016, kidTexture as textureM016 } from "@/m016/painter";\nrenderM016(c, looks, g, pose, view, cream);textureM016(scene, looks, g, pose, dir, cream);';
test("only swaps the approved import and is repeatable",()=>{
 const output=patch(fake);
 assert.equal(output,fake.replace("@/m016/painter","../../review/m017/art"));
 assert.equal(patch(output),output);
});
test("fails on stale or ambiguous inputs",()=>{
 for(const s of ["",fake+fake,fake.replace("view","other")])assert.throws(()=>patch(s));
});
