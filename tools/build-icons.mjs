import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

// Original artwork drawn for 拾略 in the pastel cream / soft leaf-green style.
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

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const pngs = {};
try {
  // Web/PWA: transparent rounded tile fills ~84% of the square canvas.
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`);
    await page.screenshot({ path: path.join(webOut, `icon-${size}.png`), type: 'png', omitBackground: true });
    await page.close();
  }
  pngs[512] = await fs.readFile(path.join(webOut, 'icon-512.png'));
  pngs[192] = await fs.readFile(path.join(webOut, 'icon-192.png'));

  // Android adaptive foreground: bake the safe padding into a 432x432 RGBA
  // bitmap (108dp at 4px/dp). Artwork is rendered at 256px and centred:
  // visible tile = 256 * 432/512 = 216px = 54dp. Launchers only need to mask
  // this bitmap; they no longer have to honour a layer-list item size.
  {
    const page = await browser.newPage({ viewport: { width: 432, height: 432 }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;width:432px;height:432px;overflow:hidden;background:transparent}.art{position:absolute;left:88px;top:88px;width:256px;height:256px}.art svg{display:block;width:100%;height:100%}</style></head><body><div class="art">${svg}</div></body></html>`);
    await page.screenshot({ path: path.join(nodpiOut, 'ic_launcher_foreground.png'), type: 'png', omitBackground: true });
    await page.close();
  }

  // Native splash: a completely opaque cream 288dp canvas (1152px @4x).
  // Its outer pixels are exactly the window colour, so neither system masks
  // nor WebView/Android bitmap filtering can expose a dark/transparent fringe.
  {
    const page = await browser.newPage({ viewport: { width: 1152, height: 1152 }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;width:1152px;height:1152px;overflow:hidden;background:#F5F0E6}.art{position:absolute;left:276px;top:276px;width:600px;height:600px}.art svg{display:block;width:100%;height:100%}</style></head><body><div class="art">${svg}</div></body></html>`);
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
console.log('Rendered original tools/icon-art.svg (pastel cream × leaf green × forest book):');
console.log(`  Web/PWA icon-192.png ${pngs[192].length} bytes; icon-512.png ${pngs[512].length} bytes`);
console.log(`  Android adaptive foreground (432px, baked 54dp visible art) ${adaptive.size} bytes`);
console.log(`  Android opaque cream splash canvas (1152px) ${splash.size} bytes`);
