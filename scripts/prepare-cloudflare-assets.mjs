import { mkdir, copyFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const root = process.cwd();
const output = join(root, "public");
const publicOrigin = String(
  process.env.SITE_URL || "https://swat-redline.swat-redline.workers.dev"
).replace(/\/+$/, "");

const trackedFiles = [
  ["swat-redline-logo.svg", "swat-redline-logo.svg"],
  ["swat-redline-logo.jpg", "swat-redline-logo.jpg"],
  ["swat-redline-logo-new.jpg", "swat-redline-logo-new.jpg"],
  ["redline-operator-template.png", "redline-operator-template.png"],
  ["bot-command-center-launcher.js", "bot-command-center-launcher.js"]
];

await mkdir(output, { recursive: true });
for (const [source, destination] of trackedFiles) {
  const target = join(output, destination);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(join(root, source), target);
}

// This image is maintained in the existing Cloudflare asset store, not in Git.
// Preserve the exact production template; never substitute the welcome banner.
const templateUrl = publicOrigin + "/unit-operator-template.png";
const response = await fetch(templateUrl, {
  redirect: "error",
  signal: AbortSignal.timeout(20000),
  headers: { Accept: "image/png" }
});
if (!response.ok) {
  throw new Error("Could not retrieve the existing unit card template from Cloudflare (HTTP " + response.status + "). Deployment stopped before uploading assets.");
}
const mimeType = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
if (mimeType !== "image/png") {
  throw new Error("The existing unit card template did not return image/png. Deployment stopped to avoid replacing it with an incorrect asset.");
}
const template = new Uint8Array(await response.arrayBuffer());
const isPng = template.length >= 8 &&
  template[0] === 0x89 && template[1] === 0x50 &&
  template[2] === 0x4e && template[3] === 0x47 &&
  template[4] === 0x0d && template[5] === 0x0a &&
  template[6] === 0x1a && template[7] === 0x0a;
if (!isPng || template.length > 12 * 1024 * 1024) {
  throw new Error("The existing unit card template is not a valid PNG or exceeds 12 MB. Deployment stopped before uploading assets.");
}
await writeFile(join(output, "unit-operator-template.png"), template);

console.log("Prepared " + (trackedFiles.length + 1) + " Cloudflare static assets, including the preserved production unit card template.");
