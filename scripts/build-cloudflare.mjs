import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const output = new URL("../dist/", import.meta.url);
const staticFiles = [
  "index.html",
  "ops-ai-ui.js",
  "sheriff-points-ui.js",
  "redline-design-v4.css",
  "redline-design-v4.js",
  "swat-redline-logo.svg",
  "redline-command-identity.png",
  "redline-command-icon-32-v2.png",
  "redline-command-icon-180-v2.png",
  "redline-command-icon-192-v2.png",
  "redline-command-icon-512-v2.png",
  "redline-command-icon-512-maskable-v2.png",
  "favicon.ico",
  "site.webmanifest",
  "bot-command-center.html",
  "bot-command-center-app.js",
  "bot-command-center-launcher.js",
  "redline-operator-template.png",
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const file of staticFiles) {
  const source = new URL(`../${file}`, import.meta.url);
  const destination = new URL(file, output);
  if (file === "index.html") {
    // The live portal overlay matches line-sensitive sections of the original Windows page.
    const html = await readFile(source, "utf8");
    await writeFile(destination, html.replace(/\r?\n/g, "\r\n"));
  } else {
    await copyFile(source, destination);
  }
}

console.log(`Cloudflare static assets prepared: ${staticFiles.length} files.`);
