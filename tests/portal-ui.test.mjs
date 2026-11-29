import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("portal language preference is restored and saved per browser", () => {
  assert.match(source, /function readPortalLanguagePreference\(\)/);
  assert.match(source, /localStorage\.getItem\('redline_language'\)==='en'\?'en':'ar'/);
  assert.match(source, /localStorage\.setItem\('redline_language',nextLanguage\)/);
});

test("the English dictionary includes key administration and workflow labels", () => {
  const match = source.match(/Object\.assign\(PORTAL_TRANSLATIONS, (\{[^\n]*\})\);\nportalTranslationEntries\.splice/);
  assert.ok(match, "the final translation extension must be included before the translation index is rebuilt");
  const translations = JSON.parse(match[1]);
  assert.equal(translations["حالة ربط GitHub"], "GitHub connection status");
  assert.equal(translations["هوية Discord"], "Discord identity");
  assert.equal(translations["يومان"], "Two days");
  assert.equal(translations["لا توجد سجلات مطابقة لهذا الاختيار."], "No records match this selection.");
  assert.equal(translations["تاريخ بداية الإجازة *"], "Leave start date *");
  assert.equal(translations["الرتبة الرسمية في المدينة (City Rank)"], "Official in-city rank (City Rank)");
  assert.equal(translations["اختيار قالب استقالة جديد أو استبدال القالب الحالي (PNG شفاف)"], "Choose a new resignation template or replace the current one (transparent PNG)");
});

test("operation dates and report print layout follow the selected interface language", () => {
  assert.match(source, /locale=english\?'en-US':'ar-SA'/);
  assert.match(source, /lang=english\?'en':'ar',dir=english\?'ltr':'rtl'/);
  assert.match(source, /Report Summary/);
  assert.match(source, /ملخص التقرير/);
});

test("responsive layout contains overflow and keyboard-focus guardrails", () => {
  assert.match(source, /\.tablewrap\{max-width:100%;overflow-x:auto/);
  assert.match(source, /button:focus-visible,a:focus-visible,input:focus-visible/);
  assert.match(source, /@media\(max-width:720px\)/);
  assert.ok(source.includes('document.visibilityState==='));
  assert.ok(source.includes("activePage==='page-dashboard'"));
  assert.ok(source.includes("activePage==='page-audit'"));
});

test("person directory thumbnails use lazy loading", () => {
  assert.match(source, /<img loading="lazy" decoding="async" src=/);
});
