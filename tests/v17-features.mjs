import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const baseUrl = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const results = [];
const pass = (name, detail = '') => { results.push({ name, detail }); console.log(`  PASS ${name}${detail ? ` · ${detail}` : ''}`); };
const state = (page) => page.evaluate(() => window.__shilue.getState());
const imageWindow = (page) => page.evaluate(() => window.__shilue.getImageWindow());

function rgb(value) {
  if (Array.isArray(value)) return value;
  const hex = String(value).trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((offset) => parseInt(hex[1].slice(offset, offset + 2), 16));
  const match = String(value).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  assert.ok(match, `cannot parse color: ${value}`);
  return match.slice(1, 4).map(Number);
}
function luminance(value) {
  const channels = (Array.isArray(value) ? value : rgb(value)).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
const fmt = (n) => Number(n.toFixed(2));

async function newPage(browser, logs) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', colorScheme: 'light',
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => logs.push(`[pageerror] ${error.stack || error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') logs.push(`[console.error] ${message.text()}`); });
  page.on('requestfailed', (request) => logs.push(`[requestfailed] ${request.url()} ${request.failure()?.errorText || ''}`));
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shilue?.getState().loaded);
  return { context, page };
}
async function seed(page) {
  await page.evaluate(() => window.__shilue.seedDemo());
  await page.waitForFunction(() => window.__shilue.getState().images.length === 10);
  await page.waitForTimeout(500);
}
async function drag(page, x1, y1, x2, y2, steps = 7) {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps);
    await page.waitForTimeout(12);
  }
  await page.mouse.up();
  await page.waitForTimeout(340);
}

const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--hide-scrollbars'] });
const logs = [];
let exitCode = 0;
let debugPage = null;
try {
  console.log('\n— v1.7 功能 01 · 分页图片窗口与内存释放');
  const a = await newPage(browser, logs);
  const page = a.page;
  debugPage = page;
  await seed(page);
  // Add 45 metadata rows sharing existing thumbnail blobs, enough for 3 gallery pages.
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('shilue-local-library'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const tx = db.transaction('images', 'readwrite');
    const store = tx.objectStore('images');
    const originals = await new Promise((resolve, reject) => { const r = store.getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const baseTime = Math.max(...originals.map((item) => item.createdAt));
    for (let i = 0; i < 45; i += 1) {
      const base = originals[i % originals.length];
      store.put({ ...base, id: `bulk-${String(i + 1).padStart(2, '0')}`, name: `批量攻略图 ${String(i + 1).padStart(2, '0')}`, createdAt: baseTime + (i + 1) * 5000, updatedAt: baseTime + (i + 1) * 5000, order: base.order + i + 1 });
    }
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
    db.close();
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shilue?.getState().loaded);
  let s = await state(page);
  assert.equal(s.images.length, 55);
  const ordered = [...s.images].sort((x, y) => y.createdAt - x.createdAt);
  const pageIds = [0, 1, 2].map((p) => new Set(ordered.slice(p * 24, p * 24 + 24).map((image) => image.id)));
  await page.locator('#dock [data-view="images"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'images');
  await page.waitForTimeout(900);
  let win = await imageWindow(page);
  assert.equal(win.pageSize, 24);
  assert.equal(win.total, 55);
  assert.equal(win.pageCount, 3);
  assert.equal(win.page, 0);
  assert.deepEqual(win.activePages, [0, 1]);
  assert.equal(win.domCards, 24);
  assert.equal(win.domImagesWithSrc, 24);
  assert.equal(win.activeIds.length, 48, '第一页只保留当前页 + 下一页');
  assert.equal(win.preloadIds.length, 24);
  assert.ok(win.activeIds.every((id) => !pageIds[2].has(id)), '第 3 页图片完全未创建 Blob URL');
  assert.ok(win.preloadIds.every((id) => pageIds[1].has(id)), '相邻下一页已预载但不在 DOM');
  await page.waitForFunction(() => { const w=window.__shilue.getImageWindow(); return w.domImagesReady===24 && w.preloadsReady===24; });
  assert.ok((await page.locator('.gallery-pager__note').innerText()).includes('已载入 2 / 3 页'));
  assert.equal(await page.locator('[data-action="gallery-page"][data-page="-1"]').isDisabled(), true);
  await page.screenshot({ path: path.join(root, 'preview', 'screenshots', 'v17-gallery-window-1.png') });

  await page.locator('[data-action="gallery-page"][data-page="1"]').click();
  await page.waitForFunction(() => window.__shilue.getImageWindow().page === 1);
  await page.waitForTimeout(760);
  win = await imageWindow(page);
  assert.deepEqual(win.activePages, [0, 1, 2]);
  assert.equal(win.activeIds.length, 55, '中间页窗口覆盖上一页 + 当前页 + 下一页（本数据总计 55 张）');
  assert.equal(win.preloadIds.length, 31, '前后相邻页共 24 + 7 张作为离屏预载');
  assert.equal(win.domCards, 24);
  await page.waitForFunction(() => { const w=window.__shilue.getImageWindow(); return w.domImagesReady===24 && w.preloadsReady===31; });
  assert.ok((await page.locator('.gallery-pager__note').innerText()).includes('已载入 3 / 3 页'));

  await page.locator('[data-action="gallery-page"][data-page="2"]').click();
  await page.waitForFunction(() => window.__shilue.getImageWindow().page === 2);
  await page.waitForTimeout(760);
  win = await imageWindow(page);
  assert.deepEqual(win.activePages, [1, 2]);
  assert.equal(win.activeIds.length, 31);
  assert.equal(win.preloadIds.length, 24);
  assert.equal(win.domCards, 7);
  assert.ok(win.activeIds.every((id) => !pageIds[0].has(id)), '翻到第 3 页后第 1 页 Blob URL 已释放');
  assert.ok(win.preloadIds.every((id) => pageIds[1].has(id)));
  await page.waitForFunction(() => { const w=window.__shilue.getImageWindow(); return w.domImagesReady===7 && w.preloadsReady===24; });
  assert.equal(await page.locator('[data-action="gallery-page"][data-page="3"]').isDisabled(), true);
  assert.ok((await page.locator('.gallery-pager__note').innerText()).includes('已载入 2 / 3 页'));
  await page.screenshot({ path: path.join(root, 'preview', 'screenshots', 'v17-gallery-window-2.png') });

  await page.locator('#dock [data-view="home"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(500);
  win = await imageWindow(page);
  assert.deepEqual(win.activeIds, []);
  assert.deepEqual(win.preloadIds, []);
  assert.equal(win.domCards, 0);

  const counts = new Map();
  s.images.forEach((image) => counts.set(image.bookId, (counts.get(image.bookId) || 0) + 1));
  const heavyBookId = [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0];
  const heavyCount = counts.get(heavyBookId);
  assert.ok(heavyCount > 5);
  await page.locator(`.book-card[data-book-id="${heavyBookId}"]`).click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'book');
  await page.waitForTimeout(700);
  win = await imageWindow(page);
  assert.equal(win.postDomTotal, heavyCount, '攻略册 DOM 保留轻量占位以支持原生横向吸附');
  assert.equal(win.postDomWithSrc, 2, '首张攻略册当前图 + 下一张，上一张不存在');
  assert.equal(win.postActiveIds.length, 2);
  const heavyImages = s.images.filter((image) => image.bookId === heavyBookId).sort((x, y) => x.order - y.order || x.createdAt - y.createdAt);
  assert.ok(win.postActiveIds.includes(heavyImages[0].id) && win.postActiveIds.includes(heavyImages[1].id));
  assert.equal(await page.locator(`.post-slide[data-id="${heavyImages[heavyCount - 1].id}"] img`).getAttribute('src'), null);
  await page.locator('[data-action="post-next"]').click();
  await page.waitForTimeout(600);
  win = await imageWindow(page);
  assert.equal((await state(page)).postIndex, 1);
  assert.equal(win.postActiveIds.length, 3);
  assert.equal(win.postDomWithSrc, 3);
  await page.locator('[data-action="post-next"]').click();
  await page.waitForTimeout(620);
  win = await imageWindow(page);
  assert.equal((await state(page)).postIndex, 2);
  assert.equal(win.postActiveIds.length, 3);
  assert.ok(!win.postActiveIds.includes(heavyImages[0].id), '移出上下各一页窗口后旧图 Blob URL 已释放');
  const farIndex = Math.min(heavyCount - 2, 9);
  await page.locator('#post-media').evaluate((el, index) => { el.scrollLeft = el.clientWidth * index; }, farIndex);
  await page.waitForFunction((index) => window.__shilue.getState().postIndex === index, farIndex, { timeout: 5000 });
  await page.waitForTimeout(650);
  win = await imageWindow(page);
  assert.equal(win.postActiveIds.length, 3);
  assert.deepEqual(new Set(win.postActiveIds), new Set(heavyImages.slice(farIndex - 1, farIndex + 2).map((image) => image.id)));
  assert.equal(win.postDomWithSrc, 3);
  const farFirst = await page.locator(`.post-slide[data-id="${heavyImages[0].id}"] img`).getAttribute('src');
  assert.equal(farFirst, null);
  await page.locator('.post-top [data-action="back-book"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(500);
  win = await imageWindow(page);
  assert.deepEqual(win.postActiveIds, []);
  assert.equal(win.postDomWithSrc, 0);
  // Filtering resets to the first page and recalculates the window.
  await page.locator('#dock [data-view="images"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'images');
  await page.waitForTimeout(650);
  await page.locator('[data-action="gallery-page"][data-page="1"]').click();
  await page.waitForFunction(() => window.__shilue.getImageWindow().page === 1);
  await page.locator('#all-search').fill('批量攻略图 05');
  await page.waitForTimeout(500);
  win = await imageWindow(page);
  assert.equal(win.page, 0);
  assert.ok(win.total < 24 && win.domCards === win.total && win.preloadIds.length === 0, '搜索后回到第一页，只保留命中的少量图片');
  await a.context.close();
  pass('55 张图片分 3 页（每页 24）：始终只载入当前页及前后相邻页，DOM 仅当前页；翻远/离页/返回书架后释放 URL 与解码引用；攻略册同样只保留当前±1张');

  console.log('\n— v1.7 功能 02 · 滑屏已回档：只保留底部导航切页');
  const appSource = await fs.readFile(path.join(root, 'app', 'js', 'app.js'), 'utf8');
  const cssSource = await fs.readFile(path.join(root, 'app', 'styles.css'), 'utf8');
  assert.ok(!/bindMainPageSwipes|playSwipeEnter|mainSwipe|enteringAnimation|screen-leaving--swipe/.test(appSource), '页面脚本不应残留任何滑屏手势或方向性滑屏动画代码');
  assert.ok(!/touch-action:\s*pan-y|\.screen--home[^}]*will-change:\s*transform/.test(cssSource), '不应残留为滑屏添加的主页面常驻合成层或手势样式');
  const b = await newPage(browser, logs);
  const tabPage = b.page;
  debugPage = tabPage;
  await seed(tabPage);
  await tabPage.waitForTimeout(650);
  await drag(tabPage, 315, 360, 105, 364);
  assert.equal((await state(tabPage)).view, 'home', '书架横向拖动不再切页');
  await tabPage.locator('#dock [data-view="images"]').click();
  await tabPage.waitForFunction(() => window.__shilue.getState().view === 'images');
  await tabPage.waitForTimeout(720);
  await drag(tabPage, 312, 395, 92, 399);
  assert.equal((await state(tabPage)).view, 'images', '图片页横向拖动不再切页');
  await tabPage.locator('#dock [data-view="settings"]').click();
  await tabPage.waitForFunction(() => window.__shilue.getState().view === 'settings');
  await tabPage.waitForTimeout(520);
  await drag(tabPage, 84, 410, 296, 414);
  assert.equal((await state(tabPage)).view, 'settings', '我的页横向拖动不再切页');
  await tabPage.locator('#dock [data-view="home"]').click();
  await tabPage.waitForFunction(() => window.__shilue.getState().view === 'home');
  await tabPage.waitForTimeout(520);
  assert.equal(await tabPage.locator('#screen').evaluate((el) => el.style.transform), '', '页面不保留拖动位移');
  assert.equal(await tabPage.locator('.screen-leaving').count(), 0);
  const tabStyle = await tabPage.locator('#screen').evaluate((el) => { const css = getComputedStyle(el); return { willChange: css.willChange, transform: css.transform }; });
  assert.equal(tabStyle.willChange, 'auto', '主页面不再为拖动常驻合成层');
  assert.ok(['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(tabStyle.transform), '无拖动位移，页面只在自身原点');
  await b.context.close();
  pass('滑屏手势、跟手位移、方向性滑屏动画和专用CSS已全部移除；三主页横向拖动均不再切页，底部导航书架↔图片↔我的仍正常');

  console.log('\n— v1.7 功能 03 · 暗色模式柔和配色与对比度');
  const c = await newPage(browser, logs);
  const darkPage = c.page;
  debugPage = darkPage;
  await darkPage.locator('.home-top [data-action="toggle-theme"]').click();
  await darkPage.waitForFunction(() => window.__shilue.getState().theme === 'dark');
  await darkPage.waitForTimeout(850);
  const dark = await darkPage.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    const element = (selector) => document.querySelector(selector);
    const css = (node, pseudo = null) => getComputedStyle(node, pseudo);
    const fills = (selector) => [...document.querySelectorAll(selector)].map((node) => css(node).fill);
    const activeDock = element('.dock__item.is-active');
    const marker = element('.empty-title .marker');
    return {
      tokens: Object.fromEntries(['--paper', '--surface', '--ink', '--ink-soft', '--lime', '--btn-primary-bg', '--btn-primary-ink'].map((key) => [key, rootStyle.getPropertyValue(key).trim()])),
      bodyBg: css(document.body).backgroundColor,
      titleColor: css(element('.empty-title')).color,
      markerColor: css(marker).color,
      markerBg: css(marker, '::after').backgroundColor,
      topBrandSvgPaths: element('.home-top .brand-mark').querySelectorAll('svg path').length,
      topBrandImages: element('.home-top .brand-mark').querySelectorAll('img').length,
      activeDockBg: css(activeDock).backgroundColor,
      activeDockColor: css(activeDock).color,
      activeDockIcon: css(activeDock.querySelector('.icon')).color,
    };
  });
  assert.equal(dark.tokens['--ink'], '#e4e8e0');
  assert.equal(dark.tokens['--lime'], '#a9d687');
  const inkChannels = rgb(dark.titleColor);
  assert.ok(Math.max(...inkChannels) - Math.min(...inkChannels) <= 12, '暗色正文应为低黄度中性象牙色，不再泛黄');
  assert.ok(contrast(dark.titleColor, dark.tokens['--paper']) >= 12, '暗色正文对页面底保持高对比');
  assert.ok(contrast(dark.titleColor, dark.tokens['--surface']) >= 10, '暗色正文对卡片面保持高对比');
  assert.ok(contrast(dark.tokens['--btn-primary-ink'], dark.tokens['--btn-primary-bg']) >= 7, '暗色主按钮文字对比 ≥7:1');
  assert.ok(contrast(dark.tokens['--lime'], dark.tokens['--surface']) >= 5, '柔和青柠强调色在卡片上仍清晰');
  assert.ok(contrast(dark.markerColor, dark.markerBg) >= 7, '高亮马克笔上的字改为深色，解决淡黄字压青柠看不清');
  assert.equal(dark.topBrandSvgPaths, 3, '应用内品牌标识恢复为上一版三路径矢量标');
  assert.equal(dark.topBrandImages, 0, '软件界面内不再显示外部 icon 图片');
  assert.ok(contrast(dark.activeDockColor, dark.activeDockBg) >= 7, '当前导航文字在柔和叶绿胶囊上清晰');
  assert.ok(contrast(dark.activeDockIcon, dark.activeDockBg) >= 4.5, '当前导航青柠图标在叶绿胶囊上可辨');
  await darkPage.screenshot({ path: path.join(root, 'preview', 'screenshots', 'v17-dark-home.png') });
  await seed(darkPage);
  await darkPage.waitForTimeout(300);
  const greeting = await darkPage.evaluate(() => {
    const heading = document.querySelector('.home-intro h1');
    const marker = heading.querySelector('.marker');
    const css = getComputedStyle;
    return {
      text: heading.innerText.replace(/\s+/g, ''),
      color: css(heading).color,
      markerColor: css(marker).color,
      markerFill: css(marker, '::after').display,
      paper: css(document.documentElement).getPropertyValue('--paper').trim(),
    };
  });
  assert.equal(greeting.text, '你的攻略，都好好收着。');
  assert.equal(greeting.color, 'rgb(242, 229, 170)', '首页问候整句（含逗号、句号）在暗色为柔和淡黄色');
  assert.equal(greeting.markerColor, greeting.color, '高亮半句也继承淡黄色，不再局部变深');
  assert.equal(greeting.markerFill, 'none', '暗色隐藏该句的叶绿马克笔底，避免淡黄字压青柠再次看不清');
  assert.ok(contrast(greeting.color, greeting.paper) >= 12, '淡黄色首页问候在深色底上仍清晰');
  await darkPage.screenshot({ path: path.join(root, 'preview', 'screenshots', 'v17-dark-home-filled.png') });
  await darkPage.locator('#dock [data-view="images"]').click();
  await darkPage.waitForFunction(() => window.__shilue.getState().view === 'images');
  await darkPage.waitForTimeout(820);
  const filterColors = await darkPage.evaluate(() => {
    const active = document.querySelector('.filter-chip.is-active');
    const count = active.querySelector('.filter-chip__count');
    const css = getComputedStyle;
    return { bg: css(active).backgroundColor, color: css(active).color, countBg: css(count).backgroundColor, countColor: css(count).color, active };
  });
  delete filterColors.active;
  assert.ok(contrast(filterColors.color, filterColors.bg) >= 7, '筛选激活态不再整块泛黄，文字仍高对比');
  assert.ok(contrast(filterColors.countColor, filterColors.countBg) >= 7);
  await darkPage.screenshot({ path: path.join(root, 'preview', 'screenshots', 'v17-dark-images.png') });
  await c.context.close();
  pass('暗色正文为低黄度象牙色、青柠降饱和；首页“你的攻略，都好好收着。”整句含标点为淡黄且移除高亮底；空态马克笔深字、激活导航/筛选胶囊对比达标');

  console.log('\n— v1.7 功能 04 · 原创重绘图标与启动画面全链路');
  const inspectAlpha = async (pageInstance, dataUrl) => pageInstance.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0;
    let semi = 0;
    let opaque = 0;
    let darkSemi = 0;
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha > 0) {
        const pixelIndex = i / 4;
        const x = pixelIndex % canvas.width;
        const y = Math.floor(pixelIndex / canvas.width);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (alpha === 0) transparent += 1;
      else if (alpha === 255) opaque += 1;
      else {
        semi += 1;
        if (alpha >= 16 && (data[i] + data[i + 1] + data[i + 2]) / 3 < 130) darkSemi += 1;
      }
    }
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
    return {
      width: canvas.width, height: canvas.height, transparent, semi, opaque, darkSemi,
      bbox: [minX, minY, maxX + 1, maxY + 1],
      corners: [pixel(0, 0), pixel(canvas.width - 1, 0), pixel(0, canvas.height - 1), pixel(canvas.width - 1, canvas.height - 1)],
      center: pixel(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2)),
    };
  }, dataUrl);
  const d = await newPage(browser, logs);
  debugPage = d.page;
  const iconStats = {};
  assert.equal(await d.page.locator('.home-top .brand-mark svg').count(), 1, '软件界面恢复上一版矢量标志');
  assert.equal(await d.page.locator('.brand-mark img').count(), 0, '应用内标志不再替换为用户图标');
  for (const [name, fsPath] of [
    ['web192', path.join(root, 'app', 'assets', 'icons', 'icon-192.png')],
    ['web512', path.join(root, 'app', 'assets', 'icons', 'icon-512.png')],
    ['androidForeground', path.join(root, 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi', 'ic_launcher_foreground.png')],
  ]) {
    const buffer = await fs.readFile(fsPath);
    assert.equal(buffer[25], 6, `${name} 必须是 RGBA 透明 PNG`);
    const stats = await inspectAlpha(d.page, `data:image/png;base64,${buffer.toString('base64')}`);
    assert.ok(stats.transparent > 0 && stats.center[3] === 255, `${name} 应外部透明、内部不透明`);
    assert.ok(stats.corners.every((pixel) => pixel[3] === 0), `${name} 四角必须完全透明`);
    assert.ok(stats.transparent > stats.opaque * 0.18, `${name} 应去除大面积外部白底`);
    assert.equal(stats.darkSemi, 0, `${name} 可见半透明边缘不应有暗色/黑色杂边`);
    iconStats[name] = { size: stats.width, transparent: stats.transparent, semi: stats.semi, opaque: stats.opaque, bbox: stats.bbox };
  }
  assert.equal(iconStats.web192.size, 192);
  assert.equal(iconStats.web512.size, 512);
  assert.equal(iconStats.androidForeground.size, 432);
  const adaptiveBbox = iconStats.androidForeground.bbox;
  const adaptiveVisibleWidth = adaptiveBbox[2] - adaptiveBbox[0];
  const adaptiveVisibleHeight = adaptiveBbox[3] - adaptiveBbox[1];
  assert.ok(adaptiveVisibleWidth >= 216 && adaptiveVisibleWidth <= 220 && adaptiveVisibleHeight >= 216 && adaptiveVisibleHeight <= 220, `自适应前景已烘焙安全边距：432px画布中可见插画约216px（54dp），实际 ${adaptiveVisibleWidth}×${adaptiveVisibleHeight}`);
  assert.ok(adaptiveBbox[0] >= 105 && adaptiveBbox[1] >= 105 && adaptiveBbox[2] <= 327 && adaptiveBbox[3] <= 327, '插画四周留出足够透明安全区，启动器不再把图标放大到切书角');
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'app', 'manifest.webmanifest'), 'utf8'));
  assert.ok(manifest.icons.some((icon) => icon.src === './assets/icons/icon-192.png' && icon.purpose === 'any'));
  assert.ok(manifest.icons.some((icon) => icon.src === './assets/icons/icon-512.png' && icon.purpose === 'any'));
  assert.ok(!manifest.icons.some((icon) => icon.purpose.includes('maskable')), '透明图标不再声明 maskable，避免启动器给透明角补错底');
  const indexHtml = await fs.readFile(path.join(root, 'app', 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('class="boot__icon" src="./assets/icons/icon-192.png"'));
  assert.ok(indexHtml.includes('rel="icon" type="image/png" href="./assets/icons/icon-192.png"'));
  const adaptive26 = await fs.readFile(path.join(root, 'android', 'app', 'src', 'main', 'res', 'mipmap-anydpi-v26', 'ic_launcher.xml'), 'utf8');
  const adaptive33 = await fs.readFile(path.join(root, 'android', 'app', 'src', 'main', 'res', 'mipmap-anydpi-v33', 'ic_launcher.xml'), 'utf8');
  const splash = await fs.readFile(path.join(root, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_splash.xml'), 'utf8');
  const colors = await fs.readFile(path.join(root, 'android', 'app', 'src', 'main', 'res', 'values', 'colors.xml'), 'utf8');
  assert.ok(adaptive26.includes('@drawable/ic_launcher_foreground') && adaptive33.includes('@drawable/ic_launcher_foreground'));
  assert.ok(!adaptive33.includes('monochrome'), '不再保留旧单色图标层');
  await assert.rejects(fs.access(path.join(root, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_launcher_foreground.xml')), '不再依赖layer-list的dp尺寸，改用烘焙好安全边距的PNG前景');
  assert.ok(splash.includes('ic_splash_art'), 'API26–30 启动徽标必须使用不透明奶油底专用图');
  assert.ok(colors.includes('<color name="ic_launcher_background">#00000000</color>'));
  const v31Theme = await fs.readFile(path.join(root, 'android', 'app', 'src', 'main', 'res', 'values-v31', 'themes.xml'), 'utf8');
  assert.ok(v31Theme.includes('android:windowSplashScreenIconBackgroundColor') && v31Theme.includes('@color/cream'), 'Android 12+ 启动图标遮罩底显式用奶油色，避免透明图出现黑圈');
  assert.ok(v31Theme.includes('windowSplashScreenAnimatedIcon">@drawable/ic_splash_art'), 'Android 12+ 启动画面直接使用不透明奶油底专用图，不再让系统给透明自适应图标加遮罩');
  const splashPng = await fs.readFile(path.join(root, 'android', 'app', 'src', 'main', 'res', 'drawable-xxxhdpi', 'ic_splash_art.png'));
  const splashStats = await inspectAlpha(d.page, `data:image/png;base64,${splashPng.toString('base64')}`);
  assert.equal(splashStats.width, 1152);
  assert.equal(splashStats.transparent, 0);
  assert.equal(splashStats.semi, 0);
  assert.equal(splashStats.opaque, 1152 * 1152);
  assert.ok(splashStats.corners.every((pixel) => pixel[0] === 245 && pixel[1] === 240 && pixel[2] === 230 && pixel[3] === 255), '启动图是整张不透明RGB奶油底，四角与窗口#F5F0E6逐像素一致，不存在透明黑边');
  await assert.rejects(fs.access(path.join(root, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_launcher_monochrome.xml')));
  const iconSvg = await fs.readFile(path.join(root, 'app', 'assets', 'icons', 'icon.svg'), 'utf8');
  const artMaster = await fs.readFile(path.join(root, 'tools', 'icon-art.svg'), 'utf8');
  assert.equal(iconSvg, artMaster, '发布图标应是 tools/icon-art.svg 的原始矢量稿');
  assert.ok(iconSvg.includes('拾略攻略图册图标') && iconSvg.includes('id="bookShadow"') && iconSvg.includes('#E4F58D'), '新图标应为自绘的奶油纸、叶绿、森林攻略册插画');
  assert.ok(!iconSvg.includes('data:image/png;base64'), '新图标是独立矢量重绘，不嵌入用户原图');
  // Verify boot loader in a page where app.js is intentionally blocked so boot markup is observable.
  const bootContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const bootPage = await bootContext.newPage();
  await bootPage.route('**/js/app.js', (route) => route.abort());
  await bootPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await bootPage.waitForSelector('.boot__icon');
  await bootPage.waitForFunction(() => { const img = document.querySelector('.boot__icon'); return img.complete && img.naturalWidth === 192; });
  assert.equal(await bootPage.locator('.boot__icon').evaluate((img) => getComputedStyle(img).width), '96px');
  assert.equal(await bootPage.locator('.boot__icon').evaluate((img) => getComputedStyle(img).filter), 'none', '加载页图标不再叠加暗色投影/描边');
  await bootContext.close();
  await d.context.close();
  pass('自绘插画输出透明RGBA 192/512；Android自适应前景432px内烘焙216px可见图（54dp）防启动器放大切角；启动画面改1152px全不透明奶油底专用图，四角alpha255与窗口同色，黑边来源被消除；软件界面仍旧矢量标志');

  assert.deepEqual(logs, [], `console/page errors:\n${logs.join('\n')}`);
  pass('分页窗口、回档后的底部导航、暗色配色与新图标全流程 0 console/page error');
  console.log(`\nALL ${results.length} V1.7 FEATURE CHECKS PASSED`);
} catch (error) {
  exitCode = 1;
  console.error('\nV1.7 FEATURE TEST FAILURE:', error && error.stack ? error.stack : error);
  try {
    console.error('LOGS', logs.slice(-30));
    if (debugPage) console.error('IMAGE WINDOW', await debugPage.evaluate(() => window.__shilue?.getImageWindow?.()));
  } catch (inner) { /* noop */ }
} finally {
  await browser.close().catch(() => {});
}
process.exit(exitCode);
