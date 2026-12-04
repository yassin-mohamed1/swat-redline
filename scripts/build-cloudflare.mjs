import { copyFile, mkdir, rm } from "node:fs/promises";

const output = new URL("../dist/", import.meta.url);
const staticFiles = [
  "index.html",
  "swat-redline-logo.svg",
  "bot-command-center.html",
  "bot-command-center-app.js",
  "bot-command-center-launcher.js",
  "redline-operator-template.png",
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const file of staticFiles) {
  await copyFile(new URL(`../${file}`, import.meta.url), new URL(file, output));
}

console.log(`Cloudflare static assets prepared: ${staticFiles.length} files.`);
