import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("audit rows only render while the audit page is visible", () => {
  const logging = html.slice(html.indexOf("function log("), html.indexOf("function loadAuditLog()"));
  const auditLoader = html.slice(html.indexOf("function loadAuditLog()"), html.indexOf("function fmtTime("));

  assert.match(logging, /if\(isPortalPageActive\('audit'\)\)renderAudit\(\);/);
  assert.match(auditLoader, /if\(isPortalPageActive\('audit'\)\)renderAudit\(\);/);
  assert.match(html, /if\(page==='audit'&&currentCanAdmin\)\{renderAudit\(\);loadAuditLog\(\);\}/);
});

test("initial dashboard render does not wait for the audit-history request", () => {
  assert.match(html, /if\(currentCanAdmin\)void loadAuditLog\(\);/);
  assert.doesNotMatch(html, /if\(currentCanAdmin\)await loadAuditLog\(\);/);
});

test("background audit refresh is limited to visible dashboard and audit pages", () => {
  assert.match(html, /setInterval\(\(\)=>\{pullSharedState\(false\);if\(currentCanAdmin&&\(isPortalPageActive\('dashboard'\)\|\|isPortalPageActive\('audit'\)\)&&document\.visibilityState!=='hidden'\)loadAuditLog\(\);\},15000\);/);
});

test("saved-message refreshes queue behind an in-flight list request", () => {
  const loader = html.slice(html.indexOf("async function loadDiscordSavedMessages()"), html.indexOf("async function loadDiscordMessageChannels("));

  assert.match(loader, /if\(discordSavedMessagesLoadPromise\)\{\s*discordSavedMessagesReloadQueued=true;\s*return discordSavedMessagesLoadPromise;/);
  assert.match(loader, /do\{[\s\S]*\}while\(discordSavedMessagesReloadQueued\);/);
});

test("public logo hydration loads only the image for the active auth screen", () => {
  const start = html.indexOf("let portalAuthState='pending';");
  const end = html.indexOf("function safeSiteImageUrl", start);
  const loader = html.slice(start, end);
  const settings = html.slice(html.indexOf("function applySiteSettings()"), html.indexOf("const BLOCKED_AUTOMATIC_NOTIFICATION_CHANNEL_ID"));

  assert.ok(start >= 0 && end > start);
  assert.match(loader, /if\(splash&&!splash\.classList\.contains\('is-leaving'\)\)setSiteImageSrc\('\.splash-emblem img',imgs\.logoLoading\)/);
  assert.match(loader, /portalAuthState==='authenticated'\)setSiteImageSrc\('\.brand img',imgs\.logoSidebar\)/);
  assert.match(loader, /portalAuthState==='unauthenticated'\)setSiteImageSrc\('\.auth-mark img',imgs\.logoLogin\)/);
  assert.match(loader, /siteSettings\.siteImages=\{\.\.\.\(siteSettings\.siteImages\|\|\{\}\),\.\.\.\(d\.siteImages\|\|\{\}\)\};applyVisibleSiteLogos\(\)/);
  assert.match(settings, /applyVisibleSiteLogos\(\)/);
  assert.doesNotMatch(settings, /sidebarLogo\.src=|loadingLogo\.src=|loginLogo\.src=/);
});
