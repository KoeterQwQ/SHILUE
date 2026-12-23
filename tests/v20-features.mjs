import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(process.env.TEST_OUTPUT || path.join(root, 'preview'), 'screenshots');
const api = 'https://api.github.com/repos/KoeterQwQ/SHILUE/releases/latest';
const project = 'https://github.com/KoeterQwQ/SHILUE';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
});
let code = 0;
try {
  await fs.mkdir(output, { recursive: true });
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN',
  });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  let release = 'v2.0.2';
  const checks = [];
  await p.route(api, route => {
    checks.push(route.request().method());
    return route.fulfill({ status: release ? 200 : 503, headers: { 'Access-Control-Allow-Origin': '*' },
      json: { tag_name: release, html_url: 'https://example.invalid/untrusted' } });
  });
  // Simulate picker grants and the Android confirmation result. No real photos are deleted.
  await p.addInitScript(() => {
    window.requests = [];
    window.links = [];
    window.batch = '7';
    window.deleted = -1;
    window.ShilueNative = {
      importBatch: () => window.batch,
      finishImport: (id, data) => {
        if (!data) return;
        window.requests.push([id, JSON.parse(data)]);
        setTimeout(() => window.__importResult(Number(id), window.deleted), 30);
      },
      openExternal: url => window.links.push(url),
    };
  });
  const ready = () => p.waitForFunction(() => window.__shilue?.getState().loaded);
  const click = selector => p.locator(selector).first().click();
  const shot = async name => {
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(output, name + '.png') });
  };
  const form = p.locator('#import-names-form');
  const check = p.locator('#delete-sources');
  const files = await Promise.all(['route', 'boss', 'build'].map(async name => ({
    name: name + '.jpg', mimeType: 'image/jpeg',
    buffer: await fs.readFile(path.join(root, 'tests', 'fixtures', name + '.jpg')),
  })));
  const pick = async items => {
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), click('#screen .post-add')]);
    await chooser.setFiles(items);
    await form.waitFor();
  };
  const finish = async (skip = false) => {
    await click(skip ? '#import-names-form [data-layer-close]' : '#import-save-names');
    await form.waitFor({ state: 'detached' });
  };
  await p.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4173/');
  await ready();
  await p.evaluate(() => window.__shilue.seedDemo());
  await click('#screen .book-card');
  await pick(files);
  assert.equal(await check.isEnabled(), true);
  assert.equal(await check.isChecked(), false);
  // Touch the actual box, text and outer padding. One tap must flip exactly once,
  // including while renaming a photo with a short keyboard-sized viewport.
  const tapRegion = async (selector, expected, edge = false) => {
    const bounds = await p.locator(selector).boundingBox();
    await p.touchscreen.tap(bounds.x + (edge ? bounds.width - 8 : bounds.width / 2), bounds.y + bounds.height / 2);
    assert.equal(await check.isChecked(), expected);
    assert.equal(await check.locator('.icon').isVisible(), expected);
    assert.ok(await form.isVisible());
  };
  await p.waitForTimeout(450);
  await tapRegion('.import-cleanup__box', true);
  await tapRegion('#cleanup-title', false);
  await tapRegion('#delete-sources', true, true);
  await tapRegion('#cleanup-note', false);
  await p.locator('[data-import-name]').first().focus();
  await p.setViewportSize({ width: 360, height: 460 });
  await tapRegion('#cleanup-title', true);
  await tapRegion('.import-cleanup__box', false);
  await p.setViewportSize({ width: 390, height: 844 });
  await check.press('Space');
  assert.ok(await check.isChecked());
  await check.press('Space');
  assert.equal(await check.isChecked(), false);
  console.log('PASS 方框、标题、说明、行尾、编辑名称时触屏点选与键盘切换');
  await finish();
  assert.deepEqual(await p.evaluate(() => window.requests), []);
  await pick([{ ...files[0], buffer: Buffer.from('invalid') }, files[1], { ...files[2], name: files[1].name }]);
  assert.equal(await p.locator('[data-import-name]').count(), 2);
  await check.check();
  await finish();
  const sha = file => createHash('sha256').update(file.buffer).digest('hex');
  assert.deepEqual(await p.evaluate(() => window.requests), [['7', [[1, sha(files[1])], [2, sha(files[2])]]]]);
  assert.match(await p.locator('.toast__text').innerText(), /原图已保留/);
  console.log('PASS 默认保留、跳过损坏文件、同名原图的序号与摘要、取消删除');

  await click('#screen [data-action="back-book"]');
  await click('#dock [data-view="settings"]');
  const toggle = p.locator('#screen [data-action="toggle-delete-sources"]');
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await toggle.click();
  await p.reload();
  await ready();
  assert.equal(await toggle.getAttribute('aria-checked'), 'true');
  await shot('v20-settings');
  assert.deepEqual(checks, []);
  await click('#screen [data-action="project-link"]');
  const update = '#screen [data-action="check-updates"]';
  await click(update);
  await p.getByText(/已是最新版本/).waitFor();
  release = 'v2.10.1';
  await click(update);
  await p.getByText('发现新版本 v2.10.1').waitFor();
  await click('[data-confirm-action]');
  await p.waitForFunction(() => window.links.length === 2);
  release = '';
  await click(update);
  await p.getByText('暂时无法检查更新').waitFor();
  await click('[data-confirm-action]');
  await p.waitForFunction(() => window.links.length === 3);
  assert.deepEqual(checks, ['GET', 'GET', 'GET']);
  assert.deepEqual(await p.evaluate(() => window.links),
    [project, project + '/releases/tag/v2.10.1', project + '/releases/latest']);
  console.log('PASS 仅手动查询版本，当前版、新版本和连接失败，固定项目与发布链接');

  await click('#dock [data-view="home"]');
  await click('#screen .book-card');
  await pick(files);
  assert.equal(await check.isChecked(), true);
  await shot('v20-import');
  await check.uncheck();
  await finish();
  await pick([files[0]]);
  assert.equal(await check.isChecked(), true);
  await finish(true);
  await pick([files[0]]);
  await p.evaluate(() => window.__handleBack());
  await form.waitFor({ state: 'detached' });
  assert.deepEqual(await p.evaluate(() => window.requests), []);
  await p.evaluate(() => { window.batch = ''; });
  await pick([files[1]]);
  assert.ok(await check.isDisabled() && !await check.isChecked());
  await finish();
  assert.deepEqual(await p.evaluate(() => window.requests), []);
  console.log('PASS 默认设置跨重启保留，单次取消不改变偏好，跳过、返回和只读来源不请求删除');

  await p.evaluate(() => { window.batch = '9'; window.deleted = 1; });
  await pick([files[0], files[2]]);
  await finish();
  assert.match(await p.locator('.toast__text').innerText(), /删除了 1 张原图，其余 1 张已保留/);
  assert.equal(await p.evaluate(() => window.requests.length), 1);
  await p.evaluate(() => { window.batch = '10'; window.deleted = 0; });
  await pick([files[0]]);
  await finish();
  assert.match(await p.locator('.toast__text').innerText(), /已保留原图/);
  assert.equal(await p.evaluate(() => window.requests.length), 2);
  await p.evaluate(() => { window.batch = '11'; });
  await pick([files[0]]);
  await p.evaluate(async () => {
    const db = await import('./js/db.js');
    await db.removeImages([document.querySelector('[data-import-name]').dataset.importName]);
  });
  await finish();
  assert.match(await p.locator('.toast__text').innerText(), /无法核对/);
  assert.equal(await p.evaluate(() => window.requests.length), 2);
  assert.deepEqual(errors, []);
  console.log('PASS 部分删除反馈，副本缺失时不发出删除请求');
} catch (error) {
  console.error(error);
  code = 1;
} finally {
  await browser.close();
}
process.exit(code);
