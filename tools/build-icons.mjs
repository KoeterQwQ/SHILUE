import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

// Original artwork drawn for 拾略 in the sunlit yellow / coral palette.
// tools/icon-art.svg is the single vector master for web/PWA, Android adaptive
// foreground and the opaque native splash bitmap. User icon.png is not read.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const svgPath = path.join(here, 'icon-art.svg');
const webOut = path.join(root, 'app', 'assets', 'icons');
const resRoot = path.join(root, 'android', 'app', 'src', 'main', 'res');
const nodpiOut = path.join(resRoot, 'drawable-nodpi');
const splashOut = path.join(resRoot, 'drawable-xxxhdpi');
await Promise.all([webOut, nodpiOut, splashOut].map((dir) => fs.mkdir(dir, { recursive: true })));

const svg = await fs.readFile(svgPath, 'utf8');
await fs.writeFile(path.join(webOut, 'icon.svg'), svg, 'utf8');
const album = svg.replace(/  <rect id="tile".*\n/, '').replace('0 0 512 512', '56 56 400 400');
await fs.writeFile(path.join(webOut, 'album.svg'), album, 'utf8');

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const pngs = {};
try {
  // Web/PWA: transparent rounded tile fills 87.5% of the square canvas.
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`);
    await page.screenshot({ path: path.join(webOut, `icon-${size}.png`), type: 'png', omitBackground: true });
    await page.close();
  }
  pngs[512] = await fs.readFile(path.join(webOut, 'icon-512.png'));
  pngs[192] = await fs.readFile(path.join(webOut, 'icon-192.png'));

  // Only the photo and ribbon belong on the 108dp transparent layer.
  // The launcher masks its own opaque background. Never nest a second tile.
  {
    const page = await browser.newPage({ viewport: { width: 432, height: 432 } });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:272px;height:272px;margin:80px}#tile{display:none}</style>${svg}`);
    await page.screenshot({ path: path.join(nodpiOut, 'ic_launcher_foreground.png'), omitBackground: true });
    // Preview the actual foreground at the nominal 72dp launcher viewport.
    const png = await fs.readFile(path.join(nodpiOut, 'ic_launcher_foreground.png'));
    await page.setViewportSize({ width: 660, height: 220 });
    await page.setContent(`<style>
      body{display:flex;align-items:center;justify-content:space-evenly;margin:0;background:#f5f0e6;height:100vh}
      div{width:136px;height:136px;overflow:hidden;background:#FFE891;display:grid;place-items:center}
      img{width:100%;transform:scale(1.5)}
    </style>${['50%', '24%', '50% 50% 14% 50%'].map((radius) =>
      `<div style="border-radius:${radius}"><img src="data:image/png;base64,${png.toString('base64')}"></div>`
    ).join('')}`);
    await page.screenshot({ path: path.join(root, 'preview', 'icon-masks.png') });
    await page.close();
  }

  // Native splash: a completely opaque white 288dp canvas (1152px @4x).
  // Its outer pixels are exactly the window colour, so neither system masks
  // nor WebView/Android bitmap filtering can expose a dark/transparent fringe.
  {
    const page = await browser.newPage({ viewport: { width: 1152, height: 1152 }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;width:1152px;height:1152px;overflow:hidden;background:#FFFFFF}.art{position:absolute;left:276px;top:276px;width:600px;height:600px}.art svg{display:block;width:100%;height:100%}</style></head><body><div class="art">${svg}</div></body></html>`);
    await page.screenshot({ path: path.join(splashOut, 'ic_splash_art.png'), type: 'png', omitBackground: false });
    await page.close();
  }
} finally {
  await browser.close();
}

// Keep the original full-art transparent raster for documentation/tools; the
// launcher itself uses the padded ic_launcher_foreground.png generated above.
await fs.writeFile(path.join(nodpiOut, 'ic_shilue_art.png'), pngs[512]);
const adaptive = await fs.stat(path.join(nodpiOut, 'ic_launcher_foreground.png'));
const splash = await fs.stat(path.join(splashOut, 'ic_splash_art.png'));
console.log('Rendered original tools/icon-art.svg (sunny album):');
console.log(`  Web/PWA icon-192.png ${pngs[192].length} bytes; icon-512.png ${pngs[512].length} bytes`);
console.log(`  Android adaptive foreground (432px, padded photo mark) ${adaptive.size} bytes`);
console.log(`  Android opaque white splash canvas (1152px) ${splash.size} bytes`);
