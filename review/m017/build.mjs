import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import {resolve} from 'node:path'
const e=process.env
if(e.SWY_VISUAL_PREVIEW!=='true'||e.VERCEL_ENV==='production'||e.CONTEXT==='production')throw Error('Isolated review only')
const root='review/m017/', out='m017-out/rehearsal-preview'
const css=(await postcss([tailwind({optimize:true})]).process(read('src/app/globals.css','utf8'),{from:resolve('src/app/globals.css')})).css
const replace=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Review anchor changed: '+a);return s.replace(a,()=>b)}
const result=await build({entryPoints:[root+'entry.tsx'],outdir:out,write:false,metafile:true,bundle:true,minify:true,jsx:'automatic',
 define:{'process.env.NODE_ENV':'"production"','process.env.SWY_REVIEW_BUILD':'"true"'},
 loader:{'.woff2':'dataurl','.woff':'dataurl'},
 plugins:[{name:'local-rehearsal',setup(b){
  b.onLoad({filter:/createGame\.ts$/},({path})=>({loader:'ts',contents:replace(read(path,'utf8'),'if (!room) {\n      const extra: Light[]',`const companion = this.registry.get("reviewLantern");
    if (companion?.visible) avatars.push({x:companion.x,y:companion.y-13,r:28,c:"warm",a:.48});
    if (!room) {
      const extra: Light[]`)}))
  b.onLoad({filter:/game-request\.ts$/},()=>({contents:'export {demoRequest as gameRequest} from "./demo-request"',loader:'ts'}))
  b.onLoad({filter:/Midnight\.tsx$/},({path})=>({loader:"tsx",contents:replace(read(path,"utf8"),"const automatic = reached", "const automatic = elapsed < 720000 && reached")}))
  b.onLoad({filter:/GameView\.tsx$/},({path})=>({loader:'tsx',contents:'import {attach} from "../../review/m017/stage";import {attachM010} from "@/m010/attach";\n'+replace(read(path,'utf8'),'game = createGame(host.current, b);','game = createGame(host.current, b); attachM010(game as import("phaser").Game); attach(game as import("phaser").Game,b);')}))
  b.onLoad({filter:/attach\.tsx$/},({path})=>({loader:'tsx',contents:replace(read(path,'utf8'),'review && window.location.pathname.startsWith("/rehearsal-preview")','review')}))
  b.onLoad({filter:/demo-request\.ts$/},({path})=>({loader:'ts',contents:read(path,'utf8')
    .replace('if (process.env.SWY_REVIEW_BUILD === "true") void import("@/m014/content")','if (false) void import("@/m014/content")')
    .replace('Date.now() - 1000;', 'Date.now() - 720000;')
    .replace('q.get("partner") === "off"','sessionStorage.getItem("m17solo")==="1"')
    .replaceAll('new URLSearchParams(w.location.search).get("as")','sessionStorage.getItem("m17role")')
    .replaceAll('new URLSearchParams(window.location.search).get("as")','sessionStorage.getItem("m17role")')
    .replace('around !== w && around.__swyDemo','false && around.__swyDemo')}))
 }}]})
if(Object.keys(result.metafile.inputs).some(p=>/src\/(db|app\/api)|confidential|m014\/content/.test(p)))throw Error('Unexpected dependency')
const get=ext=>result.outputFiles.find(f=>f.path.endsWith(ext)).text
mkdirSync(out,{recursive:true})
const html=read(root+'shell.html','utf8').replace('/*style*/',()=>css+get('.css')).replace('/*code*/',()=>get('.js').replace(/<\/script/gi,'<\\/script'))
write(out+'/index.html',html)
write('m017-out/index.html','<meta http-equiv="refresh" content="0;url=./rehearsal-preview/">')
