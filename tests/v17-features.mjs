import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const baseUrl = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const screenshotDir = path.join(process.env.TEST_OUTPUT || path.join(root, 'preview'), 'screenshots');
await fs.mkdir(screenshotDir, { recursive: true });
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
// Native touch input exercises compositor scrolling, unlike synthetic pointer events.
async function swipe(page, x1, y1, x2, y2) {
  const client = await page.context().newCDPSession(page);
  const touch = (type, x, y) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
  });
  await touch('touchStart', x1, y1);
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', x1 + (x2 - x1) * i / 10, y1 + (y2 - y1) * i / 10);
    await page.waitForTimeout(14);
  }
  await page.waitForTimeout(80);
  await touch('touchEnd');
  await client.detach();
  await page.waitForTimeout(550);
}

const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--hide-scrollbars'] });
const logs = [];
let exitCode = 0;
let debugPage = null;
try {
  console.log('\n— v1.9 功能 01 · 分页图片窗口与内存释放');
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
  await swipe(page, 322, 345, 66, 348);
  assert.equal((await state(page)).view, 'images', '55 张图时也能从书架横滑进入图片页');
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
  assert.equal((await page.locator('.gallery-pager__status').textContent()).replace(/\s/g, ''), '1/3页');
  assert.equal(await page.locator('[data-action="gallery-page"][data-page="-1"]').isDisabled(), true);
  await page.screenshot({ path: path.join(screenshotDir, 'v17-gallery-window-1.png') });

  await page.locator('[data-action="gallery-page"][data-page="1"]').click();
  await page.waitForFunction(() => window.__shilue.getImageWindow().page === 1);
  await page.waitForTimeout(760);
  win = await imageWindow(page);
  assert.deepEqual(win.activePages, [0, 1, 2]);
  assert.equal(win.activeIds.length, 55, '中间页窗口覆盖上一页 + 当前页 + 下一页（本数据总计 55 张）');
  assert.equal(win.preloadIds.length, 31, '前后相邻页共 24 + 7 张作为离屏预载');
  assert.equal(win.domCards, 24);
  await page.waitForFunction(() => { const w=window.__shilue.getImageWindow(); return w.domImagesReady===24 && w.preloadsReady===31; });
  assert.equal((await page.locator('.gallery-pager__status').textContent()).replace(/\s/g, ''), '2/3页');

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
  assert.equal((await page.locator('.gallery-pager__status').textContent()).replace(/\s/g, ''), '3/3页');
  await page.screenshot({ path: path.join(screenshotDir, 'v17-gallery-window-2.png') });

  await page.locator('#dock [data-view="home"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(500);
  win = await imageWindow(page);
  assert.deepEqual(new Set(win.activeIds), pageIds[2], '后台只保留所在页');
  assert.deepEqual(win.preloadIds, []);
  assert.equal(win.domCards, 7);

  const counts = new Map();
  s.images.forEach((image) => counts.set(image.bookId, (counts.get(image.bookId) || 0) + 1));
  const heavyBookId = [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0];
  const heavyCount = counts.get(heavyBookId);
  assert.ok(heavyCount > 5);
  await page.locator(`.book-card[data-book-id="${heavyBookId}"]`).click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'book');
  await page.waitForTimeout(700);
  win = await imageWindow(page);
  assert.deepEqual(win.activeIds, [], '进入攻略册后释放全部图片墙 URL');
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
  pass('55 张图片分 3 页（每页 24）：始终只载入当前页及前后相邻页，DOM 仅当前页；切换主页后释放相邻页，进入攻略册后完全释放；攻略册同样只保留当前±1张');

  console.log('\n— 原生主页滑屏与手势冲突');
  const b = await newPage(browser, logs);
  const tabPage = b.page;
  debugPage = tabPage;
  await seed(tabPage);
  await tabPage.evaluate(() => {
    window.originalCards = [...document.querySelectorAll('.book-card, .shot-card')];
  });
  async function checkTab(view, index) {
    const position = await tabPage.evaluate(() => {
      const pager = document.querySelector('#pager');
      return {
        view: window.__shilue.getState().view,
        route: location.hash,
        active: document.querySelector('#dock [aria-current]')?.dataset.view,
        index: Math.round(pager.scrollLeft / pager.clientWidth),
        panes: pager.querySelectorAll('.main-pane:not([inert])').length,
        visible: Math.abs(document.querySelector('#screen').getBoundingClientRect().left) < 1,
        stable: window.originalCards.every((card) => card.isConnected),
        clones: document.querySelectorAll('.screen-leaving').length,
      };
    });
    assert.deepEqual(position, { view, route: '#/' + view, active: view, index, panes: 1, visible: true, stable: true, clones: 0 });
  }
  await swipe(tabPage, 303, 405, 267, 402);
  await checkTab('home', 0);
  await swipe(tabPage, 320, 389, 60, 392);
  await checkTab('images', 1);
  const filterY = await tabPage.locator('.filter-row').evaluate((el) => el.getBoundingClientRect().top + 20);
  await swipe(tabPage, 300, filterY, 50, filterY);
  await checkTab('images', 1);
  await swipe(tabPage, 205, 650, 209, 383);
  await checkTab('images', 1);
  const top = await tabPage.locator('#screen').evaluate((el) => el.parentElement.scrollTop);
  assert.ok(top > 100);
  await swipe(tabPage, 321, 395, 60, 392);
  await checkTab('settings', 2);
  await swipe(tabPage, 65, 420, 330, 420);
  await checkTab('images', 1);
  assert.equal(await tabPage.locator('#screen').evaluate((el) => el.parentElement.scrollTop), top);
  await swipe(tabPage, 62, 390, 323, 392);
  await checkTab('home', 0);
  await tabPage.locator('.book-card').first().click({ button: 'right' });
  assert.equal((await state(tabPage)).batchMode, 'books');
  await swipe(tabPage, 315, 340, 65, 345);
  await checkTab('home', 0);
  await tabPage.evaluate(() => window.__handleBack());
  await tabPage.locator('#dock [data-view="settings"]').click();
  await tabPage.waitForTimeout(700);
  await checkTab('settings', 2);
  await tabPage.goBack();
  await tabPage.waitForTimeout(400);
  await checkTab('home', 0);
  await b.context.close();
  pass('真实触摸事件双向切页，短拖、纵滚、筛选条、多选不误切，保留滚动位置与卡片 DOM，导航和历史同步');

  console.log('\n— v1.9 功能 03 · 暗色模式柔和配色与对比度');
  const c = await newPage(browser, logs);
  const darkPage = c.page;
  debugPage = darkPage;
  const checkContrast = async selector => {
    const colors = await darkPage.locator(selector).evaluate(el => {
      const style = getComputedStyle(el);
      return [style.color, style.backgroundColor];
    });
    assert.ok(contrast(...colors) >= 4.5, selector + ' 对比不足 ' + colors);
  };
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await darkPage.locator('.home-top [data-action="toggle-theme"]').click();
      await darkPage.waitForFunction(() => window.__shilue.getState().theme === 'dark');
      await darkPage.waitForTimeout(850);
    }
    const palette = await darkPage.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      return ['--ink', '--paper', '--surface', '--primary-ink'].map(token => css.getPropertyValue(token).trim());
    });
    assert.ok(contrast(palette[0], palette[1]) >= 12);
    assert.ok(contrast(palette[0], palette[2]) >= 10);
    assert.ok(contrast(palette[3], palette[1]) >= 4.5);
    await checkContrast('.dock__item.is-active .dock__symbol');
    await checkContrast('.empty-home .btn--primary');
  }
  await darkPage.screenshot({ path: path.join(screenshotDir, 'v19-dark-home.png') });
  await seed(darkPage);
  const switchView = async view => {
    await darkPage.locator('#dock [data-view="' + view + '"]').click();
    await darkPage.waitForFunction(name => window.__shilue.getState().view === name, view);
    await darkPage.waitForTimeout(520);
  };
  const alternate = darkPage.locator('#screen [data-alternate="true"]');
  await alternate.click();
  assert.equal(await alternate.getAttribute('aria-pressed'), 'true');
  assert.equal(await darkPage.locator('#screen .book-grid.is-list .book-card').count(), 3);
  await switchView('images');
  await checkContrast('#screen .filter-chip.is-active');
  await alternate.click();
  assert.equal(await darkPage.locator('#screen .masonry.is-compact .shot-card').count(), 10);
  await darkPage.reload();
  await darkPage.waitForFunction(() => window.__shilue?.getState().loaded);
  assert.equal(await alternate.getAttribute('aria-pressed'), 'true');
  assert.equal(await darkPage.locator('#screen .masonry.is-compact').count(), 1);
  await switchView('home');
  assert.equal(await darkPage.locator('#screen .book-grid.is-list').count(), 1);
  await switchView('settings');
  assert.ok(!(await darkPage.locator('#screen').innerText()).includes('仅存本机'));
  await c.context.close();
  pass('深浅主题、主按钮与导航对比达标，书架和图片布局在重载后分别保留');

  console.log('\n— v1.9 功能 04 · 原创重绘图标与启动画面全链路');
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
    let radius = 0;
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
        radius = Math.max(radius, Math.hypot(x + 0.5 - canvas.width / 2, y + 0.5 - canvas.height / 2));
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (alpha === 0) transparent += 1;
      else if (alpha === 255) opaque += 1;
      else {
        semi += 1;
      }
    }
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
    return {
      width: canvas.width, height: canvas.height, transparent, semi, opaque, radius,
      bbox: [minX, minY, maxX + 1, maxY + 1],
      corners: [pixel(0, 0), pixel(canvas.width - 1, 0), pixel(0, canvas.height - 1), pixel(canvas.width - 1, canvas.height - 1)],
      center: pixel(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2)),
    };
  }, dataUrl);
  const d = await newPage(browser, logs);
  debugPage = d.page;
  const iconStats = {};
  assert.equal(await d.page.locator('.home-top img.brand-mark').evaluate(img => img.naturalWidth), 192);
  assert.ok(await d.page.locator('.hero-art img').evaluate(img => img.complete && img.naturalWidth > 0));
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
    if (name === 'androidForeground') assert.ok(stats.radius <= 126, '主体每个像素均在直径 63dp 的安全圆内');
    iconStats[name] = { size: stats.width, transparent: stats.transparent, semi: stats.semi, opaque: stats.opaque, bbox: stats.bbox };
  }
  assert.equal(iconStats.web192.size, 192);
  assert.equal(iconStats.web512.size, 512);
  assert.equal(iconStats.androidForeground.size, 432);
  const adaptiveBbox = iconStats.androidForeground.bbox;
  const adaptiveVisibleWidth = adaptiveBbox[2] - adaptiveBbox[0];
  const adaptiveVisibleHeight = adaptiveBbox[3] - adaptiveBbox[1];
  assert.ok(adaptiveVisibleWidth >= 165 && adaptiveVisibleWidth <= 184 && adaptiveVisibleHeight >= 170 && adaptiveVisibleHeight <= 192, JSON.stringify(adaptiveBbox));
  assert.ok(Math.abs(adaptiveBbox[0] + adaptiveBbox[2] - 432) < 12 && Math.abs(adaptiveBbox[1] + adaptiveBbox[3] - 432) < 12, '主体居中');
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
  assert.ok(colors.includes('<color name="ic_launcher_background">#FFE891</color>'));
  const resDir = path.join(root, 'android', 'app', 'src', 'main', 'res');
  const baseTheme = await fs.readFile(path.join(resDir, 'values', 'themes.xml'), 'utf8');
  const v31Theme = await fs.readFile(path.join(resDir, 'values-v31', 'themes.xml'), 'utf8');
  assert.ok(baseTheme.includes('android:windowBackground">@color/cream<'), 'Android 8–11 启动时只显示底色');
  assert.ok(v31Theme.includes('windowSplashScreenAnimatedIcon">@drawable/ic_splash<'));
  assert.ok(v31Theme.includes('windowSplashScreenIconBackgroundColor">@android:color/transparent<'));
  assert.ok(splash.includes('android:fillColor="#00000000"'), 'Android 12+ 使用透明占位图');
  await assert.rejects(fs.access(path.join(resDir, 'drawable-xxxhdpi', 'ic_splash_art.png')));
  await assert.rejects(fs.access(path.join(root, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_launcher_monochrome.xml')));
  const iconSvg = await fs.readFile(path.join(root, 'app', 'assets', 'icons', 'icon.svg'), 'utf8');
  const artMaster = await fs.readFile(path.join(root, 'tools', 'icon-art.svg'), 'utf8');
  assert.equal(iconSvg, artMaster, '发布图标应是 tools/icon-art.svg 的原始矢量稿');
  assert.ok(iconSvg.includes('id="mark"') && iconSvg.includes('id="ribbon"') && iconSvg.includes('#FFE891'), '新图标应为自绘的晴日图册图标');
  assert.ok(!iconSvg.includes('data:image/png;base64'), '新图标是独立矢量重绘，不嵌入用户原图');
  // Verify boot loader in a page where app.js is intentionally blocked so boot markup is observable.
  const bootContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const bootPage = await bootContext.newPage();
  await bootPage.route('**/js/app.js', (route) => route.abort());
  await bootPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  assert.equal(await bootPage.locator('.boot__icon').count(), 1);
  assert.equal(await bootPage.locator('.boot').evaluate(el => getComputedStyle(el).opacity), '0', '动效开始前不闪现静态图标');
  await bootPage.waitForFunction(() => { const img = document.querySelector('.boot__icon'); return img.complete && img.naturalWidth === 192; });
  assert.equal(await bootPage.locator('.boot__icon').evaluate((img) => getComputedStyle(img).width), '96px');
  assert.equal(await bootPage.locator('.boot__icon').evaluate((img) => getComputedStyle(img).filter), 'none', '加载页图标不再叠加暗色投影/描边');
  await bootContext.close();
  await d.context.close();
  pass('图标主体在自适应图标安全区内，系统启动窗口不显示第二枚图标');

  const timings = {};
  for (const mode of ['normal', 'slow', 'system', 'setting']) {
    const launch = await browser.newPage({ reducedMotion: mode === 'system' ? 'reduce' : 'no-preference' });
    await launch.addInitScript(mode => {
      if (mode === 'setting') localStorage.setItem('shilue:reduce', 'true');
      window.intro = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.closest('.boot')) window.intro.push([this.className, options.duration, performance.now(), options.delay || 0]);
        return animate.call(this, frames, options);
      };
      const observer = new MutationObserver(() => {
        if (!window.introEnd && document.querySelector('.boot__intro[hidden]')) {
          window.introEnd = performance.now();
          window.showingProgress = document.querySelector('.boot__line').offsetWidth > 0;
        }
        if (document.querySelector('.empty-home')) {
          window.readyTime = performance.now();
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true, attributeFilter: ['hidden'] });
    }, mode);
    if (mode === 'slow') {
      await launch.route('**/js/db.js', async route => {
        const response = await route.fetch();
        const body = (await response.text()).replace('async function getAllBooks() {',
          'async function getAllBooks() { await new Promise(r => setTimeout(r, 1600)); window.booksReady = performance.now();');
        await route.fulfill({ response, body });
      });
    }
    await launch.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await launch.waitForFunction(() => window.readyTime);
    const { intro, ready, books, end, progress } = await launch.evaluate(() => ({
      intro: window.intro, ready: window.readyTime, books: window.booksReady,
      end: window.introEnd, progress: window.showingProgress,
    }));
    timings[mode] = intro.length ? Math.round(end - intro[0][2]) : 0;
    if (mode === 'normal' || mode === 'slow') {
      assert.deepEqual(intro.map(([target, duration]) => [target, duration]),
        [['boot__icon', 720], ['boot__brand', 940], ['boot__intro', 180]]);
      assert.equal(intro[1][3] + intro[1][1], intro[2][3], '应用名显现后接淡出');
      assert.equal(intro[2][3] + intro[2][1], 1300, '开屏动效共 1.3 秒');
      assert.ok(timings[mode] >= 1250 && timings[mode] < 1600);
      if (mode === 'slow') assert.ok(progress && end < books && ready >= books, '慢读取不延长开场，等待时只显示进度条');
    } else {
      assert.deepEqual(intro, []);
    }
    await launch.close();
  }
  pass('开场与读取并行，系统和应用的减少动态效果均跳过开场', JSON.stringify(timings));

  const shelf = await newPage(browser, logs);
  const booksPage = shelf.page;
  debugPage = booksPage;
  await seed(booksPage);
  await booksPage.evaluate(async () => {
    const db = await import('./js/db.js');
    await db.putBook({ id: 'empty', title: '海边露营', color: '#FF9A7C', createdAt: 1, updatedAt: 1 });
  });
  const reopen = async () => {
    await booksPage.reload();
    await booksPage.waitForFunction(() => window.__shilue?.getState().loaded);
  };
  const shelfIds = () => booksPage.locator('#screen .book-card').evaluateAll(cards => cards.map(card => card.dataset.bookId));
  const changePin = async (id, pin, rank) => {
    await booksPage.locator(`#screen .book-card[data-book-id="${id}"]`).click();
    await booksPage.locator('#screen [data-action="open-book-menu"]').click();
    const button = booksPage.locator('[data-menu-action="pin"]');
    assert.equal((await button.innerText()).trim(), pin ? '置顶攻略册' : '取消置顶');
    await button.click();
    await button.waitFor({ state: 'detached' });
    await booksPage.locator('#screen .post-top .book-pin').waitFor({ state: pin ? 'visible' : 'detached' });
    if (rank) assert.equal(await booksPage.locator('#screen .gencover__number').textContent(), rank);
    await booksPage.locator('#screen [data-action="back-book"]').click();
    await booksPage.waitForSelector('#screen .book-card');
  };
  await reopen();
  const initial = await shelfIds();
  assert.equal(initial.length, 4);
  assert.equal(initial[3], 'empty');
  const updates = async () => Object.fromEntries((await state(booksPage)).books.map(b => [b.id, b.updatedAt]));
  const originalDates = await updates();
  await changePin('empty', true, 'No. 01');
  assert.deepEqual(await shelfIds(), ['empty', ...initial.slice(0, 3)]);
  await changePin(initial[2], true);
  await reopen();
  assert.deepEqual(await shelfIds(), [initial[2], 'empty', initial[0], initial[1]]);
  assert.equal(await booksPage.locator('#screen .book-card .book-pin').count(), 2);
  assert.match(await booksPage.locator('#screen .book-card').first().getAttribute('aria-label'), /已置顶/);
  await booksPage.waitForTimeout(500);
  await booksPage.screenshot({ path: path.join(screenshotDir, 'pinned-shelf.png') });
  await booksPage.getByRole('button', { name: '列表视图' }).click();
  await booksPage.waitForSelector('#screen .is-list .book-pin');
  await changePin('empty', false, 'No. 04');
  assert.deepEqual(await shelfIds(), [initial[2], initial[0], initial[1], 'empty']);
  await changePin(initial[2], false);
  await reopen();
  assert.deepEqual(await shelfIds(), initial);
  assert.deepEqual(await updates(), originalDates);
  assert.equal(await booksPage.locator('.book-pin').count(), 0);
  await shelf.context.close();
  pass('空册与有图册都能置顶，重启保留顺序，切换布局、取消置顶和封面编号正确，更新时间不变');

  const storage = await newPage(browser, logs);
  debugPage = storage.page;
  const library = storage.page;
  await seed(library);
  await library.locator('.book-card').first().click();
  const [picker] = await Promise.all([library.waitForEvent('filechooser'), library.locator('.post-add').click()]);
  const personalFile = path.join(root, 'tests', 'fixtures', 'secret.jpg');
  await picker.setFiles(personalFile);
  await library.locator('#import-save-names').click();
  await library.waitForSelector('#import-names-form', { state: 'detached' });
  const personal = (await state(library)).images.find((image) => !image.isDemo);
  assert.ok(personal);
  await library.locator('[data-action="back-book"]').click();
  await library.locator('#dock [data-view="settings"]').click();
  await library.locator('#screen [data-action="remove-demo"]').click();
  await library.locator('[data-confirm-action]').click();
  await library.waitForFunction(() => window.__shilue.getState().images.length === 1);
  await library.reload({ waitUntil: 'networkidle' });
  await library.waitForFunction(() => window.__shilue?.getState().loaded);
  const saved = await state(library);
  assert.equal(saved.books.length, 1);
  assert.equal(saved.books[0].isDemo, false);
  assert.equal(saved.books[0].coverId, personal.id);
  assert.equal(saved.images[0].bookId, saved.books[0].id);
  const bytesMatch = await library.evaluate(async ({ id, expected }) => {
    const db = await import('./js/db.js');
    const blob = await db.getOriginal(id);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return btoa(Array.from(bytes, (value) => String.fromCharCode(value)).join('')) === expected;
  }, { id: personal.id, expected: (await fs.readFile(personalFile)).toString('base64') });
  assert.ok(bytesMatch);
  await library.evaluate(() => window.__shilue.seedDemo());
  assert.equal((await state(library)).images.length, 11);
  pass('示例册导入个人原图，移除示例并重启后原图逐字节一致，重新载入示例无冲突');

  const rollback = await library.evaluate(async (id) => {
    const db = await import('./js/db.js');
    const before = await db.getOriginal(id);
    const put = IDBObjectStore.prototype.put;
    let refused = false;
    try {
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'books') throw new Error('模拟封面写入失败');
        return put.apply(this, args);
      };
      await db.removeImages([id]);
    } catch (error) {
      refused = error.message === '模拟封面写入失败';
    } finally {
      IDBObjectStore.prototype.put = put;
    }
    let rejected = false;
    try {
      await db.addImages([{ id: 'missing-parent', bookId: 'unknown' }], [{ id: 'missing-parent', blob: before }]);
    } catch (error) {
      rejected = error.message === '攻略册不存在';
    }
    const images = await db.getAllImages();
    return refused && rejected && images.some((image) => image.id === id)
      && (await db.getOriginal(id))?.size === before.size
      && !images.some((image) => image.id === 'missing-parent') && !await db.getOriginal('missing-parent');
  }, personal.id);
  assert.ok(rollback);
  await storage.context.close();
  pass('模拟封面更新失败和导入时攻略册不存在，事务全部回滚，原图和图片记录一致');

  assert.deepEqual(logs, [], `console/page errors:\n${logs.join('\n')}`);
  pass('分页窗口、原生滑屏与底部导航、暗色配色与新图标全流程 0 console/page error');
  console.log(`\nALL ${results.length} V1.9 FEATURE CHECKS PASSED`);
} catch (error) {
  exitCode = 1;
  console.error('\nV1.9 FEATURE TEST FAILURE:', error && error.stack ? error.stack : error);
  try {
    console.error('LOGS', logs.slice(-30));
    if (debugPage) console.error('IMAGE WINDOW', await debugPage.evaluate(() => window.__shilue?.getImageWindow?.()));
  } catch (inner) { /* noop */ }
} finally {
  await browser.close().catch(() => {});
}
process.exit(exitCode);
