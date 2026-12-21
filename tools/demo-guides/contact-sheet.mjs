// Contact sheet (10-up) used for visual QA of the demo guide set.
// Rendered by tools/build-demo-guides.mjs into preview/demo-contact-sheet.jpg.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { rng } from './shared.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildContactSheetHtml({ books, images, outDir, fontDir }) {
  const bookById = new Map(books.map((b) => [b.id, b]));
  const fontUrl = (f) => pathToFileURL(path.join(fontDir, f)).href;

  // Paper speckle so the sheet feels like the same editorial desk as the app.
  const r = rng(20261220);
  let speck = '';
  for (let i = 0; i < 110; i++) {
    const x = (r() * 1700).toFixed(0), y = (r() * 1120).toFixed(0), s = (0.5 + r() * 1.1).toFixed(1);
    speck += `<circle cx="${x}" cy="${y}" r="${s}" fill="#26332D" opacity="${(0.035 + r() * 0.05).toFixed(3)}"/>`;
  }

  const cells = images.map((img, i) => {
    const book = bookById.get(img.bookId);
    const src = pathToFileURL(path.join(outDir, img.file)).href;
    return `
      <figure class="cell">
        <div class="shot"><img src="${src}" width="300" height="400" alt="${esc(img.name)}"></div>
        <figcaption>
          <div class="cap-top"><span class="idx">${String(i + 1).padStart(2, '0')}</span><span class="name">${esc(img.name)}</span></div>
          <div class="cap-bot"><i style="background:${book.color}"></i><span>${esc(book.title)}</span><em>${esc(img.file)}</em></div>
        </figcaption>
      </figure>`;
  }).join('');

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>拾略 · 示例攻略图总览</title>
<style>
@font-face{font-family:'ZCOOL XiaoWei';src:url('${fontUrl('ZCOOLXiaoWei-Regular.ttf')}') format('truetype');font-display:block;}
@font-face{font-family:'Space Grotesk';src:url('${fontUrl('SpaceGrotesk-Variable.ttf')}') format('truetype');font-weight:300 700;font-display:block;}
*{box-sizing:border-box;margin:0;padding:0;}
html,body{width:1700px;background:#EDE6D6;color:#1D2A25;}
body{font-family:"Microsoft YaHei","Microsoft YaHei UI",sans-serif;padding:36px 48px 34px;position:relative;}
.speck{position:absolute;inset:0;pointer-events:none;}
.wrap{position:relative;z-index:1;}
header{display:flex;align-items:flex-end;justify-content:space-between;height:66px;padding-bottom:16px;border-bottom:1.5px solid #1D2A25;}
.brand{display:flex;align-items:center;gap:14px;}
.brand .logo{font-family:'ZCOOL XiaoWei',serif;font-size:38px;line-height:1;letter-spacing:3px;color:#1D2A25;}
.brand .badge{font:600 15px/1 'Space Grotesk',sans-serif;letter-spacing:2px;color:#1D2A25;background:#D2F26B;border:1px solid #1D2A25;border-radius:2px;padding:6px 9px 5px;transform:translateY(-2px);}
.brand .sub{font-size:19px;color:#44544D;letter-spacing:1px;margin-left:4px;transform:translateY(-1px);}
.meta{text-align:right;font:500 16px/1.4 'Space Grotesk','Microsoft YaHei',sans-serif;color:#3F5049;letter-spacing:.6px;}
.meta b{font-weight:700;color:#1D2A25;}
.grid{display:grid;grid-template-columns:repeat(5,300px);gap:22px 26px;margin-top:24px;}
.cell{width:300px;}
.shot{width:300px;height:400px;background:#0B1218;overflow:hidden;box-shadow:0 10px 22px rgba(29,42,37,.22), 0 1px 0 rgba(29,42,37,.35);border-radius:2px;}
.shot img{width:300px;height:400px;object-fit:cover;}
figcaption{padding-top:10px;}
.cap-top{display:flex;align-items:baseline;gap:8px;white-space:nowrap;}
.idx{font:700 15px/1 'Space Grotesk',sans-serif;color:#8F5B3E;letter-spacing:.5px;}
.name{font-size:17px;font-weight:700;color:#1D2A25;letter-spacing:.2px;}
.cap-bot{display:flex;align-items:center;gap:7px;margin-top:6px;font-size:15px;color:#52625B;line-height:1;}
.cap-bot i{width:9px;height:9px;border-radius:50%;border:1px solid rgba(29,42,37,.55);flex:none;}
.cap-bot em{margin-left:auto;font:500 13px/1 'Space Grotesk',sans-serif;font-style:normal;color:#7E8C85;letter-spacing:.3px;}
footer{display:flex;justify-content:space-between;align-items:center;margin-top:22px;padding-top:12px;border-top:1px solid rgba(29,42,37,.25);font-size:14px;color:#5B6B64;letter-spacing:.4px;}
footer b{font-family:'Space Grotesk',sans-serif;font-weight:600;color:#1D2A25;letter-spacing:1px;}
</style></head>
<body>
<svg class="speck" width="1700" height="1130" aria-hidden="true">${speck}</svg>
<div class="wrap">
  <header>
    <div class="brand"><span class="logo">拾略</span><span class="badge">DEMO SHELF</span><span class="sub">示例攻略图 · 总览</span></div>
    <div class="meta"><b>10</b> GUIDES&nbsp;&nbsp;/&nbsp;&nbsp;<b>3</b> BOOKS&nbsp;&nbsp;/&nbsp;&nbsp;900 × 1200 JPEG<br>虚构示例内容 · 全部 CSS / SVG 自绘 · 无外部素材</div>
  </header>
  <main class="grid">${cells}</main>
  <footer><span>拾略 · 把网上找的游戏攻略截图，收进一个私人图册。</span><b>SAMPLE CONTACT SHEET / 2026</b></footer>
</div>
</body></html>`;
}
