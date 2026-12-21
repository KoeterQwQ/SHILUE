#!/usr/bin/env node
// Dev-only layout inspector: prints geometry of a rendered demo page so layout
// can be reviewed without eyeballing the bitmap. Not part of the build output.
//   node tools/demo-guides/inspect-pages.mjs demo-starsea-01 [--full]
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { BASE_CSS, FONT_DIR, auditInPage, fontFaces, shell } from './shared.mjs';
import { IMAGES } from './meta.mjs';
import { starseaPages } from './starsea.mjs';
import { mistinnPages } from './mistinn.mjs';
import { tundraPages } from './tundra.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const TMP = path.join(__dirname, '.inspect');
const PAGES = { ...starseaPages, ...mistinnPages, ...tundraPages };
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const full = process.argv.includes('--full');
const selArg = process.argv.find((a) => a.startsWith('--sel='));
const sel = selArg ? selArg.slice('--sel='.length) : null;
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await fsp.mkdir(TMP, { recursive: true });
for (const img of IMAGES.filter((i) => ids.includes(i.id))) {
  const def = PAGES[img.id];
  if (!def) { console.log('missing page', img.id); continue; }
  const file = path.join(TMP, `${img.id}.html`);
  await fsp.writeFile(file, shell({ title: img.name, css: fontFaces(path.join(ROOT, FONT_DIR)) + BASE_CSS + def.css, html: def.html }), 'utf8');
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(100);
  const report = await page.evaluate(({ sel }) => {
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: +b.left.toFixed(1), y: +b.top.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), r: +b.right.toFixed(1), b: +b.bottom.toFixed(1) }; };
    const pg = document.querySelector('.page');
    const sections = [...pg.children].filter((el) => el.tagName.toLowerCase() !== 'svg' || el.classList.contains('sky') === false).map((el) => ({ tag: el.tagName.toLowerCase(), cls: el.getAttribute('class') || '', ...r(el) }));
    const blocks = [];
    const walker = document.createTreeWalker(pg, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || el.closest('defs,style')) continue;
      if (el.closest('[data-overlap-ignore]')) continue;
      if (seen.has(el)) continue;
      seen.add(el);
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 19.5) continue; // only "body-ish" text blocks
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter((x) => x.width > 1);
      if (!rects.length) continue;
      const lines = new Set(rects.map((x) => Math.round(x.top)));
      const box = { left: Math.min(...rects.map((x) => x.left)), top: Math.min(...rects.map((x) => x.top)), right: Math.max(...rects.map((x) => x.right)), bottom: Math.max(...rects.map((x) => x.bottom)) };
      blocks.push({ fs, lines: lines.size, text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 30), x: +box.left.toFixed(1), y: +box.top.toFixed(1), r: +box.right.toFixed(1), b: +box.bottom.toFixed(1) });
    }
    const boxes = sel ? [...pg.querySelectorAll(sel)].map((el) => ({ cls: (el.getAttribute('class') || el.tagName.toLowerCase()), text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 26), fs: getComputedStyle(el).fontSize, ...r(el) })) : [];
    return { sections, blocks, boxes };
  }, { sel });
  const audit = await page.evaluate(auditInPage);
  console.log(`\n══ ${img.id} · ${img.name} ══`);
  for (const s of report.sections) console.log(`  [${s.tag}.${s.cls}]  y ${s.y} → ${s.b}  (h ${s.h})   x ${s.x} → ${s.r} (w ${s.w})`);
  console.log('  ── body text lines (≥19.5px) ──');
  for (const b of report.blocks) console.log(`  ${String(b.fs).padStart(4)}px L${b.lines}  x${b.x}→${b.r} y${b.y}→${b.b}  "${b.text}"`);
  if (report.boxes.length) { console.log('  ── boxes ──'); for (const b of report.boxes) console.log(`  [${b.cls}] ${b.fs}  x${b.x}→${b.r} (w${b.w}) y${b.y}→${b.b} (h${b.h})  "${b.text}"`); }
  if (audit.issues.length) { console.log('  ── audit ──'); for (const it of audit.issues) console.log(`  ! [${it.type}] ${it.msg}`); }
}
await browser.close();
await fsp.rm(TMP, { recursive: true, force: true });
