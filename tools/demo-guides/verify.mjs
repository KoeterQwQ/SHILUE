#!/usr/bin/env node
// Independent artifact check for the demo guide set (no browser, no extra deps).
//   node tools/demo-guides/verify.mjs
// Validates manifest shape, the single-source metadata, JPEG headers/EOI,
// dimensions, file sizes and the contact sheet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS, IMAGES } from './meta.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DEMO = path.join(ROOT, 'app', 'assets', 'demo');
const SHEET = path.join(ROOT, 'preview', 'demo-contact-sheet.jpg');
const BOOK_KEYS = ['id', 'title', 'color', 'ageDays'];
const IMAGE_KEYS = ['id', 'bookId', 'name', 'note', 'file', 'width', 'height', 'order', 'ageHours'];

let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.error('  FAIL: ' + msg); } return cond; };

function jpegInfo(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('not a JPEG (missing SOI)');
  let i = 2, dims = null, adobe = false;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    if (m === 0xd9) break;
    const len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      dims = { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), components: buf[i + 9] };
    }
    if (m === 0xe0 && buf.slice(i + 4, i + 9).toString('latin1') === 'JFIF\0') adobe = false;
    i += 2 + len;
  }
  const eoi = buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9;
  return { ...dims, eoi, size: buf.length };
}

console.log('── manifest ──');
const manifestPath = path.join(DEMO, 'manifest.json');
ok(fs.existsSync(manifestPath), 'manifest.json missing');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
ok(JSON.stringify(Object.keys(manifest)) === JSON.stringify(['books', 'images']), 'top-level keys must be exactly books, images');
ok(Array.isArray(manifest.books) && Array.isArray(manifest.images), 'books/images must be arrays');
ok(manifest.books.length === 3, 'expected 3 books');
ok(manifest.images.length === 10, 'expected 10 images');
ok(JSON.stringify(manifest.books) === JSON.stringify(BOOKS), 'manifest.books differs from meta.mjs');
ok(JSON.stringify(manifest.images) === JSON.stringify(IMAGES), 'manifest.images differs from meta.mjs');
const bookIds = new Set();
for (const b of manifest.books) {
  ok(JSON.stringify(Object.keys(b)) === JSON.stringify(BOOK_KEYS), `book keys wrong: ${JSON.stringify(Object.keys(b))}`);
  ok(/^#[0-9A-F]{6}$/.test(b.color), `bad color ${b.color}`);
  ok(Number.isInteger(b.ageDays) && b.ageDays >= 0, `bad ageDays for ${b.id}`);
  bookIds.add(b.id);
}
const ids = new Set(), files = new Set();
for (const im of manifest.images) {
  ok(JSON.stringify(Object.keys(im)) === JSON.stringify(IMAGE_KEYS), `image keys wrong for ${im.id}`);
  ok(!ids.has(im.id), `duplicate id ${im.id}`); ids.add(im.id);
  ok(bookIds.has(im.bookId), `unknown bookId ${im.bookId}`);
  ok(!files.has(im.file), `duplicate file ${im.file}`); files.add(im.file);
  ok(/^[a-z0-9-]+\.jpg$/.test(im.file), `file must be bare .jpg name: ${im.file}`);
  ok(im.width === 900 && im.height === 1200, `manifest size wrong for ${im.id}`);
  ok(Number.isInteger(im.ageHours) && im.ageHours >= 1 && im.ageHours <= 60, `ageHours out of 1–60 for ${im.id}`);
}
for (const b of manifest.books) {
  const ims = manifest.images.filter((i) => i.bookId === b.id);
  ok(ims.length >= 1, `book ${b.id} has no images`);
  ok(JSON.stringify(ims.map((i) => i.order).sort((a, c) => a - c)) === JSON.stringify(ims.map((_, i) => i + 1)), `order must be 1..n inside ${b.id}`);
}
ok(manifest.books.map((b) => manifest.images.filter((i) => i.bookId === b.id).length).join(',') === '4,3,3', 'expected 4/3/3 images per book');

console.log('── images (app/assets/demo) ──');
let total = 0;
for (const im of manifest.images) {
  const p = path.join(DEMO, im.file);
  if (!ok(fs.existsSync(p), `missing ${im.file}`)) continue;
  const info = jpegInfo(fs.readFileSync(p));
  const kb = info.size / 1024;
  total += info.size;
  ok(info.width === 900 && info.height === 1200, `${im.file}: JPEG is ${info.width}x${info.height}`);
  ok(info.components === 3, `${im.file}: expected YCbCr 3-component JPEG, got ${info.components}`);
  ok(info.eoi, `${im.file}: missing EOI marker`);
  ok(kb >= 150 && kb <= 400, `${im.file}: size ${kb.toFixed(0)}KB outside 150–400KB target`);
  console.log(`  ${im.file.padEnd(16)} ${String(info.width).padStart(4)}×${info.height}  ${kb.toFixed(1).padStart(5)} KB  EOI=${info.eoi ? 'ok' : 'MISSING'}  order=${im.order}  ageHours=${im.ageHours}`);
}
console.log(`  total JPEG payload: ${(total / 1024 / 1024).toFixed(2)} MB`);

console.log('── contact sheet ──');
if (ok(fs.existsSync(SHEET), 'preview/demo-contact-sheet.jpg missing')) {
  const info = jpegInfo(fs.readFileSync(SHEET));
  ok(info.width === 1700 && info.height > 1000, `unexpected contact sheet size ${info.width}x${info.height}`);
  ok(info.eoi, 'contact sheet missing EOI');
  console.log(`  preview/demo-contact-sheet.jpg  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
}

console.log('── manifest summary ──');
for (const b of manifest.books) console.log(`  ${b.id}  ${b.title}  ${b.color}  ageDays=${b.ageDays}  images=${manifest.images.filter((i) => i.bookId === b.id).length}`);
if (failed) { console.error(`\n${failed} check(s) FAILED`); process.exit(1); }
console.log('\nAll demo guide artifact checks passed.');
