import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const root=process.cwd();
async function walk(directory){const entries=await readdir(join(root,directory),{withFileTypes:true});const output=[];for(const entry of entries){const path=join(directory,entry.name);if(entry.isDirectory())output.push(...await walk(path));else if(entry.isFile())output.push(path);}return output;}
function checkModule(path,source){const result=spawnSync(process.execPath,["--input-type=module","--check"],{input:source,encoding:"utf8"});if(result.status!==0)throw new Error("JavaScript syntax error in "+path+":\n"+(result.stderr||result.stdout));}
const sourceFiles=[...(await walk("api")).filter(p=>p.endsWith(".js")),...(await walk("lib")).filter(p=>p.endsWith(".js")),"cloudflare/worker.js"];
for(const path of sourceFiles)checkModule(path,await readFile(join(root,path),"utf8"));
const html=await readFile(join(root,"index.html"),"utf8");const inlineScripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/\bsrc\s*=/.test(m[1])&&m[2].trim());if(!inlineScripts.length)throw new Error("No inline application script found in index.html.");for(let i=0;i<inlineScripts.length;i++)checkModule("index.html inline script #"+(i+1),inlineScripts[i][2]);
const wrangler=await readFile(join(root,"wrangler.toml"),"utf8");for(const required of ['name = "swat-redline"','main = "cloudflare/worker.js"','binding = "ASSETS"','run_worker_first = true'])if(!wrangler.includes(required))throw new Error("wrangler.toml is missing: "+required);
const embedded=await readFile(join(root,"cloudflare/index-html-source.js"),"utf8");if(!/portalHtmlGzipBase64\s*=\s*"[A-Za-z0-9+/=]+"/.test(embedded))throw new Error("Embedded portal HTML is missing.");
const migrations=(await walk("supabase/migrations")).filter(p=>p.endsWith(".sql"));const versions=migrations.map(p=>p.split("/").pop().split("_")[0]);if(new Set(versions).size!==versions.length)throw new Error("Duplicate migration version.");
console.log("Cloudflare source validation passed.");console.log("API/library/Worker modules checked: "+sourceFiles.length);console.log("Inline portal scripts checked: "+inlineScripts.length);console.log("Supabase migrations checked: "+migrations.length);