import { mkdir, copyFile } from "node:fs/promises";
import { dirname, join } from "node:path";
const root=process.cwd();const output=join(root,"public");
const files=[["swat-redline-logo.svg","swat-redline-logo.svg"],["swat-redline-logo.jpg","swat-redline-logo.jpg"],["swat-redline-logo-new.jpg","swat-redline-logo-new.jpg"],["redline-operator-template.png","redline-operator-template.png"],["redline-operator-template.png","unit-operator-template.png"],["bot-command-center-launcher.js","bot-command-center-launcher.js"]];
await mkdir(output,{recursive:true});
for(const [source,destination] of files){const target=join(output,destination);await mkdir(dirname(target),{recursive:true});await copyFile(join(root,source),target);}
console.log("Prepared "+files.length+" Cloudflare static assets.");
