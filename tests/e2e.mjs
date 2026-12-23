import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..');
const previewDir = process.env.TEST_OUTPUT || path.join(projectRoot, 'preview');
const screenshotDir = path.join(previewDir, 'screenshots');
const albumDir = path.join(projectRoot, '.tooling', 'tmp', 'e2e-album');
const baseUrl = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const fixtures = ['route.jpg', 'boss.jpg', 'build.jpg'].map((name) => path.join(here, 'fixtures', name));
const results = [];
let currentPhase = 'boot';
const runClock = { start: Date.now() };

await fs.mkdir(screenshotDir, { recursive: true });
await fs.mkdir(albumDir, { recursive: true });

function step(name) {
  currentPhase = name;
  console.log(`\n— [${((Date.now() - runClock.start) / 1000).toFixed(1)}s] ${name}`);
}

function pass(name, detail = '') {
  results.push({ name, detail });
  console.log(`  PASS ${name}${detail ? ` · ${detail}` : ''}`);
}

function attachDiagnostics(page, logs) {
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(`[${((Date.now() - runClock.start) / 1000).toFixed(1)}s ${currentPhase}] [console.error] ${message.text()}`);
  });
  page.on('pageerror', (error) => logs.push(`[${currentPhase}] [pageerror] ${error.stack || error.message}`));
  page.on('requestfailed', (request) => logs.push(`[${((Date.now() - runClock.start) / 1000).toFixed(1)}s ${currentPhase}] [requestfailed] ${request.url()} ${request.failure()?.errorText || ''}`));
}

async function makePage(browser, { seeded = false, native = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    colorScheme: 'light',
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  if (native) {
    await page.addInitScript(() => {
      window.__nativeCalls = [];
      window.ShilueNative = {
        setTheme(value) { window.__nativeCalls.push(['setTheme', value]); },
        setOverlayBars(value) { window.__nativeCalls.push(['setOverlayBars', value]); },
        haptic() {},
        openExternal() {},
      };
    });
  }
  const logs = [];
  attachDiagnostics(page, logs);
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shilue && window.__shilue.getState().loaded);
  if (seeded) {
    await page.evaluate(() => window.__shilue.seedDemo());
    await page.waitForFunction(() => window.__shilue.getState().images.length === 10);
    await page.waitForTimeout(900);
  }
  return { context, page, logs };
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(screenshotDir, `${name}.png`), fullPage: false });
}

async function getState(page) {
  return page.evaluate(() => window.__shilue.getState());
}

async function longPress(page, selector, index = 0) {
  const box = await page.locator(selector).nth(index).boundingBox();
  assert.ok(box, `longPress target missing: ${selector}[${index}]`);
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 110));
  await page.mouse.down();
  await page.waitForTimeout(530);
  await page.mouse.up();
  await page.waitForTimeout(80);
}

async function layoutRects(page, selectors) {
  return page.evaluate((list) => {
    const out = {};
    for (const sel of list) {
      out[sel] = [...document.querySelectorAll(sel)].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map((value) => Number(value.toFixed(3)));
      });
    }
    return out;
  }, selectors);
}

function assertRectsStable(before, after, label, tolerance = 0.05) {
  assert.deepEqual(Object.keys(after), Object.keys(before), `${label}: selector set changed`);
  for (const sel of Object.keys(before)) {
    assert.equal(after[sel].length, before[sel].length, `${label}: ${sel} count changed`);
    before[sel].forEach((rect, index) => {
      rect.forEach((value, axis) => {
        const delta = Math.abs(after[sel][index][axis] - value);
        assert.ok(delta <= tolerance, `${label}: ${sel}[${index}] axis ${axis} shifted ${after[sel][index][axis] - value}px`);
      });
    });
  }
}

async function waitNoOpenDialog(page) {
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.waitForTimeout(160);
}

async function waitImageReady(page, selector = '#viewer-img') {
  await page.waitForFunction((sel) => {
    const img = document.querySelector(sel);
    return img && img.complete && img.naturalWidth > 0;
  }, selector, { timeout: 10000 });
  await page.waitForTimeout(160);
}

async function auditPage(page, label, { fixed = false } = {}) {
  const report = await page.evaluate((fixedMode) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dialog = document.querySelector('dialog[open]');
    const issues = [];
    if (document.documentElement.scrollWidth > vw + 1) issues.push(`page scrollWidth ${document.documentElement.scrollWidth}`);
    if (!dialog && fixedMode && document.documentElement.scrollHeight > vh + 1) issues.push(`page scrollHeight ${document.documentElement.scrollHeight} > ${vh}`);
    const scope = dialog || document.querySelector('#screen');
    if (!scope) return { issues };
    const scrollAncestors = '.masonry, .book-grid, .filter-row, .post-slides, .search-results, .import-list, .reorder-list, .sheet--tall, .layer--over-viewer .sheet';
    scope.querySelectorAll('button, h1, h2, .post-title, .post-note, .page-title, .settings-foot').forEach((el) => {
      if (el.closest('[aria-hidden="true"]')) return;
      if (el.closest(scrollAncestors)) return;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (r.left < -2 || r.right > vw + 2) {
        const name = (el.getAttribute('aria-label') || el.className || el.tagName).toString().slice(0, 30);
        issues.push(`${name} horizontal out-of-bounds ${r.left.toFixed(0)}..${r.right.toFixed(0)}`);
      }
      if (!dialog && fixedMode && (r.top < -2 || r.bottom > vh + 2)) {
        const name = (el.getAttribute('aria-label') || el.className || el.tagName).toString().slice(0, 30);
        issues.push(`${name} vertical out-of-bounds ${r.top.toFixed(0)}..${r.bottom.toFixed(0)}`);
      }
    });
    return { issues };
  }, fixed);
  assert.deepEqual(report.issues, [], `layout overflow on ${label}: ${report.issues.join(' | ')}`);
}

async function assertPostSplit(page, label) {
  const geometry = await page.evaluate(() => {
    const media = document.querySelector('.post-media')?.getBoundingClientRect();
    const panel = document.querySelector('.post-panel')?.getBoundingClientRect();
    const add = document.querySelector('.post-bottom .btn')?.getBoundingClientRect();
    const title = document.querySelector('.post-title')?.getBoundingClientRect();
    const note = document.querySelector('.post-note')?.getBoundingClientRect();
    return {
      height: window.innerHeight,
      scrollHeight: document.documentElement.scrollHeight,
      media: media ? [media.top, media.bottom, media.height] : null,
      panel: panel ? [panel.top, panel.bottom, panel.height] : null,
      title: title ? [title.top, title.bottom] : null,
      note: note ? [note.top, note.bottom] : null,
      add: add ? [add.top, add.bottom] : null,
      bodyOverflow: getComputedStyle(document.body).overflow,
    };
  });
  assert.ok(geometry.media && geometry.panel, `${label}: post media/panel missing`);
  assert.equal(geometry.scrollHeight, geometry.height, `${label}: guide book page must not scroll vertically`);
  assert.ok(Math.abs(geometry.media[2] - geometry.height * 2 / 3) <= 2, `${label}: media should be top 2/3 (${geometry.media[2]} vs ${geometry.height * 2 / 3})`);
  assert.ok(Math.abs(geometry.panel[2] - geometry.height / 3) <= 2, `${label}: panel should be bottom 1/3 (${geometry.panel[2]} vs ${geometry.height / 3})`);
  assert.ok(geometry.add && geometry.add[1] <= geometry.height - 8, `${label}: add button must stay on screen`);
  assert.ok(geometry.title && geometry.title[1] < geometry.height - 40, `${label}: image name must stay inside the post panel`);
  assert.ok(geometry.note && geometry.note[1] < geometry.height - 40, `${label}: note must stay inside the post panel`);
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
let mainContext;
let exitCode = 0;

try {
  step('01 · 空书架 / 新建攻略册 / 相册导入');
  const main = await makePage(browser);
  mainContext = main.context;
  const { page, logs } = main;

  let state = await getState(page);
  assert.equal(state.view, 'home');
  assert.equal(state.books.length, 0);
  assert.equal(await page.evaluate(() => window.__shilue.version), '2.0.1');
  assert.equal(await page.locator('.empty-home').count(), 1);
  assert.equal(await page.locator('.hero-art').count(), 1);
  assert.equal((await page.locator('.empty-title').innerText()).replace(/\s+/g, ''), '好攻略，不再走散。');
  assert.equal(await page.locator('.trust-row li').count(), 0);
  assert.equal(await page.locator('.empty-home [data-action="new-book"]').count(), 1, '空书架显示主操作按钮');
  assert.equal(await page.locator('.home-top [data-action="new-book"]').count(), 0, '空书架隐藏重复入口');
  assert.equal(await page.locator('#screen [data-action="seed-demo"]').count(), 0, '空态不保留第二个示例按钮');
  assert.equal(await page.locator('.home-signoff').count(), 0, '旧版英文落款应已删除');
  assert.deepEqual((await page.locator('#dock .dock__item').allInnerTexts()).map((text) => text.trim()), ['书架', '图片', '我的']);
  assert.equal(await page.locator('#dock [data-view="images"]').count(), 1);
  const bodyText = await page.locator('body').innerText();
  for (const forbidden of ['YOUR PRIVATE GUIDE SHELF', 'KEEP THE GOOD GUIDES', 'SAVED LOCALLY', 'PRIVATE GUIDE BOOK', 'ALL SNAPSHOTS', 'MY LITTLE VAULT', 'SEARCH YOUR SHELF', 'GUIDE SHOT']) {
    assert.ok(!bodyText.includes(forbidden), `残留英文标语: ${forbidden}`);
  }
  assert.equal(await page.evaluate(() => window.__handleBack()), false);
  await auditPage(page, 'home-empty');
  await shot(page, '01-home-empty');
  pass('空书架展示插画、单一新建入口与三栏底部导航');

  await page.locator('.empty-home [data-action="new-book"]').click();
  await page.waitForSelector('#book-form');
  await page.waitForTimeout(460);
  await auditPage(page, 'new-book-sheet');
  await shot(page, '02-new-book');
  await page.locator('#book-submit').click();
  assert.equal(await page.locator('#book-title-error').innerText(), '请填写攻略册名称');
  await page.locator('#book-title-input').fill('雾港夜航');
  await page.locator('.swatch').nth(1).click();
  await page.locator('#book-submit').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'book');
  await waitNoOpenDialog(page);
  await page.waitForTimeout(500);
  state = await getState(page);
  const bookId = state.bookId;
  assert.ok(bookId);
  assert.equal(state.books[0].title, '雾港夜航');
  assert.equal(state.books[0].color, '#FF9A7C');
  assert.equal(await page.locator('.post-top__title').innerText(), '雾港夜航');
  assert.equal(await page.locator('.post-title').innerText(), '雾港夜航');
  assert.equal(await page.locator('.post-note').innerText(), '从相册选择图片，可一次添加多张。');
  assert.equal(await page.locator('.post-slide--empty').count(), 1);
  assert.equal(await page.locator('.post-slide--empty .gencover__initial').textContent(), '雾');
  assert.equal(await page.locator('.post-slide--empty .gencover__number').textContent(), 'No. 01');
  assert.equal(await page.locator('.post-top .post-top__btn').count(), 2);
  await assertPostSplit(page, 'empty-post');
  await auditPage(page, 'empty-post', { fixed: true });
  await shot(page, '03-book-empty');
  pass('新建攻略册：编辑感表单、校验、封面色；空册进入上 2/3 下 1/3 的帖子页');

  const albumFiles = [];
  for (let index = 0; index < fixtures.length; index += 1) {
    const target = path.join(albumDir, `album-${index + 1}.jpg`);
    await fs.copyFile(fixtures[index], target);
    albumFiles.push(target);
  }
  const hashesBefore = [];
  for (const file of albumFiles) hashesBefore.push(sha256(await fs.readFile(file)));
  const chooserPromise = page.waitForEvent('filechooser');
  await page.locator('.post-add').click();
  const chooser = await chooserPromise;
  await chooser.setFiles(albumFiles);
  await page.waitForSelector('#import-names-form', { timeout: 20000 });
  await page.waitForTimeout(420);
  const names = ['第一章｜全收集路线', '无伤打法｜三阶段', '配装速查｜词条优先级'];
  for (let index = 0; index < names.length; index += 1) {
    await page.locator('[data-import-name]').nth(index).fill(names[index]);
  }
  assert.equal(await page.locator('.sheet__head h2').innerText(), '已保存');
  assert.ok((await page.locator('.sheet__sub').innerText()).includes('3 张'));
  assert.equal(await page.locator('.sheet .eyebrow').count(), 0, '导入命名页已去掉英文小标题');
  await shot(page, '04-import-names');
  await page.locator('#import-save-names').click();
  await waitNoOpenDialog(page);
  await page.waitForFunction(() => document.querySelectorAll('.post-slide[data-id]').length === 3);
  await page.waitForTimeout(800);
  state = await getState(page);
  assert.equal(state.images.length, 3);
  assert.deepEqual(state.images.map((image) => image.name).sort(), [...names].sort());
  const ordered = [...state.images].sort((a, b) => a.order - b.order);
  assert.equal(state.books[0].coverId, ordered[0].id);
  assert.equal(state.postIndex, 0);
  assert.equal(await page.locator('.post-title').innerText(), ordered[0].name);
  assert.equal((await page.locator('#post-counter').innerText()).replace(/\s+/g, ' '), '01 / 03');
  const storedHashes = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shilue-local-library');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const images = await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readonly');
      const request = tx.objectStore('images').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const out = [];
    for (const image of images) {
      const blob = await new Promise((resolve, reject) => {
        const tx = db.transaction('originals', 'readonly');
        const get = tx.objectStore('originals').get(image.id);
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => reject(get.error);
      });
      const buffer = await blob.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      out.push([...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''));
    }
    db.close();
    return out;
  });
  for (const hash of hashesBefore) assert.ok(storedHashes.includes(hash), '原图字节应逐字节保存在 IndexedDB');
  pass('多选导入：短命名面板、封面、3 张原图与源文件 SHA-256 逐一相同');

  for (const file of albumFiles) await fs.unlink(file);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shilue && window.__shilue.getState().loaded);
  await page.waitForFunction(() => document.querySelectorAll('.post-slide[data-id]').length === 3);
  await page.waitForTimeout(800);
  state = await getState(page);
  assert.equal(state.images.length, 3);
  assert.equal(state.view, 'book');
  assert.equal(state.postIndex, 0);
  assert.equal(await page.locator('.post-title').innerText(), ordered[0].name);
  await waitImageReady(page, '.post-slide[data-id] img');
  await assertPostSplit(page, 'post-after-reload');
  await auditPage(page, 'post-after-reload', { fixed: true });
  await shot(page, '05-post-view');
  pass('删除相册源文件并刷新后仍在；攻略册固定一屏（2:1），无页面纵向滚动');

  step('02 · 帖子翻页 / 看图 / 编辑与封面');
  await page.locator('[data-action="post-next"]').click();
  await page.waitForTimeout(650);
  state = await getState(page);
  assert.equal(state.postIndex, 1);
  assert.equal(await page.locator('.post-title').innerText(), ordered[1].name);
  assert.equal((await page.locator('#post-counter').innerText()).replace(/\s+/g, ' '), '02 / 03');
  assert.ok((await page.locator('.post-note').innerText()).length > 0);
  await shot(page, '06-post-next');
  await page.locator('#post-media').evaluate((el) => { el.scrollLeft = el.clientWidth * 2; });
  await page.waitForTimeout(500);
  state = await getState(page);
  assert.equal(state.postIndex, 2);
  assert.equal(await page.locator('.post-title').innerText(), ordered[2].name);
  assert.equal((await page.locator('#post-counter').innerText()).replace(/\s+/g, ' '), '03 / 03');
  await page.locator('[data-action="post-prev"]').click();
  await page.waitForTimeout(480);
  await page.locator('[data-action="post-prev"]').click();
  await page.waitForTimeout(520);
  assert.equal((await getState(page)).postIndex, 0);
  pass('左右翻页与横向滑动：图片、序号、名称和备注同步更新');

  const firstImage = ordered[0];
  const secondImage = ordered[1];
  const thirdImage = ordered[2];
  const openProbe = await page.evaluate((id) => {
    document.querySelector(`.post-slide[data-id="${CSS.escape(id)}"]`).click();
    const surface = document.querySelector('.viewer-surface');
    const animations = surface ? surface.getAnimations() : [];
    animations.forEach((animation) => { animation.pause(); animation.currentTime = 0; });
    const frames = animations.flatMap((animation) => animation.effect.getKeyframes());
    const props = [...new Set(frames.flatMap((frame) => Object.keys(frame).filter((key) => !['offset', 'easing', 'composite', 'computedOffset'].includes(key))))];
    return {
      flightLayer: Boolean(document.querySelector('.viewer-flight')),
      props,
      durations: animations.map((animation) => animation.effect.getTiming().duration),
      transforms: frames.map((frame) => frame.transform).filter(Boolean),
      hasImage: Boolean(document.querySelector('#viewer-img')),
    };
  }, firstImage.id);
  assert.equal(openProbe.flightLayer, false, '打开看图不再创建可能拉伸图片的独立飞行层');
  assert.equal(openProbe.hasImage, true);
  assert.ok(openProbe.durations.includes(280), '看图器以 280ms 均匀缩放并淡入');
  assert.deepEqual(openProbe.props.sort(), ['opacity', 'transform'], '看图入场只动画透明度和均匀缩放');
  assert.ok(openProbe.transforms.length >= 2);
  for (const transform of openProbe.transforms) {
    assert.ok(!/scale\([^)]*,/.test(transform), `不允许非等比缩放导致图片变形：${transform}`);
  }
  await page.evaluate(() => document.querySelector('.viewer-surface')?.getAnimations().forEach((animation) => animation.play()));
  await page.waitForSelector('dialog[data-layer-kind="viewer"][open]');
  await waitImageReady(page);
  await page.waitForTimeout(580);
  await page.waitForFunction((width) => document.querySelector('#viewer-img')?.naturalWidth === width, firstImage.width, { timeout: 5000 });
  assert.equal(await page.locator('#viewer-title-text').innerText(), firstImage.name);
  assert.equal(await page.locator('#viewer-counter').innerText(), '1 / 3');
  await auditPage(page, 'viewer');
  await shot(page, '07-viewer');

  const imageBox = await page.locator('#viewer-img').boundingBox();
  assert.ok(imageBox && imageBox.width > 100 && imageBox.height > 100);
  const tapX = imageBox.x + imageBox.width / 2;
  const tapY = imageBox.y + imageBox.height / 2;
  await page.mouse.click(tapX, tapY);
  await page.waitForTimeout(80);
  await page.mouse.click(tapX, tapY);
  await page.waitForTimeout(440);
  let tapViewer = (await getState(page)).viewer;
  assert.ok(tapViewer.scale > 2.2, `第一次双击应放大（当前 ${tapViewer.scale}×）`);
  assert.equal(await page.locator('.viewer-surface').evaluate((el) => el.classList.contains('is-chrome-hidden')), false);
  await page.mouse.click(tapX, tapY);
  await page.waitForTimeout(80);
  await page.mouse.click(tapX, tapY);
  await page.waitForTimeout(460);
  tapViewer = (await getState(page)).viewer;
  assert.ok(Math.abs(tapViewer.scale - 1) < 0.02, `放大后再次双击应缩回 1×（当前 ${tapViewer.scale}×）`);
  assert.equal(await page.locator('#viewer-zoom-pill').isVisible(), false);
  const stableViewerRect = await page.locator('#viewer-img').boundingBox();
  await page.mouse.click(tapX, tapY);
  await page.waitForTimeout(780);
  assert.equal(await page.locator('.viewer-surface').evaluate((el) => el.classList.contains('is-chrome-hidden')), true);
  assert.equal(await page.locator('.viewer__top').evaluate((el) => el.hasAttribute('inert')), true);
  assert.equal(await page.locator('.viewer__controls').evaluate((el) => el.hasAttribute('inert')), true);
  const hiddenViewerRect = await page.locator('#viewer-img').boundingBox();
  for (const key of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(hiddenViewerRect[key] - stableViewerRect[key]) <= 0.05, `隐藏看图工具栏时图片不应缩放/位移（${key}: ${stableViewerRect[key]} → ${hiddenViewerRect[key]}）`);
  }
  await shot(page, '08-viewer-immersive');
  await page.mouse.click(tapX, tapY);
  await page.waitForTimeout(780);
  assert.equal(await page.locator('.viewer-surface').evaluate((el) => el.classList.contains('is-chrome-hidden')), false);
  const restoredViewerRect = await page.locator('#viewer-img').boundingBox();
  for (const key of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(restoredViewerRect[key] - stableViewerRect[key]) <= 0.05, `恢复工具栏时图片也不应发生缩放/位移（${key}）`);
  }
  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, -360);
  await page.waitForTimeout(240);
  let viewer = (await getState(page)).viewer;
  assert.ok(viewer.scale > 1.1, `滚轮应放大（${viewer.scale}）`);
  await page.locator('#viewer-zoom-pill').click();
  await page.waitForTimeout(360);
  viewer = (await getState(page)).viewer;
  assert.ok(Math.abs(viewer.scale - 1) < 0.001);
  pass('看图：不再用独立飞行图片；整层只做 280ms 等比淡入，杜绝拉伸；隐藏/恢复上下栏时图片尺寸与位置不变，inert、双击与滚轮缩放正常');

  await page.locator('#viewer-next').click();
  await waitImageReady(page);
  await page.waitForTimeout(440);
  assert.equal(await page.locator('#viewer-counter').innerText(), '2 / 3');
  await page.locator('.viewer-edit-pill').click();
  await page.waitForSelector('.sheet--shot-info');
  await page.waitForTimeout(430);
  await auditPage(page, 'shot-info');
  await shot(page, '09-edit-image');
  const newName = '无伤打法｜蚀日者三阶段';
  const noteText = '三阶段躲法 + 输出窗口。原帖：https://example.com/guides/boss-route';
  await page.locator('#shot-name-input').fill(newName);
  await page.locator('#shot-note-input').fill(noteText);
  await page.locator('#shot-save-btn').click();
  await page.waitForSelector('#shot-form', { state: 'detached' });
  await page.waitForTimeout(460);
  assert.equal(await page.locator('#viewer-title-text').innerText(), newName);
  state = await getState(page);
  assert.equal(state.images.find((image) => image.id === secondImage.id).name, newName);
  await page.locator('.viewer-edit-pill').click();
  await page.waitForSelector('.sheet--shot-info');
  await page.waitForTimeout(380);
  assert.equal(await page.locator('#source-link').getAttribute('href'), 'https://example.com/guides/boss-route');
  assert.equal(await page.locator('#source-host').innerText(), 'example.com');
  await page.locator('#shot-cover-btn').click();
  await page.waitForSelector('#shot-form', { state: 'detached' });
  await page.waitForTimeout(480);
  state = await getState(page);
  assert.equal(state.books[0].coverId, secondImage.id);
  await page.locator('.viewer__top [data-viewer="close"]').click();
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.waitForTimeout(540);
  state = await getState(page);
  assert.equal(state.postIndex, 1, '关闭看图后应留在最后查看的那张图');
  assert.equal(await page.locator('.post-title').innerText(), newName);
  assert.ok((await page.locator('.post-note').innerText()).includes('example.com'));
  assert.equal(await page.locator('.post-cover').count(), 1);
  await shot(page, '10-post-updated');
  pass('编辑名称、备注链接、设为封面后，帖子下半区立即更新');

  step('03 · 单张删除 / 撤销 / 永久删除');
  await page.locator('[data-action="post-next"]').click();
  await page.waitForTimeout(580);
  assert.equal((await getState(page)).postIndex, 2);
  await page.locator(`.post-slide[data-id="${thirdImage.id}"]`).click();
  await page.waitForSelector('dialog[data-layer-kind="viewer"][open]');
  await waitImageReady(page);
  await page.waitForTimeout(460);
  await page.locator('.viewer-edit-pill').click();
  await page.waitForSelector('.sheet--shot-info');
  await page.waitForTimeout(340);
  await page.locator('#shot-delete-btn').click();
  await page.waitForSelector('.modal');
  await page.waitForTimeout(300);
  await shot(page, '11-delete-confirm');
  await page.locator('[data-confirm-action]').click();
  await page.waitForFunction((id) => !window.__shilue.getState().images.some((image) => image.id === id), thirdImage.id, { timeout: 8000 });
  await page.waitForSelector('[data-toast-action]');
  await page.waitForTimeout(380);
  state = await getState(page);
  assert.equal(state.images.length, 2);
  assert.equal(state.viewer, null);
  assert.equal(await page.locator('.post-title').innerText(), newName);
  await shot(page, '12-delete-undo');
  await page.locator('[data-toast-action]').click();
  await page.waitForFunction(() => window.__shilue.getState().images.length === 3);
  await page.waitForFunction(() => document.querySelectorAll('.post-slide[data-id]').length === 3);
  await page.waitForTimeout(550);
  state = await getState(page);
  assert.equal(state.books[0].coverId, secondImage.id);
  pass('看图删除后回到攻略册并显示撤销；撤销恢复原图、名称、备注与封面');

  await page.locator('[data-action="post-next"]').click();
  await page.waitForTimeout(560);
  assert.equal((await getState(page)).postIndex, 2);
  await page.locator('[data-action="edit-current-shot"]').click();
  await page.waitForSelector('.sheet--shot-info');
  await page.waitForTimeout(340);
  await page.locator('#shot-delete-btn').click();
  await page.waitForSelector('.modal');
  await page.waitForTimeout(280);
  await page.locator('[data-confirm-action]').click();
  await page.waitForFunction((id) => !window.__shilue.getState().images.some((image) => image.id === id), thirdImage.id, { timeout: 8000 });
  await page.waitForSelector('[data-toast-action]');
  await page.waitForTimeout(7000);
  state = await getState(page);
  assert.equal(state.images.length, 2);
  assert.equal(state.viewer, null);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shilue && window.__shilue.getState().loaded);
  await page.waitForFunction(() => document.querySelectorAll('.post-slide[data-id]').length === 2);
  assert.equal((await getState(page)).images.length, 2);
  pass('帖子编辑面板直接删除同样有效；等过撤销期后刷新仍保持删除');

  step('04 · 调整攻略顺序');
  const orderedAfterDelete = [...(await getState(page)).images].sort((a, b) => a.order - b.order);
  assert.deepEqual(orderedAfterDelete.map((image) => image.id), [firstImage.id, secondImage.id]);
  await page.locator('.post-top [data-action="open-book-menu"]').click();
  await page.waitForSelector('[data-menu-action="reorder"]');
  await page.waitForTimeout(460);
  await shot(page, '13-book-menu');
  await page.locator('[data-menu-action="reorder"]').click();
  await page.waitForSelector('#reorder-list');
  await page.waitForTimeout(520);
  await shot(page, '14-reorder');
  await page.locator('#reorder-list .reorder-item').first().locator('[data-reorder-move="1"]').click();
  await page.waitForTimeout(320);
  let reorderNames = await page.locator('.reorder-item__name').allInnerTexts();
  assert.deepEqual(reorderNames, [newName, firstImage.name]);
  const lastRow = page.locator('#reorder-list .reorder-item').last();
  const firstRow = page.locator('#reorder-list .reorder-item').first();
  const gripBox = await lastRow.locator('[data-reorder-handle]').boundingBox();
  const firstBox = await firstRow.boundingBox();
  assert.ok(gripBox && firstBox);
  await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.move(firstBox.x + 100, firstBox.y + 12, { steps: 12 });
  await page.waitForTimeout(240);
  await page.mouse.up();
  await page.waitForTimeout(400);
  reorderNames = await page.locator('.reorder-item__name').allInnerTexts();
  assert.deepEqual(reorderNames, [firstImage.name, newName], '拖拽末行到首位后应恢复原顺序');
  await page.locator('.reorder-foot [data-layer-close]').click();
  await waitNoOpenDialog(page);
  await page.waitForTimeout(700);
  state = await getState(page);
  assert.equal(state.postIndex, 0);
  assert.equal(await page.locator('.post-title').innerText(), firstImage.name);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shilue && window.__shilue.getState().loaded);
  await page.waitForFunction(() => document.querySelectorAll('.post-slide[data-id]').length === 2);
  state = await getState(page);
  const persisted = state.images.filter((image) => image.bookId === bookId).sort((a, b) => a.order - b.order);
  assert.deepEqual(persisted.map((image) => image.id), [firstImage.id, secondImage.id]);
  pass('排序：上下箭头与手柄拖拽都能换位，顺序保存并在刷新后保持');

  step('05 · 帖子内选择与批量删除');
  await page.locator('[data-action="toggle-book-select"]').click();
  await page.waitForSelector('.post-screen.is-select-mode');
  await page.waitForTimeout(360);
  await page.locator(`.post-slide[data-id="${firstImage.id}"]`).click();
  assert.equal((await getState(page)).selected.length, 1);
  await page.locator('[data-action="post-next"]').click();
  await page.waitForTimeout(560);
  await page.locator(`.post-slide[data-id="${secondImage.id}"]`).click();
  await page.waitForTimeout(260);
  state = await getState(page);
  assert.equal(state.selected.length, 2);
  assert.equal((await page.locator('.post-note').innerText()).replace(/\s+/g, ' '), '已选 2 张 / 共 2 张');
  await shot(page, '15-post-select');
  await page.locator('[data-action="select-all"]').click();
  await page.waitForTimeout(200);
  state = await getState(page);
  assert.equal(state.selected.length, 0);
  assert.ok((await page.locator('.post-note').innerText()).includes('已选 0 张'));
  await page.locator('[data-action="select-all"]').click();
  assert.equal((await getState(page)).selected.length, 2);
  await page.locator('[data-action="ask-delete-selected"]').click();
  await page.waitForSelector('.modal');
  await page.waitForTimeout(280);
  await page.locator('[data-confirm-action]').click();
  await page.waitForFunction(() => window.__shilue.getState().images.length === 0, null, { timeout: 8000 });
  await page.waitForSelector('[data-toast-action]');
  await page.waitForTimeout(380);
  state = await getState(page);
  assert.equal(state.selectMode, false);
  assert.equal(await page.locator('.post-slide--empty').count(), 1);
  assert.equal(await page.locator('.post-slide--empty .gencover__initial').textContent(), '雾');
  assert.equal(await page.locator('.post-slide--empty .gencover__number').textContent(), 'No. 01');
  assert.equal(await page.locator('.post-note').innerText(), '从相册选择图片，可一次添加多张。');
  await page.locator('[data-toast-action]').click();
  await page.waitForFunction(() => window.__shilue.getState().images.length === 2);
  await page.waitForFunction(() => document.querySelectorAll('.post-slide[data-id]').length === 2);
  await page.waitForTimeout(480);
  assert.equal(await page.locator('.post-title').innerText(), firstImage.name);
  pass('批量选择留在帖子页内：滑动+点选、全选、取消全选、删除与撤销');

  step('06 · 所有攻略图 / 搜索');
  await page.locator('.post-top [data-action="back-book"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(650);
  assert.equal(await page.locator('.home-intro').count(), 1);
  assert.equal(await page.locator('.featured__tap').count(), 0, '首页不再保留中间的大图汇总');
  assert.equal(await page.locator('.new-book-tile').count(), 0, '首页不再保留底部大新建卡片');
  assert.equal(await page.locator('.book-card').count(), 1, '所有攻略册直接进入目录');
  assert.equal(await page.locator('.home-top [data-action="new-book"]').count(), 1);
  await page.locator('#dock [data-view="images"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'images');
  await page.waitForTimeout(850);
  assert.equal(await page.locator('#all-grid .shot-card').count(), 2);
  assert.equal(await page.locator('.filter-chip').count(), 2);
  assert.ok((await page.locator('#all-result-count').innerText()).includes('2 张'));
  await auditPage(page, 'all-images');
  await shot(page, '16-images-grid');
  await page.locator('#all-search').fill('无伤');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#all-grid .shot-card').count(), 1);
  assert.ok((await page.locator('#all-result-count').innerText()).includes('1 张'));
  await page.locator('#all-grid .shot-card__main').click();
  await page.waitForSelector('dialog[data-layer-kind="viewer"][open]');
  await waitImageReady(page);
  await page.waitForTimeout(480);
  assert.equal(await page.locator('#viewer-title-text').innerText(), newName);
  await page.locator('.viewer__top [data-viewer="close"]').click();
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.waitForTimeout(380);
  await page.locator('#dock [data-view="home"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(450);
  await page.locator('.home-top [data-action="open-search"]').click();
  await page.waitForSelector('.search-surface');
  await page.waitForTimeout(480);
  assert.equal(await page.locator('.search-chip').count(), 1);
  await shot(page, '17-search-empty');
  await page.locator('#search-input').fill('example.com');
  await page.waitForTimeout(340);
  assert.equal(await page.locator('#search-image-grid .shot-card').count(), 1);
  await shot(page, '18-search-results');
  await page.locator('#search-image-grid .shot-card__main').click();
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.waitForFunction(() => window.__shilue.getState().view === 'book');
  await page.waitForTimeout(520);
  state = await getState(page);
  assert.equal(await page.locator('.post-title').innerText(), newName);
  assert.equal(state.postIndex, 1);
  assert.ok((await page.locator('.post-note').innerText()).includes('example.com'));
  pass('上一版的「所有图片」与搜索都恢复：筛选、备注命中，点结果进入对应攻略册帖子');

  step('07 · 设置 / 主题 / 清空');
  await page.locator('.post-top [data-action="back-book"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(760);
  const homeAlignmentSelectors = ['.home-top', '.brand', '.topbar__actions', '.home-intro', '.home-intro h1', '.layout-group', '.book-grid', '.book-card', '#dock'];
  const homeLightRects = await layoutRects(page, homeAlignmentSelectors);
  await page.locator('#dock [data-view="settings"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'settings');
  await page.waitForTimeout(600);
  assert.equal(await page.locator('#screen .page-title').innerText(), '我的');
  assert.equal(await page.locator('.vault-card').count(), 1);
  assert.equal(await page.locator('.promise-card').count(), 0, '设置页不再保留三行长承诺说明');
  assert.equal(await page.locator('.data-note').count(), 1);
  assert.ok((await page.locator('[data-action="check-updates"]').innerText()).includes('v2.0.1'));
  assert.ok((await page.locator('.settings-foot').innerText()).includes('Kurovsky'));
  const settingsAlignmentSelectors = ['#screen .page-head', '.settings-main', '.vault-card', '.settings-group', '.setting-row', '.settings-foot', '#dock'];
  const settingsLightRects = await layoutRects(page, settingsAlignmentSelectors);
  await auditPage(page, 'settings-light');
  await shot(page, '19-settings-light');
  await page.locator('.setting-row[data-action="toggle-theme"]').click();
  await page.waitForFunction(() => window.__shilue.getState().theme === 'dark');
  await page.waitForTimeout(780);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#161616');
  const settingsDarkRects = await layoutRects(page, settingsAlignmentSelectors);
  assertRectsStable(settingsLightRects, settingsDarkRects, '设置页 浅色 → 深色');
  assert.equal(await page.locator('.setting-row[data-action="toggle-theme"] .setting-row__text strong').innerText(), '深色模式');
  assert.equal(await page.locator('.setting-row[data-action="toggle-theme"]').getAttribute('aria-checked'), 'true');
  await shot(page, '20-settings-dark');
  await page.locator('#dock [data-view="home"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(750);
  const homeDarkRects = await layoutRects(page, homeAlignmentSelectors);
  assertRectsStable(homeLightRects, homeDarkRects, '书架 浅色 → 深色');
  await shot(page, '21-home-dark');
  await page.locator('#dock [data-view="settings"]').click();
  await page.waitForFunction(() => window.__shilue.getState().view === 'settings');
  await page.waitForTimeout(480);
  await page.locator('.setting-row[data-action="toggle-theme"]').click();
  await page.waitForFunction(() => window.__shilue.getState().theme === 'light');
  await page.waitForTimeout(720);
  const settingsBackLightRects = await layoutRects(page, settingsAlignmentSelectors);
  assertRectsStable(settingsDarkRects, settingsBackLightRects, '设置页 深色 → 浅色');
  assert.equal(await page.locator('.setting-row[data-action="toggle-theme"] .setting-row__text strong').innerText(), '深色模式');
  assert.equal(await page.locator('.setting-row[data-action="toggle-theme"]').getAttribute('aria-checked'), 'false');
  await page.locator('.setting-row[data-action="toggle-reduce"]').click();
  await page.waitForTimeout(220);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('reduce-motion')), true);
  assert.equal((await getState(page)).reduceMotion, true);
  await page.locator('.setting-row[data-action="toggle-reduce"]').click();
  await page.waitForTimeout(220);
  assert.equal((await getState(page)).reduceMotion, false);
  await page.locator('.setting-row[data-action="ask-clear-all"]').click();
  await page.waitForSelector('.modal');
  await page.waitForTimeout(300);
  await shot(page, '22-clear-confirm');
  await page.locator('[data-confirm-action]').click();
  await page.waitForFunction(() => window.__shilue.getState().books.length === 0 && window.__shilue.getState().images.length === 0, null, { timeout: 7000 });
  await page.waitForFunction(() => window.__shilue.getState().view === 'home');
  await page.waitForTimeout(550);
  assert.equal(await page.locator('.empty-home').count(), 1);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shilue && window.__shilue.getState().loaded);
  assert.equal((await getState(page)).books.length, 0);
  pass('主题切换零位移：设置页卡片与全部控件、书架封面/标题/底栏在明暗切换前后坐标完全一致；减少动效、清空数据并刷新保持');

  assert.deepEqual(logs, [], `console/page errors during main flow:\n${logs.join('\n')}`);
  pass('主流程无 console/page error');

  step('08 · 书架与图片页：长按多选 / 全选 / 批量删除与撤销');
  const batch = await makePage(browser, { seeded: true });
  const batchPage = batch.page;
  let batchState = await getState(batchPage);
  assert.equal(batchState.books.length, 3);
  assert.equal(batchState.images.length, 10);
  const firstCardBookId = await batchPage.locator('.book-card').first().getAttribute('data-book-id');

  await longPress(batchPage, '.book-card', 0);
  batchState = await getState(batchPage);
  assert.equal(batchState.view, 'home', '长按攻略册只能进入选择，不能误触打开');
  assert.equal(batchState.batchMode, 'books');
  assert.deepEqual(batchState.batchSelected, [firstCardBookId]);
  assert.equal(await batchPage.locator('.batch-bar').count(), 1);
  assert.equal(await batchPage.locator('#dock').isVisible(), false, '批量选择时隐藏底部主导航，给操作栏让位');
  assert.equal(await batchPage.locator('.book-card.is-selected').count(), 1);
  assert.equal(await batchPage.locator('#batch-count').innerText(), '1');
  await batchPage.locator('.book-card').nth(1).click();
  await batchPage.waitForTimeout(120);
  batchState = await getState(batchPage);
  assert.equal(batchState.view, 'home');
  assert.equal(batchState.batchSelected.length, 2, '选择态点击第二本应勾选而不是打开');
  assert.equal(await batchPage.locator('.book-card.is-selected').count(), 2);
  await batchPage.locator('#batch-select-all').click();
  await batchPage.waitForTimeout(100);
  batchState = await getState(batchPage);
  assert.equal(batchState.batchSelected.length, 3);
  assert.equal(await batchPage.locator('#batch-select-all').innerText(), '取消全选');
  assert.equal(await batchPage.locator('#batch-delete').innerText(), '删除所选（3）');
  await shot(batchPage, '30-books-batch');
  await batchPage.locator('#batch-select-all').click();
  assert.equal((await getState(batchPage)).batchSelected.length, 0);
  assert.equal(await batchPage.locator('#batch-delete').isDisabled(), true);
  await batchPage.locator('.book-card').nth(0).click();
  await batchPage.locator('.book-card').nth(1).click();
  const removedBookIds = (await getState(batchPage)).batchSelected.slice();
  assert.equal(removedBookIds.length, 2);
  await batchPage.locator('#batch-delete').click();
  await batchPage.waitForSelector('.modal');
  await batchPage.waitForTimeout(280);
  assert.equal(await batchPage.locator('.modal h2').innerText(), '删除所选 2 本攻略册？');
  assert.ok((await batchPage.locator('.modal__body').innerText()).includes('无法撤销'));
  await shot(batchPage, '31-books-batch-confirm');
  await batchPage.locator('[data-confirm-action]').click();
  await batchPage.waitForFunction(() => window.__shilue.getState().books.length === 1, null, { timeout: 8000 });
  await batchPage.waitForTimeout(420);
  batchState = await getState(batchPage);
  assert.equal(batchState.batchMode, null);
  assert.equal(batchState.batchSelected.length, 0);
  assert.ok(!removedBookIds.includes(batchState.books[0].id));
  assert.ok(batchState.images.every((image) => !removedBookIds.includes(image.bookId)), '整本批量删除应同时清掉册内攻略图');
  assert.ok(batchState.images.length > 0 && batchState.images.length < 10);
  assert.equal(await batchPage.locator('.batch-bar').count(), 0);
  assert.equal(await batchPage.locator('#dock').isVisible(), true);
  assert.ok((await batchPage.locator('#toast').innerText()).includes('已删除 2 本攻略册'));

  await batchPage.locator('#dock [data-view="images"]').click();
  await batchPage.waitForFunction(() => window.__shilue.getState().view === 'images');
  await batchPage.waitForTimeout(820);
  const imageCountBeforeBatch = (await getState(batchPage)).images.length;
  assert.ok(imageCountBeforeBatch > 2);
  await longPress(batchPage, '#all-grid .shot-card', 0);
  batchState = await getState(batchPage);
  assert.equal(batchState.view, 'images');
  assert.equal(batchState.batchMode, 'images');
  assert.equal(batchState.batchSelected.length, 1);
  assert.equal(await batchPage.locator('dialog[open]').count(), 0, '长按图片只能选择，不能误开全屏看图');
  assert.equal(await batchPage.locator('.screen--images.is-images-selecting').count(), 1);
  assert.equal(await batchPage.locator('.batch-bar').count(), 1);
  await batchPage.locator('#all-grid .shot-card__main').nth(1).click();
  await batchPage.waitForTimeout(120);
  assert.equal((await getState(batchPage)).batchSelected.length, 2, '图片选择态点击卡片应勾选而不是打开');
  await batchPage.locator('#batch-select-all').click();
  await batchPage.waitForTimeout(100);
  batchState = await getState(batchPage);
  assert.equal(batchState.batchSelected.length, imageCountBeforeBatch, '全选应覆盖当前筛选结果中的全部图片');
  assert.equal(await batchPage.locator('#all-grid .shot-card.is-selected').count(), imageCountBeforeBatch);
  assert.equal(await batchPage.locator('#batch-select-all').innerText(), '取消全选');
  await shot(batchPage, '32-images-batch');
  await batchPage.locator('#batch-select-all').click();
  assert.equal((await getState(batchPage)).batchSelected.length, 0);
  await batchPage.locator('#all-grid .shot-card__main').nth(0).click();
  await batchPage.locator('#all-grid .shot-card__main').nth(1).click();
  const beforeImageBatch = await getState(batchPage);
  const removedImageIds = beforeImageBatch.batchSelected.slice();
  const removedAtBatch = beforeImageBatch.images.filter((image) => removedImageIds.includes(image.id));
  assert.equal(removedAtBatch.length, 2);
  await batchPage.locator('#batch-delete').click();
  await batchPage.waitForSelector('.modal');
  await batchPage.waitForTimeout(280);
  assert.equal(await batchPage.locator('.modal h2').innerText(), '删除所选 2 张攻略图？');
  assert.ok((await batchPage.locator('.modal__body').innerText()).includes('6 秒内可撤销'));
  await batchPage.locator('[data-confirm-action]').click();
  await batchPage.waitForFunction((count) => window.__shilue.getState().images.length === count, imageCountBeforeBatch - 2, { timeout: 8000 });
  await batchPage.waitForSelector('[data-toast-action]');
  await batchPage.waitForTimeout(360);
  batchState = await getState(batchPage);
  assert.equal(batchState.batchMode, null);
  assert.equal(batchState.batchSelected.length, 0);
  assert.ok(removedImageIds.every((id) => !batchState.images.some((image) => image.id === id)));
  assert.equal(await batchPage.locator('.batch-bar').count(), 0);
  await shot(batchPage, '33-images-batch-deleted');
  await batchPage.locator('[data-toast-action]').click();
  await batchPage.waitForFunction((count) => window.__shilue.getState().images.length === count, imageCountBeforeBatch, { timeout: 8000 });
  await batchPage.waitForTimeout(520);
  batchState = await getState(batchPage);
  assert.ok(removedImageIds.every((id) => batchState.images.some((image) => image.id === id)), '图片页批量删除的撤销应恢复全部原图记录');
  assert.equal(await batchPage.locator('#all-grid .shot-card').count(), imageCountBeforeBatch);
  assert.equal(await batchPage.locator('.batch-bar').count(), 0);
  assert.equal(batchState.batchMode, null);
  assert.deepEqual(batch.logs, [], `batch flow console/page errors:\n${batch.logs.join('\n')}`);
  await batch.context.close();
  pass('书架长按/点选/全选/取消全选并批量删册（连同图片）；图片页同样支持长按多选、全选、批量删除 6 秒撤销恢复');

  step('09 · 示例攻略册 / 上一版完整页面 / 原生钩子');
  const demo = await makePage(browser, { seeded: true, native: true });
  const demoPage = demo.page;
  let demoState = await getState(demoPage);
  assert.equal(demoState.books.length, 3);
  assert.equal(demoState.images.length, 10);
  assert.equal(await demoPage.locator('.home-intro').count(), 1);
  const fonts = await demoPage.evaluate(async () => {
    await document.fonts.ready;
    const family = selector => getComputedStyle(document.querySelector(selector)).fontFamily;
    return {
      title: family('.home-intro h1'),
      meta: family('.book-card__meta'),
      loaded: [...document.fonts].filter(face => face.status === 'loaded').map(face => face.family),
    };
  });
  assert.match(fonts.title, /^"ZCOOL XiaoWei"/);
  assert.match(fonts.meta, /^"Space Grotesk"/);
  assert.ok(fonts.loaded.includes('ZCOOL XiaoWei') && fonts.loaded.includes('Space Grotesk'), '旧版标题与数字字体均从本地加载');
  assert.equal(await demoPage.locator('.featured__tap').count(), 0);
  assert.equal(await demoPage.locator('.book-card').count(), 3, '所有攻略册都直接出现在目录中');
  assert.equal(await demoPage.locator('.new-book-tile').count(), 0);
  assert.equal(await demoPage.locator('.home-top [data-action="new-book"]').count(), 1);
  assert.ok((await demoPage.evaluate(() => document.documentElement.scrollHeight)) >= 844, '首页保留自然滚动且不被裁切');
  await auditPage(demoPage, 'home-demo');
  await shot(demoPage, '23-home-demo');

  await demoPage.evaluate(() => window.__setNativeInsets({ top: 32, right: 0, bottom: 24, left: 0, imeBottom: 0 }));
  let insetVars = await demoPage.evaluate(() => ({
    top: getComputedStyle(document.documentElement).getPropertyValue('--safe-top').trim(),
    bottom: getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom').trim(),
    keyboard: document.documentElement.classList.contains('keyboard-open'),
  }));
  assert.deepEqual(insetVars, { top: '32px', bottom: '24px', keyboard: false });
  await demoPage.evaluate(() => window.__setNativeInsets({ top: 32, right: 0, bottom: 24, left: 0, imeBottom: 280 }));
  insetVars = await demoPage.evaluate(() => ({
    ime: getComputedStyle(document.documentElement).getPropertyValue('--ime-bottom').trim(),
    keyboard: document.documentElement.classList.contains('keyboard-open'),
  }));
  assert.deepEqual(insetVars, { ime: '280px', keyboard: true });
  await demoPage.evaluate(() => window.__setNativeInsets({ top: 0, right: 0, bottom: 0, left: 0, imeBottom: 0 }));
  assert.equal(await demoPage.evaluate(() => document.documentElement.classList.contains('keyboard-open')), false);
  await demoPage.evaluate(() => window.__setNativeInsets({ top: 32, right: 0, bottom: 24, left: 0, imeBottom: 0 }));
  assert.ok((await demoPage.evaluate(() => window.__nativeCalls)).some((call) => call[0] === 'setTheme' && call[1] === 'light'), '原生壳应收到主题偏好');
  await demoPage.evaluate(() => { window.__nativeCalls.length = 0; });

  const openBookProbe = await demoPage.evaluate(() => {
    const card = document.querySelector('.book-card');
    card.click();
    const leaving = document.querySelector('.screen-leaving');
    const leavingAnimations = leaving ? leaving.getAnimations() : [];
    const slides = document.querySelector('.post-slides');
    const slideAnimations = slides ? slides.getAnimations() : [];
    const chromeAnimations = [...document.querySelectorAll('.post-top, .post-panel')].flatMap((element) => element.getAnimations());
    const animations = [...leavingAnimations, ...slideAnimations, ...chromeAnimations];
    animations.forEach((animation) => { animation.pause(); animation.currentTime = 0; });
    const frames = animations.flatMap((animation) => animation.effect.getKeyframes());
    return {
      leavingExists: Boolean(leaving),
      leavingHasBooks: Boolean(leaving?.querySelector('.book-card')),
      flightLayer: Boolean(document.querySelector('.book-flight')),
      props: [...new Set(frames.flatMap((frame) => Object.keys(frame).filter((key) => !['offset', 'easing', 'composite', 'computedOffset'].includes(key))))],
      leavingDurations: leavingAnimations.map((animation) => animation.effect.getTiming().duration),
      slideDurations: slideAnimations.map((animation) => animation.effect.getTiming().duration),
      chromeDurations: chromeAnimations.map((animation) => animation.effect.getTiming().duration),
      transforms: frames.map((frame) => frame.transform).filter(Boolean),
      slidesOpacity: getComputedStyle(slides).opacity,
      slidesTransform: getComputedStyle(slides).transform,
    };
  });
  assert.equal(openBookProbe.leavingExists, true, '进入攻略册时旧书架保留为退场层');
  assert.equal(openBookProbe.leavingHasBooks, true);
  assert.equal(openBookProbe.flightLayer, false, '不再创建会把不同宽高比图片拉伸变形的飞行层');
  assert.ok(openBookProbe.leavingDurations.includes(240), '旧书架退场 240ms');
  assert.ok(openBookProbe.slideDurations.includes(420), '目标图片以 420ms 均匀缩放淡入');
  assert.ok(openBookProbe.chromeDurations.includes(320) && openBookProbe.chromeDurations.includes(400), '顶栏与说明面板错峰落位');
  assert.deepEqual(openBookProbe.props.sort(), ['opacity', 'transform']);
  assert.ok(openBookProbe.slideDurations.length > 0);
  openBookProbe.transforms.forEach((transform) => {
    assert.ok(!/scale\([^)]*,/.test(transform), `页面进出动画禁止非等比 scale(sx, sy)：${transform}`);
  });
  assert.equal(openBookProbe.slidesOpacity, '0', '目标图片先等待封面展开，再淡入交接');
  await demoPage.evaluate(() => document.querySelectorAll('.screen-leaving, .post-top, .post-panel, .post-slides').forEach((element) => element.getAnimations().forEach((animation) => animation.play())));
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'book');
  await demoPage.waitForTimeout(700);
  assert.equal(await demoPage.locator('.screen-leaving').count(), 0, '入场结束后旧页快照应清理');
  assert.equal(await demoPage.locator('.book-flight').count(), 0);
  const photoPalette = await demoPage.evaluate(() => {
    const css = (sel) => getComputedStyle(document.querySelector(sel));
    const mediaRect = document.querySelector('.post-media').getBoundingClientRect();
    const imageRect = document.querySelector('.post-slide[data-id] img').getBoundingClientRect();
    return {
      screen: css('.post-screen').backgroundColor,
      media: css('.post-media').backgroundColor,
      panel: css('.post-panel').backgroundColor,
      panelRadius: css('.post-panel').borderTopLeftRadius,
      panelShadow: css('.post-panel').boxShadow,
      imageRadius: css('.post-slide > img').borderRadius,
      imageShadow: css('.post-slide > img').boxShadow,
      titleInk: css('.post-title').color,
      titleWeight: css('.post-title').fontWeight,
      topButtonColor: css('.post-top__btn').color,
      primaryButton: css('.post-add').backgroundColor,
      primaryInk: css('.post-add').color,
      bottomClearance: Number((mediaRect.bottom - imageRect.bottom).toFixed(2)),
      slidePaddingBottom: parseFloat(getComputedStyle(document.querySelector('.post-slide')).paddingBottom),
    };
  });
  assert.equal(photoPalette.screen, 'rgb(242, 242, 242)', '图片画布应为浅灰底');
  assert.equal(photoPalette.media, photoPalette.screen);
  assert.equal(photoPalette.panel, 'rgb(255, 255, 255)', '圆角编辑面板应为更亮的白色面板，与圆角外画布拉开明度');
  assert.notEqual(photoPalette.panel, photoPalette.media, '圆角内外不能同色，否则无法凸显圆角形状');
  assert.ok(photoPalette.panelShadow !== 'none', '圆角面板应有轻柔上沿投影与高光');
  assert.ok(photoPalette.slidePaddingBottom >= 36, '图片底部应留足阴影缓冲区，不能把重阴影堆积到面板圆角处');
  assert.ok(photoPalette.bottomClearance >= 34, `图片底边与舞台底边至少留 34px，实际 ${photoPalette.bottomClearance}`);
  assert.equal(photoPalette.panelRadius, '28px');
  assert.equal(photoPalette.imageRadius, '10px', '攻略图圆角应收小到 10px');
  assert.notEqual(photoPalette.imageShadow, 'none', '攻略图片应带阴影');
  assert.equal(photoPalette.titleInk, 'rgb(34, 34, 34)');
  assert.equal(photoPalette.topButtonColor, 'rgb(34, 34, 34)');
  assert.equal(photoPalette.primaryButton, 'rgb(224, 11, 65)');
  assert.equal(photoPalette.primaryInk, 'rgb(255, 255, 255)');
  const bookChrome = await demoPage.evaluate(() => {
    const box = (sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const top = document.querySelector('.post-top');
    const panel = document.querySelector('.post-panel');
    const check = document.querySelector('.post-slide__check');
    return {
      paddingTop: parseFloat(getComputedStyle(top).paddingTop),
      paddingBottom: parseFloat(getComputedStyle(panel).paddingBottom),
      checkTop: parseFloat(getComputedStyle(check).top),
      top: box('.post-top'),
      back: box('.post-top [data-action="back-book"]'),
      title: box('.post-top__title'),
      more: box('.post-top [data-action="open-book-menu"]'),
      add: box('.post-bottom .btn'),
      panel: box('.post-panel'),
      calls: window.__nativeCalls.slice(),
      viewportHeight: innerHeight,
      safeTop: 32,
      safeBottom: 24,
    };
  });
  assert.equal(bookChrome.paddingTop, 42, '攻略册顶栏必须预留 32px 状态栏安全区');
  assert.equal(bookChrome.paddingBottom, 36, '说明区底部必须预留 24px 手势导航安全区');
  assert.ok(bookChrome.back.top >= bookChrome.safeTop && bookChrome.title.top >= bookChrome.safeTop && bookChrome.more.top >= bookChrome.safeTop, '返回、册名、更多按钮都不能进入状态栏');
  assert.ok(bookChrome.title.top >= bookChrome.top.top + 10, '胶囊标题与状态栏区域保持稳定间距');
  assert.ok(bookChrome.add.bottom <= bookChrome.viewportHeight - bookChrome.safeBottom, '底部添加按钮不能被手势导航栏遮挡');
  assert.ok(bookChrome.checkTop >= 100, '选择态勾选圆点同样避开状态栏');
  const bookBarCall = bookChrome.calls.filter((call) => call[0] === 'setOverlayBars').at(-1);
  assert.deepEqual(bookBarCall, ['setOverlayBars', 'paper'], '浅色攻略册必须让状态栏与导航栏都使用深色图标');
  await assertPostSplit(demoPage, 'demo-post');
  await auditPage(demoPage, 'demo-post', { fixed: true });
  await shot(demoPage, '24-post-demo');
  await demoPage.locator('[data-action="post-next"]').click();
  await demoPage.waitForTimeout(650);
  await shot(demoPage, '25-post-demo-next');
  await demoPage.evaluate(() => { window.__nativeCalls.length = 0; });
  await demoPage.locator('.post-slide[data-id]').nth(1).click();
  await demoPage.waitForSelector('dialog[data-layer-kind="viewer"][open]');
  await waitImageReady(demoPage);
  await demoPage.waitForTimeout(680);
  assert.deepEqual((await demoPage.evaluate(() => window.__nativeCalls)).filter((call) => call[0] === 'setOverlayBars').at(-1), ['setOverlayBars', 'paper'], '浅暖纸底看图器同样强制深色系统栏图标');
  const viewerPalette = await demoPage.evaluate(() => {
    const css = (sel) => getComputedStyle(document.querySelector(sel));
    return {
      surface: css('.viewer-surface').backgroundColor,
      stage: css('.viewer__stage').backgroundColor,
      radius: css('#viewer-img').borderRadius,
      shadow: css('#viewer-img').boxShadow,
      titleColor: css('.viewer__title').color,
      editBackground: css('.viewer-edit-pill').backgroundColor,
      flightLayer: Boolean(document.querySelector('dialog .viewer-flight')),
    };
  });
  assert.equal(viewerPalette.surface, 'rgb(242, 242, 242)', '看图器与攻略册图片画布共享同一浅灰底');
  assert.equal(viewerPalette.stage, viewerPalette.surface);
  assert.equal(viewerPalette.radius, '10px', '全屏图片圆角同步收小到 10px');
  assert.notEqual(viewerPalette.shadow, 'none', '全屏图片放大后仍保留阴影层次');
  assert.equal(viewerPalette.titleColor, 'rgb(34, 34, 34)', '浅底上标题改用深墨色');
  assert.equal(viewerPalette.editBackground, 'rgb(224, 11, 65)');
  assert.equal(viewerPalette.flightLayer, false, '看图打开过程不存在拉伸图片的飞行 img');
  await auditPage(demoPage, 'viewer-demo');
  await shot(demoPage, '26-viewer-demo');
  await demoPage.locator('.viewer__top [data-viewer="close"]').click();
  await demoPage.waitForFunction(() => !document.querySelector('dialog[open]'));
  await demoPage.waitForTimeout(430);
  assert.deepEqual((await demoPage.evaluate(() => window.__nativeCalls)).filter((call) => call[0] === 'setOverlayBars').at(-1), ['setOverlayBars', 'paper'], '关闭看图回到攻略册继续保持浅底深色系统栏图标');
  const closeBookProbe = await demoPage.evaluate(() => {
    const state = window.__shilue.getState();
    const slide = document.querySelectorAll('.post-slides > .post-slide')[state.postIndex];
    const img = slide.querySelector('img');
    const source = img.getBoundingClientRect();
    document.querySelector('.post-top [data-action="back-book"]').click();
    const leaving = document.querySelector('.screen-leaving');
    const animations = leaving ? leaving.getAnimations() : [];
    animations.forEach((animation) => { animation.pause(); animation.currentTime = 0; });
    const cloneImg = leaving ? leaving.querySelector('.post-slide img') : null;
    const cloneRect = cloneImg ? cloneImg.getBoundingClientRect() : null;
    const frames = animations.flatMap((animation) => animation.effect.getKeyframes());
    return {
      source: [source.left, source.top, source.width, source.height],
      cloneRect: cloneRect ? [cloneRect.left, cloneRect.top, cloneRect.width, cloneRect.height] : null,
      leavingExists: Boolean(leaving),
      postClone: Boolean(leaving?.querySelector('.screen--book .post-slide img')),
      flightLayer: Boolean(document.querySelector('.book-flight')),
      props: [...new Set(frames.flatMap((frame) => Object.keys(frame).filter((key) => !['offset', 'easing', 'composite', 'computedOffset'].includes(key))))],
      durations: animations.map((animation) => animation.effect.getTiming().duration),
      transforms: frames.map((frame) => frame.transform).filter(Boolean),
      homeEntering: document.querySelector('#screen').classList.contains('is-entering'),
      homeCards: document.querySelectorAll('#screen .book-card').length,
    };
  });
  assert.equal(closeBookProbe.leavingExists, true, '退出攻略册时保留正在查看的页面作为退场层');
  assert.equal(closeBookProbe.postClone, true);
  assert.equal(closeBookProbe.flightLayer, false, '退出不再创建共享图片飞行层');
  assert.ok(closeBookProbe.durations.includes(240), '退出旧页 240ms 整体均匀缩放淡出');
  assert.deepEqual(closeBookProbe.props.sort(), ['opacity', 'transform']);
  assert.equal(closeBookProbe.homeEntering, true, '新书架同时以原生入场动画接管');
  assert.equal(closeBookProbe.homeCards, 3);
  closeBookProbe.transforms.forEach((transform) => {
    assert.ok(!/scale\([^)]*,/.test(transform), `退场只允许整体等比缩放：${transform}`);
  });
  assert.ok(closeBookProbe.cloneRect);
  closeBookProbe.source.forEach((value, axis) => {
    assert.ok(Math.abs(closeBookProbe.cloneRect[axis] - value) <= 0.6, `退场层首帧必须与当前屏幕同位置同尺寸，不得拉伸（axis ${axis}）`);
  });
  await demoPage.evaluate(() => document.querySelector('.screen-leaving')?.getAnimations().forEach((animation) => animation.play()));
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'home');
  await demoPage.waitForTimeout(620);
  assert.equal(await demoPage.locator('.screen-leaving').count(), 0, '退出结束后旧页快照应清理');
  assert.deepEqual((await demoPage.evaluate(() => window.__nativeCalls)).filter((call) => call[0] === 'setOverlayBars').at(-1), ['setOverlayBars', 'theme'], '回到书架后系统栏图标恢复跟随主题');
  await demoPage.locator('.home-top [data-action="open-search"]').click();
  await demoPage.waitForSelector('.search-surface');
  await demoPage.waitForTimeout(420);
  await demoPage.locator('#search-input').fill('配装');
  await demoPage.waitForTimeout(360);
  assert.equal(await demoPage.locator('#search-image-grid .shot-card').count(), 1);
  await shot(demoPage, '27-search-demo');
  await demoPage.locator('.search-top [data-layer-close]').click();
  await demoPage.waitForFunction(() => !document.querySelector('dialog[open]'));
  await demoPage.waitForTimeout(360);
  await demoPage.locator('#dock [data-view="images"]').click();
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'images');
  await demoPage.waitForTimeout(900);
  assert.equal(await demoPage.locator('#all-grid .shot-card').count(), 10);
  assert.equal(await demoPage.locator('.filter-chip').count(), 4);
  await auditPage(demoPage, 'all-images-demo');
  await shot(demoPage, '28-images-demo');
  await demoPage.locator('#dock [data-view="settings"]').click();
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'settings');
  await demoPage.waitForTimeout(700);
  await auditPage(demoPage, 'settings-demo');
  await shot(demoPage, '29-settings-demo');
  pass('示例：3 本 10 图、首页/所有图片/设置、2:1 帖子、看图与搜索正常；32px/24px 原生安全区真正落到顶栏、勾选与底部按钮；状态栏/导航栏模式随攻略册、看图器与书架正确切换');

  await demoPage.locator('.setting-row[data-action="remove-demo"]').click();
  await demoPage.waitForSelector('.modal');
  await demoPage.waitForTimeout(280);
  await demoPage.locator('[data-confirm-action]').click();
  await demoPage.waitForFunction(() => window.__shilue.getState().books.length === 0);
  await demoPage.waitForTimeout(480);
  assert.equal(await demoPage.locator('.setting-row[data-action="seed-demo"]').count(), 1);
  await demoPage.evaluate(() => Promise.all([window.__shilue.seedDemo(), window.__shilue.seedDemo()]));
  await demoPage.waitForFunction(() => window.__shilue.getState().images.length === 10);
  await demoPage.waitForTimeout(500);
  demoState = await getState(demoPage);
  assert.equal(demoState.books.length, 3);
  assert.equal(demoState.images.length, 10);
  await demoPage.locator('#dock [data-view="home"]').click();
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'home');
  await demoPage.waitForTimeout(520);
  await demoPage.locator('.book-card').first().click();
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'book');
  await demoPage.waitForTimeout(480);
  const editedBookId = (await getState(demoPage)).bookId;
  await demoPage.locator('.post-top [data-action="open-book-menu"]').click();
  await demoPage.waitForSelector('[data-menu-action="edit"]');
  await demoPage.waitForTimeout(340);
  await demoPage.locator('[data-menu-action="edit"]').click();
  await demoPage.waitForSelector('#book-form');
  await demoPage.waitForTimeout(340);
  await demoPage.locator('#book-title-input').fill('苔原信号 · 二周目');
  await demoPage.locator('.swatch').nth(3).click();
  await demoPage.locator('#book-submit').click();
  await waitNoOpenDialog(demoPage);
  await demoPage.waitForTimeout(500);
  demoState = await getState(demoPage);
  const editedBook = demoState.books.find((book) => book.id === editedBookId);
  assert.equal(editedBook.title, '苔原信号 · 二周目');
  assert.equal(editedBook.color, '#9EC5FF');
  await demoPage.locator('.post-top [data-action="open-book-menu"]').click();
  await demoPage.waitForSelector('[data-menu-action="delete"]');
  await demoPage.waitForTimeout(340);
  await demoPage.locator('[data-menu-action="delete"]').click();
  await demoPage.waitForSelector('.modal');
  await demoPage.waitForTimeout(280);
  await demoPage.locator('[data-confirm-action]').click();
  await demoPage.waitForFunction(() => window.__shilue.getState().books.length === 2, null, { timeout: 8000 });
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'home');
  await demoPage.waitForTimeout(460);
  demoState = await getState(demoPage);
  assert.equal(demoState.images.length, 7);
  assert.ok(!demoState.images.some((image) => image.bookId === editedBookId));
  await demoPage.locator('#dock [data-view="settings"]').click();
  await demoPage.waitForFunction(() => window.__shilue.getState().view === 'settings');
  await demoPage.waitForTimeout(400);
  await demoPage.locator('.setting-row[data-action="remove-demo"]').click();
  await demoPage.waitForSelector('.modal');
  await demoPage.waitForTimeout(260);
  await demoPage.locator('[data-confirm-action]').click();
  await demoPage.waitForFunction(() => window.__shilue.getState().books.length === 0);
  assert.deepEqual(demo.logs, [], `demo flow console errors:\n${demo.logs.join('\n')}`);
  pass('示例可单独移除；并发载入不重复；攻略册改名换色、整本删除与清理均正常');

  console.log(`\nALL ${results.length} CHECKS PASSED`);
} catch (error) {
  exitCode = 1;
  console.error('\nTEST FAILURE:', error && error.stack ? error.stack : error);
  if (mainContext && mainContext.pages().length) {
    try {
      const page = mainContext.pages().at(-1);
      await page.screenshot({ path: path.join(screenshotDir, 'failure.png'), fullPage: false });
      console.log('FAILURE STATE', JSON.stringify(await getState(page)).slice(0, 2600));
    } catch (failureError) {
      console.error('could not capture failure state', failureError);
    }
  }
} finally {
  await browser.close().catch(() => {});
}
process.exit(exitCode);
