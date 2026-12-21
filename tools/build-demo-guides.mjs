#!/usr/bin/env node
// Builds the 10 fictional sample guide screenshots, the demo manifest, and the
// contact sheet used for visual QA.
//
//   node tools/build-demo-guides.mjs
//   node tools/build-demo-guides.mjs --only=demo-starsea-01,demo-starsea-02
//   node tools/build-demo-guides.mjs --no-contact
//   node tools/build-demo-guides.mjs --allow-issues
//
// Requires: Node 18+, playwright-core (already in devDependencies) and a local
// Chrome/Chromium. Override the browser with CHROME_PATH if needed.
// No network access is used; fonts come from app/assets/fonts.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { BASE_CSS, FONT_DIR, auditInPage, fontFaces, shell } from './demo-guides/shared.mjs';
import { BOOKS, IMAGES } from './demo-guides/meta.mjs';
import { starseaPages } from './demo-guides/starsea.mjs';
import { mistinnPages } from './demo-guides/mistinn.mjs';
import { tundraPages } from './demo-guides/tundra.mjs';
import { buildContactSheetHtml } from './demo-guides/contact-sheet.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'app', 'assets', 'demo');
const FONT_ABS = path.join(ROOT, FONT_DIR);
const PREVIEW_DIR = path.join(ROOT, 'preview');
const PREVIEW_FILE = path.join(PREVIEW_DIR, 'demo-contact-sheet.jpg');
const TMP_DIR = path.join(__dirname, 'demo-guides', '.render');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const VIEWPORT = { width: 900, height: 1200 };
const JPEG_QUALITY = 90;

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const onlyArg = argv.find((a) => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean) : null;
const allowIssues = flag('allow-issues');
const noContact = flag('no-contact');

const PAGES = { ...starseaPages, ...mistinnPages, ...tundraPages };

function assert(cond, message) {
  if (!cond) {
    console.error(`\n[build-demo-guides] ${message}`);
    process.exit(1);
  }
}

function validateInputs(targetIds) {
  assert(fs.existsSync(CHROME), `Chrome not found at ${CHROME}. Set CHROME_PATH to a local Chrome/Chromium executable.`);
  assert(fs.existsSync(path.join(FONT_ABS, 'ZCOOLXiaoWei-Regular.ttf')), 'Missing app/assets/fonts/ZCOOLXiaoWei-Regular.ttf');
  assert(fs.existsSync(path.join(FONT_ABS, 'SpaceGrotesk-Variable.ttf')), 'Missing app/assets/fonts/SpaceGrotesk-Variable.ttf');
  assert(BOOKS.length === 3, 'Expected exactly 3 demo books');
  assert(IMAGES.length === 10, 'Expected exactly 10 demo images');
  const bookIds = new Set(BOOKS.map((b) => b.id));
  const imageIds = new Set();
  const files = new Set();
  for (const img of IMAGES) {
    assert(bookIds.has(img.bookId), `Unknown bookId ${img.bookId}`);
    assert(!imageIds.has(img.id), `Duplicate image id ${img.id}`);
    assert(!files.has(img.file), `Duplicate file name ${img.file}`);
    imageIds.add(img.id);
    files.add(img.file);
    assert(/^[a-z0-9-]+\.jpg$/.test(img.file), `file must be a bare .jpg filename: ${img.file}`);
    assert(img.width === 900 && img.height === 1200, `Unexpected dimensions for ${img.id}`);
    if (!targetIds || targetIds.has(img.id)) assert(PAGES[img.id], `No renderer registered for ${img.id}`);
    assert(img.ageHours >= 1 && img.ageHours <= 60, `ageHours out of range for ${img.id}`);
  }
  for (const book of BOOKS) {
    const orders = IMAGES.filter((i) => i.bookId === book.id).map((i) => i.order).sort((a, b) => a - b);
    const expected = orders.map((_, i) => i + 1);
    assert(JSON.stringify(orders) === JSON.stringify(expected), `order values for ${book.id} must be 1..n, got ${orders.join(',')}`);
  }
}

function buildManifest() {
  return {
    books: BOOKS.map(({ id, title, color, ageDays }) => ({ id, title, color, ageDays })),
    images: IMAGES.map(({ id, bookId, name, note, file, width, height, order, ageHours }) => ({
      id, bookId, name, note, file, width, height, order, ageHours,
    })),
  };
}

async function renderPage(page, img, def) {
  const css = fontFaces(FONT_ABS) + BASE_CSS + def.css;
  const html = shell({ title: `${img.name} — 拾略示例攻略图`, css, html: def.html });
  const tmpFile = path.join(TMP_DIR, `${img.id}.html`);
  await fsp.writeFile(tmpFile, html, 'utf8');
  await page.goto(pathToFileURL(tmpFile).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(140);

  const audit = await page.evaluate(auditInPage);
  const fontsOk = await page.evaluate(() => ({
    xiaowei: document.fonts.check('24px "ZCOOL XiaoWei"'),
    grotesk: document.fonts.check('24px "Space Grotesk"'),
  }));
  const outFile = path.join(OUT_DIR, img.file);
  await page.screenshot({ path: outFile, type: 'jpeg', quality: JPEG_QUALITY, clip: { x: 0, y: 0, ...VIEWPORT } });
  const stat = await fsp.stat(outFile);
  return { audit, fontsOk, bytes: stat.size, outFile };
}

async function renderContactSheet(browser) {
  const html = buildContactSheetHtml({ books: BOOKS, images: IMAGES, outDir: OUT_DIR, fontDir: FONT_ABS });
  const tmpFile = path.join(TMP_DIR, 'contact-sheet.html');
  await fsp.writeFile(tmpFile, html, 'utf8');
  const page = await browser.newPage({ viewport: { width: 1700, height: 1100 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(tmpFile).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((im) => im.complete && im.naturalWidth > 0));
  await page.waitForTimeout(120);
  const size = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
  await fsp.mkdir(PREVIEW_DIR, { recursive: true });
  await page.screenshot({ path: PREVIEW_FILE, type: 'jpeg', quality: 88, fullPage: true });
  await page.close();
  const stat = await fsp.stat(PREVIEW_FILE);
  return { size, bytes: stat.size };
}

async function main() {
  const targetIds = only ? new Set(only) : null;
  validateInputs(targetIds);
  await fsp.mkdir(OUT_DIR, { recursive: true });
  await fsp.mkdir(TMP_DIR, { recursive: true });
  const targetImages = only ? IMAGES.filter((i) => only.includes(i.id)) : IMAGES;
  if (only) assert(targetImages.length > 0, `--only matched no image ids: ${only.join(', ')}`);

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text'],
  });
  let problems = 0;
  const rows = [];
  try {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    const page = await context.newPage();
    for (const img of targetImages) {
      const def = PAGES[img.id];
      const t0 = Date.now();
      const res = await renderPage(page, img, def);
      const ms = Date.now() - t0;
      const issues = [...res.audit.issues];
      if (def.css.includes('ZCOOL XiaoWei') && !res.fontsOk.xiaowei) issues.push({ type: 'font-missing', msg: 'ZCOOL XiaoWei is referenced but not loaded' });
      if (def.css.includes('Space Grotesk') && !res.fontsOk.grotesk) issues.push({ type: 'font-missing', msg: 'Space Grotesk is referenced but not loaded' });
      const kb = (res.bytes / 1024).toFixed(0);
      rows.push({ id: img.id, file: img.file, kb: res.bytes / 1024, ms, issues });
      problems += issues.length;
      console.log(`\n● ${img.id}  →  app/assets/demo/${img.file}  ${kb} KB  (${ms} ms)`);
      if (issues.length === 0) {
        console.log('  audit: clean');
      } else {
        for (const it of issues) console.log(`  ! [${it.type}] ${it.msg}`);
      }
      await page.waitForTimeout(40);
    }
    await context.close();

    // Manifest is always written from the single source of truth in meta.mjs.
    const manifest = buildManifest();
    const manifestPath = path.join(OUT_DIR, 'manifest.json');
    await fsp.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    if (!noContact) {
      const cs = await renderContactSheet(browser);
      console.log(`\n● contact sheet  →  preview/demo-contact-sheet.jpg  ${(cs.bytes / 1024).toFixed(0)} KB  (${cs.size.width}×${cs.size.height})`);
    }
  } finally {
    await browser.close();
    await fsp.rm(TMP_DIR, { recursive: true, force: true });
  }

  console.log('\n──────── demo guides summary ────────');
  for (const r of rows) console.log(`${r.file.padEnd(16)} ${String(Math.round(r.kb)).padStart(4)} KB  ${r.issues.length ? r.issues.length + ' issue(s)' : 'OK'}`);
  console.log(`manifest: app/assets/demo/manifest.json  (${IMAGES.length} images / ${BOOKS.length} books)`);
  if (problems > 0) {
    console.log(`\n${problems} layout audit issue(s) found.` + (allowIssues ? ' (allowed by --allow-issues)' : ' Fix them, or rerun with --allow-issues for a quick preview.'));
    if (!allowIssues) process.exitCode = 1;
  } else {
    console.log('\nAll layout audits clean.');
  }
}

main().catch((err) => {
  console.error('\n[build-demo-guides] failed:', err);
  process.exit(1);
});
