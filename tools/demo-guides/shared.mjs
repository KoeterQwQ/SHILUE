// Shared rendering helpers for the demo guide builder.
// Everything visual is hand-written HTML/CSS/SVG; no network or third-party art.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** @font-face block pointing at the app's bundled fonts via absolute file URLs. */
export function fontFaces(fontDir) {
  const url = (name) => pathToFileURL(path.join(fontDir, name)).href;
  return `
@font-face{font-family:'ZCOOL XiaoWei';src:url('${url('ZCOOLXiaoWei-Regular.ttf')}') format('truetype');font-weight:400;font-style:normal;font-display:block;}
@font-face{font-family:'Space Grotesk';src:url('${url('SpaceGrotesk-Variable.ttf')}') format('truetype');font-weight:300 700;font-style:normal;font-display:block;}
`;
}

export const FONT_DIR = 'app/assets/fonts';

export const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
html,body{width:900px;height:1200px;overflow:hidden;background:#0a0a0a;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;}
body{font-family:"Microsoft YaHei","Microsoft YaHei UI","PingFang SC",sans-serif;}
img,svg{display:block;}
.page{position:relative;width:900px;height:1200px;overflow:hidden;}
.page *{min-width:0;}
.num{font-family:'Space Grotesk','Microsoft YaHei',sans-serif;font-variant-numeric:tabular-nums;}
`;

/** Deterministic pseudo-random generator (mulberry32) for stars / grain / dots. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Scatter a starfield as an inline SVG string (decorative). */
export function starfield(seed, w, h, count, colors = ['#F2EDDF', '#D2F26B', '#9FB4C0']) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = (r() * w).toFixed(1);
    const y = (r() * h).toFixed(1);
    const rad = (0.45 + r() * r() * 1.35).toFixed(2);
    const c = colors[Math.floor(r() * colors.length)];
    const o = (0.14 + r() * 0.5).toFixed(2);
    out += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${c}" opacity="${o}"/>`;
  }
  // a few four-point sparkles
  for (let i = 0; i < Math.max(3, Math.round(count / 14)); i++) {
    const x = 20 + r() * (w - 40);
    const y = 20 + r() * (h - 40);
    const s = 3 + r() * 3.2;
    out += `<path d="M${x.toFixed(1)} ${(y - s).toFixed(1)}L${(x + s * 0.22).toFixed(1)} ${(y - s * 0.22).toFixed(1)}L${(x + s).toFixed(1)} ${y.toFixed(1)}L${(x + s * 0.22).toFixed(1)} ${(y + s * 0.22).toFixed(1)}L${x.toFixed(1)} ${(y + s).toFixed(1)}L${(x - s * 0.22).toFixed(1)} ${(y + s * 0.22).toFixed(1)}L${(x - s).toFixed(1)} ${y.toFixed(1)}L${(x - s * 0.22).toFixed(1)} ${(y - s * 0.22).toFixed(1)}Z" fill="${colors[i % colors.length]}" opacity=".6"/>`;
  }
  return `<svg class="sky" aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

/**
 * Runs inside the rendered page. Returns a list of layout problems:
 *  - page not 900x1200 or scrollable
 *  - HTML elements poking outside the page
 *  - clipped content on overflow:hidden boxes
 *  - text below 16px
 *  - overlapping text boxes from unrelated elements
 *  - children escaping [data-fit] containers
 */
export function auditInPage() {
  const W = 900, H = 1200;
  const issues = [];
  const push = (type, msg) => { if (issues.length < 120) issues.push({ type, msg }); };
  const page = document.querySelector('.page');
  if (!page) return { issues: [{ type: 'no-page', msg: '.page missing' }], fonts: [] };
  const pr = page.getBoundingClientRect();
  if (Math.round(pr.width) !== W || Math.round(pr.height) !== H) push('page-size', `page ${pr.width}x${pr.height}`);
  if (page.scrollWidth > W + 1 || page.scrollHeight > H + 1) push('page-scroll', `scroll ${page.scrollWidth}x${page.scrollHeight}`);
  const de = document.documentElement;
  if (de.scrollWidth > W + 1 || de.scrollHeight > H + 1) push('doc-scroll', `doc scroll ${de.scrollWidth}x${de.scrollHeight}`);
  const docBody = document.body;
  if (docBody.scrollWidth > W + 1 || docBody.scrollHeight > H + 1) push('body-scroll', `body scroll ${docBody.scrollWidth}x${docBody.scrollHeight}`);

  const label = (el) => {
    const cls = el.getAttribute && el.getAttribute('class');
    let s = `<${el.tagName.toLowerCase()}${cls ? ' .' + String(cls).split(/\s+/).slice(0, 2).join('.') : ''}>`;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue.trim()).join(' ');
    if (own) s += ` "${own.slice(0, 16)}"`;
    return s;
  };
  const skip = (el) => el.closest('defs,style,title,desc,[data-audit-ignore]');

  const all = [...page.querySelectorAll('*')];
  for (const el of all) {
    if (skip(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const isSvgChild = el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg';
    if (!isSvgChild && r.left < -1.5 || !isSvgChild && r.top < -1.5 || !isSvgChild && r.right > W + 1.5 || !isSvgChild && r.bottom > H + 1.5) {
      push('out-of-page', `${label(el)} @ ${r.left.toFixed(1)},${r.top.toFixed(1)} → ${r.right.toFixed(1)},${r.bottom.toFixed(1)}`);
    }
    // SVG text must sit fully inside its own viewport, otherwise glyphs get clipped silently.
    if (el instanceof SVGTextElement) {
      const svg = el.closest('svg');
      if (svg) {
        const sr = svg.getBoundingClientRect();
        if (r.left < sr.left - 1.5 || r.right > sr.right + 1.5 || r.top < sr.top - 1.5 || r.bottom > sr.bottom + 1.5) {
          push('svg-text-clip', `${label(el)} text ${r.left.toFixed(1)},${r.top.toFixed(1)}→${r.right.toFixed(1)},${r.bottom.toFixed(1)} vs svg ${sr.left.toFixed(1)},${sr.top.toFixed(1)}→${sr.right.toFixed(1)},${sr.bottom.toFixed(1)}`);
        }
      }
    }
    if (el instanceof HTMLElement) {
      const ox = cs.overflowX, oy = cs.overflowY;
      const hideX = ox === 'hidden' || ox === 'clip', hideY = oy === 'hidden' || oy === 'clip';
      if ((hideX || hideY) && !el.hasAttribute('data-allow-clip')) {
        if (hideY && el.scrollHeight > el.clientHeight + 2) push('clip-y', `${label(el)} scrollH ${el.scrollHeight} > clientH ${el.clientHeight}`);
        if (hideX && el.scrollWidth > el.clientWidth + 2) push('clip-x', `${label(el)} scrollW ${el.scrollWidth} > clientW ${el.clientWidth}`);
      }
    }
  }

  // [data-fit] panels: every visible descendant must live inside the box.
  for (const box of page.querySelectorAll('[data-fit]')) {
    const br = box.getBoundingClientRect();
    if (box.scrollHeight > box.clientHeight + 2 || box.scrollWidth > box.clientWidth + 2) {
      push('fit-scroll', `${label(box)} inner scroll ${box.scrollWidth}x${box.scrollHeight} vs ${box.clientWidth}x${box.clientHeight}`);
    }
    for (const el of box.querySelectorAll('*')) {
      if (skip(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg' && el.closest('svg') !== null) {
        // decorated SVG children may be clipped by the svg viewport on purpose
        if (el.closest('[data-allow-svg-clip]')) continue;
      }
      const over = Math.max(br.left - r.left, br.top - r.top, r.right - br.right, r.bottom - br.bottom);
      if (over > 2.5) push('fit-escape', `${label(el)} escapes [data-fit] ${label(box)} by ${over.toFixed(1)}px`);
    }
  }

  // Text nodes -> font-size + rect collection.
  const textRects = [];
  const seenSmall = new Set();
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const value = node.nodeValue;
    if (!value || !value.trim()) continue;
    const el = node.parentElement;
    if (!el || skip(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const fs = parseFloat(cs.fontSize);
    if (fs < 15.6 && !seenSmall.has(el)) {
      seenSmall.add(el);
      push('small-text', `${fs.toFixed(1)}px ${label(el)}`);
    }
    if (el.closest('[data-overlap-ignore]')) continue;
    let group = el;
    // Treat inline formatting children as one text group.
    const inlineParent = el.closest('b,strong,em,i,span,small,sup,sub,mark');
    if (inlineParent) group = inlineParent;
    if (group.closest('[data-overlap-ignore]')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2);
    for (const r of rects) textRects.push({ group, text: value.trim().slice(0, 12), r });
  }
  // Text-vs-text overlap between unrelated groups.
  const overlaps = new Map();
  for (let i = 0; i < textRects.length; i++) {
    const a = textRects[i];
    for (let j = i + 1; j < textRects.length; j++) {
      const b = textRects[j];
      if (a.group === b.group) continue;
      if (a.group.contains(b.group) || b.group.contains(a.group)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 3 && y > 3 && x * y > 18) {
        const key = a.text < b.text ? a.text + '||' + b.text : b.text + '||' + a.text;
        if (!overlaps.has(key)) overlaps.set(key, `${a.text} × ${b.text} (${x.toFixed(0)}×${y.toFixed(0)})`);
      }
    }
  }
  for (const v of [...overlaps.values()].slice(0, 24)) push('text-overlap', v);

  // Contrast / text-overflow can't be measured reliably; report computed fonts.
  const fonts = [...document.fonts].map((f) => `${f.family}:${f.status}`);
  return { issues, fonts, pageScroll: [page.scrollWidth, page.scrollHeight] };
}

/** Wrap a page's own CSS + HTML in the 900x1200 shell. */
export function shell({ title, css, html }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=900, initial-scale=1">
<title>${title}</title>
<style>${css}</style>
</head>
<body>
${html}
</body>
</html>`;
}
