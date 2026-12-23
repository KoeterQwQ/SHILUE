import * as db from './db.js';
import { icon } from './icons.js';
import {
  escapeHTML as esc,
  uid,
  clamp,
  normalizeText,
  formatBytes,
  relativeTime,
  formatDateTime,
  defaultImageName,
  extractHttpUrl,
  isProbablyImage,
  nextFrame,
  prefersReducedMotion,
} from './util.js';

const APP_VERSION = '2.0.2';
const PROJECT_URL = 'https://github.com/KoeterQwQ/SHILUE';
const RELEASE_API = 'https://api.github.com/repos/KoeterQwQ/SHILUE/releases/latest';
const MAX_IMPORT_BYTES = 40 * 1024 * 1024;
const BOOK_COLORS = [
  { hex: '#D2F26B', name: '青柠' },
  { hex: '#FF9A7C', name: '珊瑚' },
  { hex: '#F4D06F', name: '日光' },
  { hex: '#9EC5FF', name: '雾蓝' },
  { hex: '#D7B5FF', name: '紫藤' },
  { hex: '#FFB6C8', name: '樱花' },
];
const DOCK_ITEMS = [
  { view: 'home', label: '书架', icon: 'book' },
  { view: 'images', label: '图片', icon: 'images' },
  { view: 'settings', label: '我的', icon: 'person' },
];

const root = document.documentElement;
const pager = document.getElementById('pager');
let screen = document.getElementById('screen');
const dock = document.getElementById('dock');
const batchRoot = document.getElementById('batch-bar-root');
const dialogRoot = document.getElementById('dialog-root');
const toastEl = document.getElementById('toast');
const filePicker = document.getElementById('file-picker');
const themeMeta = document.getElementById('theme-color-meta');
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

const state = {
  loaded: false,
  listShelf: readBoolean('shilue:listShelf'),
  compactPhotos: readBoolean('shilue:compactPhotos'),
  books: [],
  images: [],
  view: 'home',
  bookId: null,
  postIndex: 0,
  selectMode: false,
  selected: new Set(),
  batchMode: null,
  batchSelected: new Set(),
  allFilter: 'all',
  allQuery: '',
  galleryPage: 0,
  searchQuery: '',
  theme: root.dataset.theme === 'dark' ? 'dark' : 'light',
  osReduce: reducedMotionQuery.matches,
  reducePref: readBoolean('shilue:reduce'),
  deleteSources: readBoolean('shilue:deleteSources'),
  pendingBookId: null,
  importing: false,
  seedingDemo: false,
  justAdded: new Set(),
  imeOpen: false,
  viewer: null,
  viewerDirty: false,
  lastFocusBeforeDialog: null,
};

const thumbUrls = new Map();
const GALLERY_PAGE_SIZE = 24;
const galleryUrls = new Map();
const galleryPreloads = new Map();
let galleryWindow = null;
const postUrls = new Map();
const layers = [];
let cardPress = null;
let suppressCardClickUntil = 0;
let suppressCardClickTarget = null;

function readBoolean(key) {
  try {
    return localStorage.getItem(key) === 'true';
  } catch (error) {
    return false;
  }
}

function writePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    // Private-mode or quota quirks should not break the library.
  }
}

function safeColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : BOOK_COLORS[0].hex;
}

function effectiveReduceMotion() {
  return state.osReduce || state.reducePref;
}

function haptic() {
  try {
    if (window.ShilueNative && typeof window.ShilueNative.haptic === 'function') {
      window.ShilueNative.haptic();
    }
  } catch (error) {
    // Haptics are optional and never required for an action to succeed.
  }
}

function syncNativeChrome() {
  try {
    if (window.ShilueNative && typeof window.ShilueNative.setTheme === 'function') {
      window.ShilueNative.setTheme(state.theme);
    }
  } catch (error) {
    // Running in a regular browser or an older shell is fine.
  }
}

/**
 * Android 10+ draws edge-to-edge. Picking the right system-bar icon contrast per
 * layer matters: sheets cover the top with a dark scrim but the bottom with light
 * paper; confirm/viewer layers are dark behind both bars; search is a paper panel.
 */
function syncNativeOverlayBars() {
  const top = layerTop();
  let mode = 'theme';
  if (top) {
    if (top.kind === 'search') mode = 'theme';
    else if (top.kind === 'sheet') mode = state.imeOpen ? 'dim' : 'sheet';
    else if (top.kind === 'viewer') mode = 'paper';
    else mode = 'dim';
  } else if (state.view === 'book') {
    // 攻略册与看图器使用固定的浅灰画布（深色模式下也不变），
    // 所以两条系统栏都强制使用深色图标。
    mode = 'paper';
  }
  try {
    if (window.ShilueNative && typeof window.ShilueNative.setOverlayBars === 'function') {
      window.ShilueNative.setOverlayBars(mode);
    } else if (window.ShilueNative && typeof window.ShilueNative.setViewerMode === 'function') {
      window.ShilueNative.setViewerMode(mode !== 'theme');
    }
  } catch (error) {
    // Older shells simply keep their previous system-bar style.
  }
}

/**
 * Called by the Android shell on API 30+ with the live system-bar / cutout / IME
 * insets (CSS pixels). In a normal browser the CSS-safe env() fallbacks remain in use.
 */
window.__setNativeInsets = function setNativeInsets(insets) {
  if (!insets || typeof insets !== 'object') return;
  const style = document.documentElement.style;
  const safe = {};
  for (const side of ['top', 'right', 'bottom', 'left']) {
    const value = Math.max(0, Number(insets[side]) || 0);
    safe[side] = value;
    style.setProperty(`--safe-${side}`, `${value}px`);
  }
  const imeBottom = Math.max(0, Number(insets.imeBottom) || 0);
  style.setProperty('--ime-bottom', `${imeBottom}px`);
  state.imeOpen = imeBottom > 0.5;
  document.documentElement.classList.toggle('keyboard-open', state.imeOpen);
  syncNativeOverlayBars();
  if (state.viewer && !state.viewer.closing) {
    // The viewport or keyboard safe area changed; keep pan bounds truthful.
    recalcViewerBase(state.viewer);
    const bounded = clampViewerPan(state.viewer, state.viewer.scale, state.viewer.tx, state.viewer.ty);
    state.viewer.tx = bounded.tx;
    state.viewer.ty = bounded.ty;
    applyViewerTransform(state.viewer, false);
  }
};

function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  state.theme = next;
  root.dataset.theme = next;
  themeMeta.setAttribute('content', next === 'dark' ? '#161616' : '#FFFFFF');
  writePreference('shilue:theme', next);
  syncNativeChrome();
  syncNativeOverlayBars();
  syncThemeControls();
}

function syncThemeControls() {
  const dark = state.theme === 'dark';
  document.querySelectorAll('[data-action="toggle-theme"]').forEach((control) => {
    if (control.classList.contains('setting-row')) {
      const iconBox = control.querySelector('.setting-row__icon');
      const toggle = control.querySelector('.switch');
      if (iconBox) iconBox.innerHTML = icon(dark ? 'moon' : 'sun');
      if (toggle) toggle.classList.toggle('is-on', dark);
      control.setAttribute('aria-checked', String(dark));
    } else {
      control.innerHTML = icon(dark ? 'sun' : 'moon');
      control.setAttribute('aria-label', dark ? '切换到浅色模式' : '切换到深色模式');
    }
  });
}

async function toggleTheme(originEl) {
  const next = state.theme === 'dark' ? 'light' : 'dark';
  const refresh = () => {
    applyTheme(next);
  };
  haptic();
  if (typeof document.startViewTransition !== 'function' || effectiveReduceMotion()) {
    refresh();
    return;
  }
  let x = window.innerWidth / 2;
  let y = 40;
  if (originEl && typeof originEl.getBoundingClientRect === 'function') {
    const rect = originEl.getBoundingClientRect();
    x = rect.left + rect.width / 2;
    y = rect.top + rect.height / 2;
  }
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  try {
    const transition = document.startViewTransition(refresh);
    await transition.ready;
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 430, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' },
    );
  } catch (error) {
    refresh();
  }
}

function syncReduceMotion() {
  root.classList.toggle('reduce-motion', effectiveReduceMotion());
}

function toggleReducePreference() {
  if (state.osReduce) return;
  state.reducePref = !state.reducePref;
  writePreference('shilue:reduce', String(state.reducePref));
  syncReduceMotion();
  haptic();
  if (state.view === 'settings' && !layers.length) render({ animate: false });
}

function safeColorStyle(color) {
  return `style="--accent:${safeColor(color)}"`;
}

function bookById(id) {
  return state.books.find((book) => book.id === id) || null;
}

function imageById(id) {
  return state.images.find((image) => image.id === id) || null;
}

function bookImages(bookId) {
  return state.images
    .filter((image) => image.bookId === bookId)
    .sort((a, b) => (a.order - b.order) || (a.createdAt - b.createdAt));
}

function sortedBooks() {
  // Older records have no pinnedAt. Pinning never changes the content timestamp.
  return [...state.books].sort((a, b) =>
    (b.pinnedAt || 0) - (a.pinnedAt || 0) || b.updatedAt - a.updatedAt);
}

function resolveCover(book) {
  if (!book) return null;
  const images = bookImages(book.id);
  const explicit = images.find((image) => image.id === book.coverId);
  return explicit || images[0] || null;
}

function thumbUrl(image) {
  if (!image || !image.thumb) return '';
  if (!thumbUrls.has(image.id)) {
    thumbUrls.set(image.id, URL.createObjectURL(image.thumb));
  }
  return thumbUrls.get(image.id);
}

function revokeThumb(id, delay = 1400) {
  const url = thumbUrls.get(id);
  thumbUrls.delete(id);
  // A card or a closing viewer can still be painting this thumbnail for a few frames.
  // Retire the blob URL after those elements have been replaced/re-rendered.
  if (url) window.setTimeout(() => URL.revokeObjectURL(url), delay);
}

/* Bounded image windows. Only the visible page and its immediate neighbours keep
   decoded thumbnails; far pages release both DOM <img> references and blob URLs. */

function galleryPageInfo(results = filteredAllImages()) {
  const total = results.length;
  const pageSize = GALLERY_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  state.galleryPage = clamp(Number(state.galleryPage) || 0, 0, pageCount - 1);
  const page = state.galleryPage;
  const start = page * pageSize;
  return {
    results,
    total,
    pageSize,
    pageCount,
    page,
    start,
    items: results.slice(start, start + pageSize),
    activePages: [page - 1, page, page + 1].filter((value) => value >= 0 && value < pageCount),
  };
}

function galleryUrlFor(image) {
  if (!image || !image.thumb) return '';
  if (!galleryUrls.has(image.id)) galleryUrls.set(image.id, URL.createObjectURL(image.thumb));
  return galleryUrls.get(image.id);
}

function releaseGalleryImage(id) {
  const holder = galleryPreloads.get(id);
  if (holder) {
    holder.onload = null;
    holder.onerror = null;
    holder.removeAttribute('src');
    galleryPreloads.delete(id);
  }
  const url = galleryUrls.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    galleryUrls.delete(id);
  }
}

function releaseGalleryWindow() {
  galleryWindow = null;
  [...new Set([...galleryUrls.keys(), ...galleryPreloads.keys()])].forEach(releaseGalleryImage);
}

function prepareGalleryWindow(info) {
  galleryWindow = info;
  const pages = state.view === 'images' ? info.activePages : [info.page];
  const keepIds = new Set();
  pages.forEach((page) => {
    const start = page * info.pageSize;
    info.results.slice(start, start + info.pageSize).forEach((image) => keepIds.add(image.id));
  });
  [...new Set([...galleryUrls.keys(), ...galleryPreloads.keys()])].forEach((id) => {
    if (!keepIds.has(id)) releaseGalleryImage(id);
  });
  const currentIds = new Set(info.items.map((image) => image.id));
  pages.forEach((page) => {
    const start = page * info.pageSize;
    info.results.slice(start, start + info.pageSize).forEach((image) => {
      const url = galleryUrlFor(image);
      if (currentIds.has(image.id)) {
        const staleHolder = galleryPreloads.get(image.id);
        if (staleHolder) {
          staleHolder.removeAttribute('src');
          galleryPreloads.delete(image.id);
        }
        return;
      }
      if (!galleryPreloads.has(image.id)) {
        const holder = new Image();
        holder.decoding = 'async';
        holder.src = url;
        galleryPreloads.set(image.id, holder);
      }
    });
  });
}

function postImageUrl(image) {
  if (!image || !image.thumb) return '';
  if (!postUrls.has(image.id)) postUrls.set(image.id, URL.createObjectURL(image.thumb));
  return postUrls.get(image.id);
}

function releasePostWindow() {
  postUrls.forEach((url) => URL.revokeObjectURL(url));
  postUrls.clear();
}

function syncPostSlideWindow() {
  if (state.view !== 'book') return;
  const ctx = getPostState();
  if (!ctx) return;
  const keep = new Set();
  for (let index = Math.max(0, ctx.index - 1); index <= Math.min(ctx.images.length - 1, ctx.index + 1); index += 1) {
    keep.add(ctx.images[index].id);
  }
  document.querySelectorAll('.post-slide[data-id]').forEach((slide) => {
    const id = slide.dataset.id;
    const img = slide.querySelector('img');
    if (!img) return;
    if (keep.has(id)) {
      const image = imageById(id);
      const wanted = postImageUrl(image);
      if (img.getAttribute('src') !== wanted) img.src = wanted;
      img.setAttribute('loading', 'eager');
      slide.removeAttribute('aria-hidden');
    } else {
      if (img.hasAttribute('src')) img.removeAttribute('src');
      img.setAttribute('loading', 'lazy');
      slide.setAttribute('aria-hidden', 'true');
    }
  });
  [...postUrls.keys()].forEach((id) => {
    if (keep.has(id)) return;
    URL.revokeObjectURL(postUrls.get(id));
    postUrls.delete(id);
  });
}

function totalOriginalBytes() {
  return state.images.reduce((total, image) => total + (Number(image.size) || 0), 0);
}

function hasDemoBooks() {
  return state.books.some((book) => book.isDemo);
}

function brandMark(extraClass = '') {
  return `<img class="brand-mark ${extraClass}" src="./assets/icons/icon-192.png" width="48" height="48" alt="">`;
}

function brandHTML() {
  return `<button type="button" class="brand" data-action="go-home" aria-label="拾略 · 返回书架">
    ${brandMark()}<span class="brand__name">拾略</span>
  </button>`;
}

function themeIconButton() {
  const dark = state.theme === 'dark';
  return `<button type="button" class="icon-btn" data-action="toggle-theme" aria-label="${dark ? '切换到浅色模式' : '切换到深色模式'}">${icon(dark ? 'sun' : 'moon')}</button>`;
}

function addBookButton() {
  return `<button type="button" class="icon-btn icon-btn--add" data-action="new-book" aria-label="新建攻略册">${icon('plus')}</button>`;
}

function layoutButton(shelf) {
  const alternate = shelf ? state.listShelf : state.compactPhotos;
  const choices = shelf ? [['grid', '网格'], ['list', '列表']] : [['grid', '标准'], ['dense', '紧凑']];
  return `<div class="layout-group" role="group" aria-label="${shelf ? '书架' : '图片'}布局">
    ${choices.map(([name, label], index) =>
      `<button type="button" class="layout-button" data-action="toggle-layout" data-alternate="${Boolean(index)}"
        aria-label="${label}视图" aria-pressed="${alternate === Boolean(index)}">${icon(name)}</button>`
    ).join('')}
  </div>`;
}

function toggleLayout(button) {
  const shelf = state.view === 'home';
  const key = shelf ? 'listShelf' : 'compactPhotos';
  const alternate = button.dataset.alternate === 'true';
  if (state[key] === alternate) return;
  state[key] = alternate;
  writePreference('shilue:' + key, String(alternate));
  screen.querySelector(shelf ? '.book-grid' : '#all-grid')
    .classList.toggle(shelf ? 'is-list' : 'is-compact', alternate);
  for (const choice of button.parentElement.children) {
    choice.setAttribute('aria-pressed', String(choice === button));
  }
  haptic();
}

function generatedCoverHTML(book, number) {
  const [initial = '拾'] = String(book.title || '').trim();
  return `<span class="gencover" ${safeColorStyle(book.color)} aria-hidden="true">
    <svg class="gencover__art" viewBox="0 0 240 240" focusable="false">
      <use href="#cover-orbit"></use>
      <text class="gencover__initial" x="152" y="153" text-anchor="middle" dominant-baseline="central">${esc(initial)}</text>
    </svg>
    ${number ? `<span class="gencover__number">No. ${postNumber(number)}</span>` : ''}
    <span class="gencover__ribbon"></span>
  </span>`;
}

function emptyHomeHTML() {
  return `<header class="topbar home-top">${brandHTML()}${themeIconButton()}</header>
    <main class="empty-home">
      <div class="hero-art" aria-hidden="true"><img src="./assets/icons/empty-shelf.svg" alt=""></div>
      <h1 class="empty-title">好攻略，<br><span>不再走散。</span></h1>
      <p class="empty-lead">把游戏攻略、旅行路线和食谱分册收藏</p>
      <button type="button" class="btn btn--primary" data-action="new-book">${icon('plus')}新建攻略册</button>
    </main>`;
}

function bookCardHTML(book, index, images = []) {
  images.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  const cover = images.find((image) => image.id === book.coverId) || images[0];
  return `<button type="button" class="book-card rise" style="--i:${Math.min(index + 2, 8)}" data-action="open-book" data-book-id="${esc(book.id)}" aria-label="打开攻略册「${esc(book.title)}」">
    <span class="book-cover" ${safeColorStyle(book.color)}>
      ${cover ? `<img class="book-cover__img" src="${thumbUrl(cover)}" alt="" loading="lazy" decoding="async" draggable="false">` : generatedCoverHTML(book, index + 1)}
      ${book.isDemo ? '<span class="book-flag">示例</span>' : ''}
      <span class="book-card__check" aria-hidden="true">${icon('check')}</span>
    </span>
    <span class="book-card__copy">
      <span class="book-card__title">${book.pinnedAt ? icon('pin', 'book-pin') : ''}${esc(book.title)}</span>
      <span class="book-card__meta"><span class="dot" style="background:${safeColor(book.color)}"></span>${images.length ? `${images.length} 张 · ${relativeTime(book.updatedAt)}` : '暂无图片'}</span>
    </span>
  </button>`;
}

function renderHome() {
  const books = sortedBooks();
  if (!books.length) return emptyHomeHTML();
  const byBook = new Map();
  for (const image of state.images) {
    if (!byBook.has(image.bookId)) byBook.set(image.bookId, []);
    byBook.get(image.bookId).push(image);
  }
  return `<header class="topbar home-top">
      ${brandHTML()}
      <div class="topbar__actions">
        <button type="button" class="icon-btn" data-action="open-search" aria-label="搜索攻略">${icon('search')}</button>
        ${addBookButton()}
      </div>
    </header>
    <main class="home-main">
      <div class="home-intro">
        <h1>攻略册 <span>${books.length}</span></h1>
        ${layoutButton(true)}
      </div>
      <div class="book-grid ${state.listShelf ? 'is-list' : ''}">
        ${books.map((book, index) => bookCardHTML(book, index, byBook.get(book.id))).join('')}
      </div>
    </main>`;
}

function emptyAllHTML() {
  return `<div class="empty-all">
    <span class="empty-all__icon">${icon('images')}</span>
    <h2>还没有图片</h2>
    <p>在攻略册中添加图片后，就能在这里查看。</p>
    <button type="button" class="btn btn--soft" data-action="go-home">${icon('book')}<span>回书架</span></button>
  </div>`;
}

function imageFilters() {
  const counts = new Map();
  for (const { bookId } of state.images) counts.set(bookId, (counts.get(bookId) || 0) + 1);
  const withImages = sortedBooks().filter((book) => counts.has(book.id));
  return [
    { id: 'all', title: '全部', count: state.images.length },
    ...withImages.map((book) => ({ id: book.id, title: book.title, count: counts.get(book.id) })),
  ];
}

function ensureAllFilter() {
  if (state.allFilter === 'all') return;
  const exists = state.images.some((image) => image.bookId === state.allFilter);
  if (!exists) state.allFilter = 'all';
}

function filteredAllImages() {
  ensureAllFilter();
  let images = [...state.images].sort((a, b) => b.createdAt - a.createdAt);
  if (state.allFilter !== 'all') images = images.filter((image) => image.bookId === state.allFilter);
  const query = normalizeText(state.allQuery);
  if (query) {
    images = images.filter((image) => {
      const book = bookById(image.bookId);
      return normalizeText(image.name).includes(query)
        || normalizeText(image.note).includes(query)
        || normalizeText(book && book.title).includes(query);
    });
  }
  return images;
}

function shotCardHTML(image, { context = 'book', index = 0, isCover = false } = {}) {
  const book = bookById(image.bookId);
  const postSelection = context === 'book' && state.selectMode;
  const allSelection = context === 'all' && state.view === 'images' && state.batchMode === 'images';
  const selected = postSelection ? state.selected.has(image.id) : allSelection ? state.batchSelected.has(image.id) : false;
  const selectable = postSelection || allSelection;
  const ratio = clamp((Number(image.width) || 3) / (Number(image.height) || 4), 0.74, 1.36);
  const galleryMode = context === 'all';
  const url = galleryMode ? galleryUrlFor(image) : thumbUrl(image);
  const isNew = state.justAdded.has(image.id);
  return `<article class="shot-card ${selected ? 'is-selected' : ''} ${isNew ? 'is-new' : ''}" data-shot-id="${esc(image.id)}" style="--ratio:${ratio.toFixed(3)};--i:${Math.min(index, 8)}">
    <button type="button" class="shot-card__main" data-action="open-shot" data-id="${esc(image.id)}" data-context="${context}" aria-label="${selectable ? (selected ? '取消选择' : '选择') : '查看'}攻略图「${esc(image.name)}」">
      <span class="shot-card__media">
        <img src="${url}" alt="" loading="${galleryMode && state.view === 'images' ? 'eager' : 'lazy'}" decoding="async" draggable="false">
        ${isCover ? `<span class="shot-card__pin">${icon('bookmark-fill')} 封面</span>` : ''}
      </span>
      <span class="shot-card__copy">
        <span class="shot-card__name">${esc(image.name)}</span>
        ${context === 'all' && book && state.allFilter === 'all' ? `<span class="shot-card__meta"><span class="dot" style="background:${safeColor(book.color)}"></span>${esc(book.title)}</span>` : ''}
      </span>
    </button>
    ${(context === 'book' || context === 'all') ? `<button type="button" class="shot-card__check" data-action="toggle-shot-select" data-id="${esc(image.id)}" aria-label="选择攻略图「${esc(image.name)}」" aria-pressed="${selected}" ${selectable ? 'tabindex="0"' : 'tabindex="-1" aria-hidden="true"'}>${icon('check')}</button>` : ''}
  </article>`;
}

function masonryHTML(images, context = 'book') {
  if (!images.length) return '';
  const book = context === 'book' ? bookById(state.bookId) : null;
  const coverId = book ? (resolveCover(book) || {}).id : null;
  return images.map((image, index) => shotCardHTML(image, {
    context,
    index,
    isCover: context === 'book' && image.id === coverId,
  })).join('');
}

function noAllResultsHTML() {
  return `<div class="no-results">
    <span class="no-results__icon">${icon('search')}</span>
    <h3>没找到匹配的攻略图</h3>
    <button type="button" class="btn btn--soft" data-action="reset-all-filters">重置搜索与筛选</button>
  </div>`;
}

function allGridHTML(info) {
  return info.total ? masonryHTML(info.items, 'all') : noAllResultsHTML();
}

function galleryPagerHTML(info) {
  if (info.pageCount <= 1) return '';
  const page = info.page;
  const busy = Boolean(state.batchMode === 'images');
  return `<nav class="gallery-pager" aria-label="攻略图分页">
    <button type="button" class="btn btn--soft gallery-pager__btn" data-action="gallery-page" data-page="${page - 1}" ${page === 0 || busy ? 'disabled' : ''}>${icon('chevron-left')}<span>上一页</span></button>
    <span class="gallery-pager__status" aria-live="polite"><strong>${page + 1}</strong><span>/ ${info.pageCount} 页</span></span>
    <button type="button" class="btn btn--soft gallery-pager__btn" data-action="gallery-page" data-page="${page + 1}" ${page === info.pageCount - 1 || busy ? 'disabled' : ''}><span>下一页</span>${icon('chevron-right')}</button>
  </nav>`;
}

function renderImages() {
  if (!state.images.length) {
    releaseGalleryWindow();
    return `<header class="page-head">
        <h1 class="page-title">图片</h1>
        ${themeIconButton()}
      </header>
      <main class="images-main">${emptyAllHTML()}</main>`;
  }
  const filters = imageFilters();
  const results = filteredAllImages();
  const activeIndex = Math.max(0, filters.findIndex((filter) => filter.id === state.allFilter));
  const pageInfo = galleryPageInfo(results);
  prepareGalleryWindow(pageInfo);
  const query = state.allQuery.trim();
  const chips = filters.map((filter, index) => `<button type="button" class="filter-chip ${index === activeIndex ? 'is-active' : ''} ${index < activeIndex ? 'is-before' : ''} ${index > activeIndex ? 'is-after' : ''}" data-action="filter-game" data-book-id="${esc(filter.id)}" aria-pressed="${index === activeIndex}">
      <span class="filter-chip__label">${esc(filter.title)}</span>${index ? `<span class="filter-chip__count">${filter.count}</span>` : ''}
    </button>`).join('');
  return `<header class="page-head">
      <h1 class="page-title">图片</h1>
      ${themeIconButton()}
    </header>
    <main class="images-main">
      <div class="search-box">
        ${icon('search')}
        <input id="all-search" type="search" inputmode="search" enterkeyhint="search" placeholder="搜索图片、备注或攻略册" autocomplete="off" value="${esc(state.allQuery)}" aria-label="搜索全部图片">
        <button type="button" class="search-clear" data-action="clear-all-search" id="all-search-clear" aria-label="清空搜索" ${state.allQuery ? '' : 'hidden'}>${icon('x')}</button>
      </div>
      <div class="filter-row" role="group" aria-label="按攻略册筛选">${chips}</div>
      <div class="results-meta">
        <span id="all-result-count" aria-live="polite">${query ? `找到 ${results.length} 张` : `共 ${results.length} 张`}</span>
        ${layoutButton(false)}
      </div>
      <div id="all-grid" class="masonry ${state.compactPhotos ? 'is-compact' : ''}" aria-label="攻略图列表">${allGridHTML(pageInfo)}</div>
      <div id="gallery-pager-root">${galleryPagerHTML(pageInfo)}</div>
    </main>`;
}

function updateAllResults() {
  if (state.view !== 'images' || !state.images.length) return;
  const results = filteredAllImages();
  const pageInfo = galleryPageInfo(results);
  prepareGalleryWindow(pageInfo);
  const query = state.allQuery.trim();
  const grid = document.getElementById('all-grid');
  const pagerRoot = document.getElementById('gallery-pager-root');
  const count = document.getElementById('all-result-count');
  const clear = document.getElementById('all-search-clear');
  if (grid) grid.innerHTML = allGridHTML(pageInfo);
  if (pagerRoot) pagerRoot.innerHTML = galleryPagerHTML(pageInfo);
  if (count) count.textContent = query ? `找到 ${results.length} 张` : `共 ${results.length} 张`;
  if (clear) clear.hidden = !state.allQuery;
}

function setGalleryPage(page) {
  if (state.view !== 'images') return;
  if (state.batchMode === 'images') exitBatchMode();
  const info = galleryPageInfo(filteredAllImages());
  const next = clamp(Number(page) || 0, 0, info.pageCount - 1);
  if (next === state.galleryPage) return;
  state.galleryPage = next;
  updateAllResults();
  haptic();
  const anchor = document.querySelector('.results-meta');
  if (anchor) {
    const top = Math.max(0, anchor.getBoundingClientRect().top + screen.parentElement.scrollTop - 10);
    screen.parentElement.scrollTo({ top, behavior: effectiveReduceMotion() ? 'auto' : 'smooth' });
  }
}

/* --------------------------------------------------------------------------
   Library batch selection — shelf (books) and all-images wall
   -------------------------------------------------------------------------- */

function batchTargetIds(mode = state.batchMode) {
  if (mode === 'books') return state.books.map((book) => book.id);
  if (mode === 'images') return galleryPageInfo(filteredAllImages()).items.map((image) => image.id);
  return [];
}

function batchBarHTML(mode) {
  const noun = mode === 'books' ? '本' : '张';
  const label = mode === 'books' ? '批量选择攻略册' : '批量选择攻略图';
  return `<section class="batch-bar" role="region" aria-label="${label}">
    <div class="batch-bar__meta">
      <span class="batch-bar__count"><strong id="batch-count">0</strong><span>${noun}已选</span></span>
      <div class="batch-bar__tools">
        <button type="button" class="text-btn" id="batch-select-all" data-action="batch-select-all">全选</button>
        <button type="button" class="text-btn" data-action="batch-cancel">取消</button>
      </div>
    </div>
    <button type="button" class="btn btn--danger batch-bar__delete" id="batch-delete" data-action="batch-delete" disabled>${icon('trash')}<span>删除所选</span></button>
  </section>`;
}

function syncBatchUI() {
  const mode = state.batchMode;
  const validMode = (mode === 'books' && state.view === 'home') || (mode === 'images' && state.view === 'images');
  if (!validMode && state.batchMode) {
    state.batchMode = null;
    state.batchSelected.clear();
  }
  const active = validMode ? state.batchMode : null;
  const targetIds = active ? batchTargetIds(active) : [];
  if (active) {
    const validIds = new Set(targetIds);
    [...state.batchSelected].forEach((id) => {
      if (!validIds.has(id)) state.batchSelected.delete(id);
    });
  }
  pager.classList.toggle('is-locked', Boolean(active));
  screen.classList.toggle('is-books-selecting', active === 'books');
  screen.classList.toggle('is-images-selecting', active === 'images');
  dock.hidden = state.view === 'book' || Boolean(active);
  if (batchRoot) {
    if (!active) batchRoot.innerHTML = '';
    else if (!batchRoot.querySelector('.batch-bar')) batchRoot.innerHTML = batchBarHTML(active);
  }
  if (active) {
    const total = targetIds.length;
    const selected = state.batchSelected.size;
    const allSelected = total > 0 && selected === total;
    const count = document.getElementById('batch-count');
    if (count) count.textContent = String(selected);
    const selectAll = document.getElementById('batch-select-all');
    if (selectAll) selectAll.textContent = allSelected ? '取消全选' : '全选';
    const deleteButton = document.getElementById('batch-delete');
    if (deleteButton) {
      deleteButton.disabled = selected === 0;
      const label = deleteButton.querySelector('span');
      if (label) label.textContent = selected ? `删除所选（${selected}）` : '删除所选';
    }
  }
  if (state.view === 'home') {
    document.querySelectorAll('.book-card').forEach((card) => {
      const id = card.dataset.bookId;
      const selected = active === 'books' && state.batchSelected.has(id);
      const title = card.querySelector('.book-card__title')?.textContent || '';
      const label = `攻略册「${title}」${card.querySelector('.book-pin') ? '，已置顶' : ''}`;
      card.classList.toggle('is-selected', selected);
      if (active === 'books') {
        card.setAttribute('aria-pressed', String(selected));
        card.setAttribute('aria-label', `${selected ? '取消选择' : '选择'}${label}`);
      } else {
        card.removeAttribute('aria-pressed');
        card.setAttribute('aria-label', `打开${label}`);
      }
    });
  }
  if (state.view === 'images') {
    document.querySelectorAll('#all-grid .shot-card').forEach((card) => {
      const id = card.dataset.shotId;
      const selected = active === 'images' && state.batchSelected.has(id);
      const name = imageById(id)?.name || '';
      card.classList.toggle('is-selected', selected);
      const main = card.querySelector('.shot-card__main');
      if (main) main.setAttribute('aria-label', active === 'images' ? `${selected ? '取消选择' : '选择'}攻略图「${name}」` : `查看攻略图「${name}」`);
      const check = card.querySelector('.shot-card__check');
      if (check) {
        check.setAttribute('aria-pressed', String(selected));
        if (active === 'images') {
          check.setAttribute('tabindex', '0');
          check.removeAttribute('aria-hidden');
        } else {
          check.setAttribute('tabindex', '-1');
          check.setAttribute('aria-hidden', 'true');
        }
      }
    });
  }
}

function enterBatchMode(mode, id = null) {
  if (state.batchMode) return;
  const validView = (mode === 'books' && state.view === 'home') || (mode === 'images' && state.view === 'images');
  if (!validView) return;
  if (id && !batchTargetIds(mode).includes(id)) return;
  if (toastState.visible) hideToast(true);
  state.batchMode = mode;
  state.batchSelected.clear();
  if (id) state.batchSelected.add(id);
  syncBatchUI();
  haptic();
}

function exitBatchMode() {
  if (!state.batchMode) return;
  state.batchMode = null;
  state.batchSelected.clear();
  syncBatchUI();
}

function toggleBatchItem(mode, id) {
  if (state.batchMode !== mode || !id) return;
  if (!batchTargetIds(mode).includes(id)) return;
  if (state.batchSelected.has(id)) state.batchSelected.delete(id);
  else state.batchSelected.add(id);
  syncBatchUI();
  haptic();
}

function toggleBatchAll(mode = state.batchMode) {
  if (!mode || state.batchMode !== mode) return;
  const ids = batchTargetIds(mode);
  if (!ids.length) return;
  const allSelected = ids.every((id) => state.batchSelected.has(id));
  state.batchSelected.clear();
  if (!allSelected) ids.forEach((id) => state.batchSelected.add(id));
  syncBatchUI();
  haptic();
}

function askDeleteBatchSelection() {
  const mode = state.batchMode;
  const ids = [...state.batchSelected];
  if (!mode || !ids.length) return;
  if (mode === 'books') {
    const books = state.books.filter((book) => state.batchSelected.has(book.id));
    if (!books.length) return;
    const imageCount = state.images.filter((image) => state.batchSelected.has(image.bookId)).length;
    openConfirm({
      title: `删除所选 ${books.length} 本攻略册？`,
      body: imageCount
        ? `${books.length} 本攻略册和其中的 ${imageCount} 张攻略图会一并删除，无法撤销。`
        : `所选的 ${books.length} 本空攻略册会被删除，无法撤销。`,
      confirmLabel: `删除 ${books.length} 本`,
      onConfirm: deleteSelectedBooksBatch,
    });
    return;
  }
  openConfirm({
    title: `删除所选 ${ids.length} 张攻略图？`,
    body: '相册里的原图不受影响，6 秒内可撤销。',
    confirmLabel: `删除 ${ids.length} 张`,
    onConfirm: deleteSelectedImagesBatch,
  });
}

async function deleteSelectedBooksBatch() {
  if (state.batchMode !== 'books') return;
  const ids = [...state.batchSelected].filter((id) => bookById(id));
  if (!ids.length) return;
  await deleteBooks(ids);
  state.batchMode = null;
  state.batchSelected.clear();
  render({ animate: false });
  haptic();
  showToast(`已删除 ${ids.length} 本攻略册`);
}

async function deleteSelectedImagesBatch() {
  if (state.batchMode !== 'images') return;
  const ids = [...state.batchSelected];
  if (!ids.length) return;
  try {
    const snapshot = await removeImageBatch(ids);
    if (!snapshot) return;
    state.batchMode = null;
    state.batchSelected.clear();
    render({ animate: false });
    showUndoToast(snapshot, `已删除 ${snapshot.images.length} 张攻略图`);
    haptic();
  } catch (error) {
    console.error(error);
    render({ animate: false });
    showToast('删除没有完成，请再试一次');
  }
}

function settingRow({ action, iconName, title, subtitle, trailing = '', attrs = '', danger = false, disabled = false }) {
  return `<button type="button" class="setting-row ${danger ? 'setting-row--danger' : ''}" data-action="${action}" ${attrs} ${disabled ? 'disabled' : ''}>
    <span class="setting-row__icon">${icon(iconName)}</span>
    <span class="setting-row__text"><strong>${title}</strong>${subtitle ? `<small>${subtitle}</small>` : ''}</span>
    ${trailing}
  </button>`;
}

function openProject(path = '') {
  const url = PROJECT_URL + path;
  if (window.ShilueNative?.openExternal) window.ShilueNative.openExternal(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

function versionParts(tag) {
  const match = /^v?(\d{1,8})\.(\d{1,8})(?:\.(\d{1,8}))?$/.exec(tag);
  if (!match) throw new Error('版本号无法识别');
  return [Number(match[1]), Number(match[2]), Number(match[3] || 0)];
}

async function checkUpdates(button) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const text = button.querySelector('strong');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  text.textContent = '正在检查…';
  try {
    const response = await fetch(RELEASE_API, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', cache: 'no-store',
    });
    if (!response.ok) throw new Error('无法获取版本');
    const release = await response.json();
    if (release.draft || release.prerelease || typeof release.tag_name !== 'string') throw new Error('版本不可用');
    const remote = versionParts(release.tag_name);
    const current = versionParts(APP_VERSION);
    const diff = remote.findIndex((value, i) => value !== current[i]);
    if (!button.isConnected || state.view !== 'settings' || layers.length) return;
    if (diff === -1 || remote[diff] < current[diff]) {
      showToast(`已是最新版本 · v${APP_VERSION}`);
      return;
    }
    openConfirm({
      title: '发现新版本 ' + release.tag_name,
      body: `当前版本为 v${APP_VERSION}，前往 GitHub 查看更新内容并下载安装包。`,
      confirmLabel: '查看新版', cancelLabel: '稍后', tone: 'normal',
      onConfirm: () => openProject('/releases/tag/' + release.tag_name),
    });
  } catch {
    if (button.isConnected && state.view === 'settings' && !layers.length) {
      openConfirm({
        title: '暂时无法检查更新', body: '请稍后重试，或直接前往 GitHub 查看最新版本。',
        confirmLabel: '查看发布页', cancelLabel: '关闭', tone: 'normal',
        onConfirm: () => openProject('/releases/latest'),
      });
    }
  } finally {
    clearTimeout(timer);
    button.disabled = false;
    button.removeAttribute('aria-busy');
    text.textContent = '检查更新';
  }
}

function renderSettings() {
  const books = state.books.length;
  const images = state.images.length;
  const reduceOn = effectiveReduceMotion();
  const dark = state.theme === 'dark';
  const demo = hasDemoBooks();
  return `<header class="page-head"><h1 class="page-title">我的</h1></header>
    <main class="settings-main">
      <section class="vault-card rise" style="--i:0" aria-label="收藏概览">
        <img src="./assets/icons/album.svg" width="96" height="96" alt="">
        <div><strong>${books}</strong><span>攻略册</span></div>
        <div><strong>${images}</strong><span>图片</span></div>
        <div><strong>${formatBytes(totalOriginalBytes())}</strong><span>原图占用</span></div>
      </section>

      <section class="settings-group rise" style="--i:1" aria-labelledby="settings-look">
        <h2 class="group-title" id="settings-look">显示</h2>
        <div class="setting-card">
          ${settingRow({
            action: 'toggle-theme',
            iconName: dark ? 'moon' : 'sun',
            title: '深色模式',
            attrs: 'role="switch" aria-checked="' + String(dark) + '"',
            trailing: `<span class="switch ${dark ? 'is-on' : ''}" aria-hidden="true"><span class="switch__thumb"></span></span>`,
          })}
          ${settingRow({
            action: 'toggle-reduce',
            iconName: 'sparkles',
            title: '减少动态效果',
            subtitle: state.osReduce ? '跟随系统' : '',
            attrs: 'role="switch" aria-checked="' + String(reduceOn) + '"',
            trailing: `<span class="switch ${reduceOn ? 'is-on' : ''}" aria-hidden="true"><span class="switch__thumb"></span></span>`,
            disabled: state.osReduce,
          })}
        </div>
      </section>

      <section class="settings-group rise" style="--i:2" aria-labelledby="settings-data">
        <h2 class="group-title" id="settings-data">数据管理</h2>
        <div class="setting-card">
          ${settingRow({
            action: 'toggle-delete-sources', iconName: 'folder',
            title: '导入后删除相册原图', subtitle: '开启后默认勾选，删除前会确认',
            attrs: 'role="switch" aria-checked="' + String(state.deleteSources) + '"',
            trailing: `<span class="switch ${state.deleteSources ? 'is-on' : ''}" aria-hidden="true"><span class="switch__thumb"></span></span>`,
          })}
          ${demo
            ? settingRow({ action: 'remove-demo', iconName: 'images', title: '移除示例攻略册', trailing: icon('chevron-right', 'setting-row__arrow') })
            : settingRow({ action: 'seed-demo', iconName: 'images', title: '载入示例攻略册', trailing: icon('chevron-right', 'setting-row__arrow') })}
          ${settingRow({ action: 'ask-clear-all', iconName: 'trash', title: '清空全部数据', trailing: icon('chevron-right', 'setting-row__arrow'), danger: true })}
        </div>
        <p class="data-note">${icon('info')}<span>卸载应用或清除数据会删除所有收藏。</span></p>
      </section>

      <section class="settings-group rise" style="--i:3" aria-labelledby="settings-about">
        <h2 class="group-title" id="settings-about">关于拾略</h2>
        <div class="setting-card">
          ${settingRow({ action: 'project-link', iconName: 'external', title: '项目链接',
            trailing: '<span class="setting-value">GitHub</span>' + icon('arrow-up-right', 'setting-row__arrow') })}
          ${settingRow({ action: 'check-updates', iconName: 'update', title: '检查更新',
            trailing: `<span class="setting-value">v${APP_VERSION}</span>` + icon('chevron-right', 'setting-row__arrow') })}
        </div>
      </section>
      <footer class="settings-foot">由 <strong>Kurovsky</strong> 开发</footer>
    </main>`;
}

function postNumber(value) {
  return String(value).padStart(2, '0');
}

function postTopTitleHTML(book) {
  const label = state.selectMode ? '选择攻略图' : (book.isDemo ? `示例 · ${book.title}` : book.title);
  const mark = book.pinnedAt && !state.selectMode
    ? icon('pin', 'book-pin') : '<span class="post-top__dot" aria-hidden="true"></span>';
  return `${mark}<span>${esc(label)}</span>`;
}

function postCaptionHTML(book, images, index) {
  if (!images.length) {
    return `<div class="post-caption">
      <div class="post-copy">
        <h1 class="post-title">${esc(book.title)}</h1>
        <p class="post-note is-empty">从相册选择图片，可一次添加多张。</p>
      </div>
      <div class="post-bottom">
        <button type="button" class="btn btn--primary post-add" data-action="pick-files" data-book-id="${esc(book.id)}">${icon('plus')}<span>添加图片</span></button>
      </div>
    </div>`;
  }
  const image = images[index] || images[0];
  const isCover = (resolveCover(book) || {}).id === image.id;
  const count = images.length;
  const pager = `<div class="post-pager">
      <button type="button" class="post-page-btn" data-action="post-prev" aria-label="上一张" ${index <= 0 ? 'disabled' : ''}>${icon('chevron-left')}</button>
      <span class="post-counter" id="post-counter"><b>${postNumber(index + 1)}</b><i>/ ${postNumber(count)}</i></span>
      <button type="button" class="post-page-btn" data-action="post-next" aria-label="下一张" ${index >= count - 1 ? 'disabled' : ''}>${icon('chevron-right')}</button>
    </div>`;
  if (state.selectMode) {
    const selected = state.selected.size;
    const allSelected = selected === count && count > 0;
    return `<div class="post-caption post-caption--select">
      <div class="post-meta">
        ${pager}
        <div class="post-links">
          <button type="button" class="text-btn" data-action="select-all">${allSelected ? '取消全选' : '全选'}</button>
          <button type="button" class="text-btn" data-action="cancel-select">取消</button>
        </div>
      </div>
      <div class="post-copy">
        <h1 class="post-title">${esc(image.name)}</h1>
        <p class="post-note">已选 ${selected} 张 <span class="post-note__muted">/ 共 ${count} 张</span></p>
      </div>
      <div class="post-bottom">
        <button type="button" class="btn btn--danger btn--block" data-action="ask-delete-selected" ${selected ? '' : 'disabled'}>${icon('trash')}<span>${selected ? `删除所选（${selected}）` : '删除所选'}</span></button>
      </div>
    </div>`;
  }
  return `<div class="post-caption">
    <div class="post-meta">
      ${pager}
      <div class="post-links">
        ${isCover ? `<span class="post-cover">${icon('bookmark-fill')}封面</span>` : ''}
        <button type="button" class="text-btn" data-action="edit-current-shot">${icon('edit')}<span>编辑</span></button>
        <button type="button" class="text-btn" data-action="toggle-book-select">${icon('check')}<span>选择</span></button>
      </div>
    </div>
    <div class="post-copy">
      <h1 class="post-title">${esc(image.name)}</h1>
      <p class="post-note ${image.note ? '' : 'is-empty'}">${image.note ? esc(image.note) : '暂无备注'}</p>
    </div>
    <div class="post-bottom">
      <button type="button" class="btn btn--primary post-add" data-action="pick-files" data-book-id="${esc(book.id)}">${icon('plus')}<span>添加图片</span></button>
    </div>
  </div>`;
}

function renderBook() {
  const book = bookById(state.bookId);
  if (!book) return '';
  releasePostWindow();
  const images = bookImages(book.id);
  state.postIndex = clamp(Number(state.postIndex) || 0, 0, Math.max(0, images.length - 1));
  const slides = images.length
    ? images.map((image, index) => {
      const active = Math.abs(index - state.postIndex) <= 1;
      return `<button type="button" class="post-slide ${state.selectMode && state.selected.has(image.id) ? 'is-selected' : ''}" data-action="post-slide" data-id="${esc(image.id)}" aria-label="${state.selectMode && state.selected.has(image.id) ? '已选择' : '查看'}「${esc(image.name)}」" ${active ? '' : 'aria-hidden="true"'}>
        <img ${active ? `src="${postImageUrl(image)}"` : ''} width="${Number(image.width) || 3}" height="${Number(image.height) || 4}" alt="${active ? esc(image.name) : ''}" loading="${active ? 'eager' : 'lazy'}" decoding="async" draggable="false">
        <span class="post-slide__check" aria-hidden="true">${icon('check')}</span>
      </button>`;
    }).join('')
    : `<div class="post-slide post-slide--empty">
        <div class="empty-volume">
          ${generatedCoverHTML(book, sortedBooks().findIndex(item => item.id === book.id) + 1)}
        </div>
      </div>`;
  return `<div class="post-screen ${images.length ? '' : 'post-screen--empty'} ${state.selectMode ? 'is-select-mode' : ''}" id="post-screen" ${safeColorStyle(book.color)}>
    <header class="post-top">
      <button type="button" class="post-top__btn" data-action="back-book" aria-label="返回书架">${icon('arrow-left')}</button>
      <span class="post-top__title">${postTopTitleHTML(book)}</span>
      <button type="button" class="post-top__btn" data-action="open-book-menu" aria-label="攻略册更多操作">${icon('more')}</button>
    </header>
    <section class="post-media" aria-label="攻略图片">
      <div class="post-slides ${images.length ? '' : 'post-slides--single'}" id="post-media">${slides}</div>
    </section>
    <section class="post-panel" aria-label="图片名称与备注">
      <div class="post-caption-wrap" id="post-caption">${postCaptionHTML(book, images, state.postIndex)}</div>
    </section>
  </div>`;
}

function getPostState() {
  if (state.view !== 'book') return null;
  const book = bookById(state.bookId);
  if (!book) return null;
  const images = bookImages(book.id);
  state.postIndex = images.length ? clamp(state.postIndex, 0, images.length - 1) : 0;
  return { book, images, index: state.postIndex, current: images[state.postIndex] || null };
}

function syncPostView() {
  const ctx = getPostState();
  if (!ctx) return;
  const caption = document.getElementById('post-caption');
  if (caption) caption.innerHTML = postCaptionHTML(ctx.book, ctx.images, ctx.index);
  const topTitle = document.querySelector('.post-top__title');
  if (topTitle) topTitle.innerHTML = postTopTitleHTML(ctx.book);
  document.querySelectorAll('.post-slide[data-id]').forEach((slide) => {
    const selected = Boolean(state.selectMode && state.selected.has(slide.dataset.id));
    slide.classList.toggle('is-selected', selected);
    const image = imageById(slide.dataset.id);
    slide.setAttribute('aria-label', `${selected ? '已选择' : '查看'}「${image ? image.name : ''}」`);
  });
  syncPostSlideWindow();
}

function positionPostMedia(behavior = 'auto') {
  const media = document.getElementById('post-media');
  if (!media) return;
  const left = state.postIndex * media.clientWidth;
  if (behavior === 'smooth' && !effectiveReduceMotion()) media.scrollTo({ left, behavior: 'smooth' });
  else media.scrollLeft = left;
}

function changePostIndex(delta) {
  const ctx = getPostState();
  if (!ctx || !ctx.images.length) return;
  const next = clamp(state.postIndex + delta, 0, ctx.images.length - 1);
  if (next === state.postIndex) return;
  state.postIndex = next;
  syncPostView();
  positionPostMedia('smooth');
  haptic();
}

function handlePostScroll(media) {
  const ctx = getPostState();
  if (!ctx || !ctx.images.length) return;
  const width = media.clientWidth || 1;
  const index = clamp(Math.round(media.scrollLeft / width), 0, ctx.images.length - 1);
  if (index !== state.postIndex) {
    state.postIndex = index;
    syncPostView();
  }
}

function dockHTML() {
  return `<div class="dock__inner">${DOCK_ITEMS.map((item) => {
    const active = state.view === item.view;
    return `<button type="button" class="dock__item ${active ? 'is-active' : ''}" data-action="nav" data-view="${item.view}" ${active ? 'aria-current="page"' : ''}><span class="dock__symbol">${icon(item.icon)}</span><span>${item.label}</span></button>`;
  }).join('')}</div>`;
}

function routeHash(view = state.view, bookId = state.bookId) {
  if (view === 'book' && bookId) return `#/book/${encodeURIComponent(bookId)}`;
  if (view === 'images') return '#/images';
  if (view === 'settings') return '#/settings';
  return '#/home';
}

function parseRoute() {
  const raw = (window.location.hash || '#/home').replace(/^#/, '');
  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'images') return { view: 'images', bookId: null };
  if (parts[0] === 'settings') return { view: 'settings', bookId: null };
  if (parts[0] === 'book' && parts[1]) {
    let id = parts[1];
    try { id = decodeURIComponent(id); } catch (error) { /* keep raw */ }
    if (bookById(id)) return { view: 'book', bookId: id };
    return { view: 'home', bookId: null };
  }
  return { view: 'home', bookId: null };
}

function updateDocumentTitle() {
  if (state.view === 'book') {
    const book = bookById(state.bookId);
    document.title = book ? `${book.title} · 拾略` : '拾略';
  } else if (state.view === 'images') {
    document.title = '全部图片 · 拾略';
  } else if (state.view === 'settings') {
    document.title = '我的拾略';
  } else {
    document.title = '拾略';
  }
}

// Keep all three tabs mounted while browsing. Only data changes rebuild their
// contents. Switching tabs preserves vertical positions, filters and input.
const mainViews = { home: renderHome, images: renderImages, settings: renderSettings };

function activatePane(view, behavior = 'auto') {
  const index = DOCK_ITEMS.findIndex((item) => item.view === view);
  for (const [i, pane] of Array.from(pager.children).entries()) {
    const active = i === index;
    pane.toggleAttribute('inert', !active);
    pane.setAttribute('aria-hidden', String(!active));
    const content = pane.firstElementChild;
    if (active) {
      screen = content;
      screen.id = 'screen';
      screen.querySelector('main').id = 'main';
    } else {
      content.removeAttribute('id');
      content.querySelector('main').removeAttribute('id');
      content.classList.remove('is-entering');
    }
  }
  const left = index * pager.clientWidth;
  if (Math.abs(pager.scrollLeft - left) > 1) pager.scrollTo({ left, behavior });
}

function switchTab(view, historyMode, smooth = false) {
  clearCardPress();
  cancelPageMotion();
  state.view = view;
  state.justAdded.clear();
  activatePane(view, smooth && !effectiveReduceMotion() ? 'smooth' : 'auto');
  if (view === 'images') {
    screen.querySelectorAll('#all-grid img[loading="lazy"]').forEach((image) => { image.loading = 'eager'; });
  }
  if (galleryWindow) prepareGalleryWindow(galleryWindow);
  for (const button of dock.querySelectorAll('[data-view]')) {
    const active = button.dataset.view === view;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (historyMode === 'push') history.pushState({ shilue: true, view, bookId: null }, '', routeHash());
  else if (historyMode === 'replace') history.replaceState({ shilue: true, view, bookId: null }, '', routeHash());
  updateDocumentTitle();
  syncNativeOverlayBars();
}

function bindPager() {
  const settle = () => {
    if (!pager.classList.contains('main-pager') || !pager.clientWidth) return;
    const position = pager.scrollLeft / pager.clientWidth;
    const index = Math.round(position);
    const item = DOCK_ITEMS[index];
    if (!item || Math.abs(position - index) > 0.01) return;
    if (state.batchMode || layers.length) {
      activatePane(state.view);
    } else if (item.view !== state.view) {
      switchTab(item.view, 'push');
    }
  };
  if ('onscrollend' in pager) pager.addEventListener('scrollend', settle);
  else {
    let timer;
    pager.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = setTimeout(settle, 100);
    }, { passive: true });
  }
}

function render({ animate = false } = {}) {
  if (!state.loaded) return;
  if (state.view === 'book' && !bookById(state.bookId)) {
    state.view = 'home';
    state.bookId = null;
    state.postIndex = 0;
  }
  const isPost = state.view === 'book';
  root.classList.toggle('is-post-open', isPost);
  if (isPost) {
    releaseGalleryWindow();
    pager.className = '';
    screen = document.createElement('div');
    screen.id = 'screen';
    screen.tabIndex = -1;
    screen.className = `screen screen--book${state.selectMode ? ' is-select-mode' : ''}${animate ? ' is-entering' : ''}`;
    screen.innerHTML = renderBook();
    pager.replaceChildren(screen);
  } else {
    releasePostWindow();
    if (!pager.classList.contains('main-pager')) {
      pager.className = 'main-pager';
      pager.innerHTML = DOCK_ITEMS.map(({ view }) =>
        `<div class="main-pane"><div class="screen screen--${view}" tabindex="-1"></div></div>`
      ).join('');
    }
    DOCK_ITEMS.forEach(({ view }, i) => {
      const content = pager.children[i].firstElementChild;
      content.classList.toggle('is-entering', animate && view === state.view);
      content.innerHTML = mainViews[view]();
    });
    activatePane(state.view);
  }
  dock.innerHTML = isPost ? '' : dockHTML();
  dock.hidden = isPost;
  syncBatchUI();
  updateDocumentTitle();
  syncNativeOverlayBars();
  if (isPost) {
    positionPostMedia('auto');
    requestAnimationFrame(() => positionPostMedia('auto'));
  }
}

/* --------------------------------------------------------------------------
   Page transitions — never stretch photos.
   A static clone of the outgoing page floats/fades away with one uniform scale,
   while the incoming page enters with only uniform scale + opacity. Images
   themselves are never re-sized to a different aspect ratio in a flight layer.
   -------------------------------------------------------------------------- */

const pageMotion = { token: 0, leaving: null, animation: null };

function cancelPageMotion() {
  pageMotion.token += 1;
  if (pageMotion.animation) {
    try { pageMotion.animation.cancel(); } catch (error) { /* noop */ }
  }
  if (pageMotion.leaving) pageMotion.leaving.remove();
  pageMotion.animation = null;
  pageMotion.leaving = null;
}

function beginScreenLeave({ duration = 240, scale = 0.986, shiftY = -6 } = {}) {
  if (effectiveReduceMotion()) return;
  const app = document.getElementById('app');
  if (!app) return;
  const token = ++pageMotion.token;
  const scrollOffset = state.view === 'book' ? 0 : screen.parentElement.scrollTop;
  const wrap = document.createElement('div');
  wrap.className = 'screen-leaving';
  wrap.setAttribute('aria-hidden', 'true');
  const clone = screen.cloneNode(true);
  clone.removeAttribute('id');
  clone.classList.remove('is-entering');
  clone.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
  clone.querySelectorAll('dialog, [popover]').forEach((element) => element.remove());
  clone.style.transform = `translate3d(0, ${-scrollOffset}px, 0)`;
  wrap.appendChild(clone);
  app.appendChild(wrap);
  const animation = wrap.animate([
    { opacity: 1, transform: 'translate3d(-50%, 0, 0) scale(1)' },
    { opacity: 0, transform: `translate3d(-50%, ${shiftY}px, 0) scale(${scale})` },
  ], { duration, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' });
  pageMotion.leaving = wrap;
  pageMotion.animation = animation;
  Promise.resolve(animation.finished).catch(() => {}).then(() => {
    if (token !== pageMotion.token) return;
    wrap.remove();
    pageMotion.leaving = null;
    pageMotion.animation = null;
  });
}

function playBookOpenMotion() {
  if (effectiveReduceMotion()) return;
  const top = document.querySelector('.post-top');
  const panel = document.querySelector('.post-panel');
  const slides = document.querySelector('.post-slides');
  if (top) {
    top.animate([
      { opacity: 0, transform: 'translate3d(0, -10px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ], { duration: 320, delay: 90, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
  }
  if (panel) {
    panel.animate([
      { opacity: 0, transform: 'translate3d(0, 24px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ], { duration: 400, delay: 120, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
  }
  if (slides) {
    slides.animate([
      { opacity: 0, transform: 'translate3d(0, 12px, 0) scale(0.94)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
    ], { duration: 420, delay: 20, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
  }
}

function navigate(view, { bookId = null, postIndex = null, historyMode = 'push' } = {}) {
  if (view === 'book' && !bookById(bookId)) view = 'home';
  if (state.view === view && state.bookId === (bookId || null)) {
    if (view === 'book' && Number.isInteger(postIndex)) {
      const count = bookImages(bookId).length;
      state.postIndex = clamp(postIndex, 0, Math.max(0, count - 1));
      syncPostView();
      positionPostMedia('auto');
    } else {
      screen.parentElement.scrollTo({ top: 0, behavior: effectiveReduceMotion() ? 'auto' : 'smooth' });
    }
    return;
  }
  if (mainViews[view] && mainViews[state.view] && !state.batchMode) {
    switchTab(view, historyMode, true);
    return;
  }
  cancelPageMotion();
  beginScreenLeave({ duration: 240, scale: 0.986, shiftY: -6 });
  state.view = view;
  state.bookId = view === 'book' ? bookId : null;
  state.postIndex = 0;
  if (view === 'images') state.galleryPage = 0;
  if (view === 'book') {
    const count = bookImages(bookId).length;
    state.postIndex = clamp(Number.isInteger(postIndex) ? postIndex : 0, 0, Math.max(0, count - 1));
  }
  state.selectMode = false;
  state.selected.clear();
  state.batchMode = null;
  state.batchSelected.clear();
  state.justAdded.clear();
  if (view !== 'images') {
    state.allQuery = '';
    state.allFilter = 'all';
  }
  if (historyMode === 'push') {
    history.pushState({ shilue: true, view: state.view, bookId: state.bookId }, '', routeHash());
  } else if (historyMode === 'replace') {
    history.replaceState({ shilue: true, view: state.view, bookId: state.bookId }, '', routeHash());
  }
  render({ animate: true });
  screen.parentElement.scrollTop = 0;
  if (view === 'book') playBookOpenMotion();
}

function handleLocationChange() {
  if (layers.length) {
    closeTopLayer();
    history.pushState({ shilue: true, view: state.view, bookId: state.bookId }, '', routeHash());
    return;
  }
  const route = parseRoute();
  const previousView = state.view;
  if (mainViews[route.view] && mainViews[previousView] && !state.batchMode) {
    switchTab(route.view, 'none');
    return;
  }
  cancelPageMotion();
  if (previousView !== route.view) beginScreenLeave({ duration: 240, scale: 0.986, shiftY: -6 });
  state.view = route.view;
  state.bookId = route.bookId;
  if (previousView !== 'images' && route.view === 'images') state.galleryPage = 0;
  state.postIndex = 0;
  state.selectMode = false;
  state.selected.clear();
  state.batchMode = null;
  state.batchSelected.clear();
  render({ animate: previousView !== route.view });
  screen.parentElement.scrollTop = 0;
  if (route.view === 'book') playBookOpenMotion();
}

/* --------------------------------------------------------------------------
   Toast + undo
   -------------------------------------------------------------------------- */

const toastState = {
  timer: 0,
  hideTimer: 0,
  duration: 0,
  startedAt: 0,
  remaining: 0,
  action: null,
  visible: false,
  paused: false,
};

function popoverIsOpen(element) {
  try {
    return element.matches(':popover-open');
  } catch (error) {
    return false;
  }
}

function clearToastTimers() {
  window.clearTimeout(toastState.timer);
  window.clearTimeout(toastState.hideTimer);
  toastState.timer = 0;
  toastState.hideTimer = 0;
}

function scheduleToastHide(ms) {
  clearTimeout(toastState.timer);
  toastState.startedAt = performance.now();
  toastState.remaining = ms;
  toastState.timer = window.setTimeout(() => hideToast(), Math.max(100, ms));
}

function pauseToast() {
  if (!toastState.visible || toastState.paused) return;
  toastState.paused = true;
  window.clearTimeout(toastState.timer);
  toastState.remaining = Math.max(100, toastState.remaining - (performance.now() - toastState.startedAt));
}

function resumeToast() {
  if (!toastState.visible || !toastState.paused) return;
  toastState.paused = false;
  scheduleToastHide(Math.max(100, toastState.remaining));
}

function hideToast(immediate = false) {
  if (!toastState.visible) return;
  toastState.visible = false;
  toastState.action = null;
  window.clearTimeout(toastState.timer);
  const finish = () => {
    if (toastState.visible) return;
    try {
      if (popoverIsOpen(toastEl) && typeof toastEl.hidePopover === 'function') toastEl.hidePopover();
    } catch (error) {
      // Fall back to the class below.
    }
    toastEl.classList.remove('is-fallback-visible', 'is-leaving');
  };
  if (immediate || effectiveReduceMotion()) {
    finish();
    return;
  }
  const animation = toastEl.animate([
    { opacity: 1, transform: 'translate3d(-50%, 0, 0) scale(1)' },
    { opacity: 0, transform: 'translate3d(-50%, 10px, 0) scale(.97)' },
  ], { duration: 170, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  Promise.resolve(animation.finished).catch(() => {}).then(finish);
}

function showToast(message, { actionLabel = null, onAction = null, duration = 4400 } = {}) {
  clearToastTimers();
  toastEl.getAnimations().forEach((animation) => animation.cancel());
  toastEl.classList.remove('is-leaving');
  toastEl.innerHTML = `<span class="toast__mark">${icon('check')}</span><span class="toast__text"></span>${actionLabel ? `<button type="button" class="toast__action" data-toast-action>${esc(actionLabel)}</button>` : ''}`;
  toastEl.querySelector('.toast__text').textContent = message;
  toastState.action = onAction;
  toastState.visible = true;
  toastState.paused = false;
  toastState.duration = duration;
  toastState.remaining = duration;
  try {
    if (typeof toastEl.showPopover === 'function') {
      if (!popoverIsOpen(toastEl)) toastEl.showPopover();
    } else {
      toastEl.classList.add('is-fallback-visible');
    }
  } catch (error) {
    toastEl.classList.add('is-fallback-visible');
  }
  if (!effectiveReduceMotion()) {
    toastEl.animate([
      { opacity: 0, transform: 'translate3d(-50%, 16px, 0) scale(.96)' },
      { opacity: 1, transform: 'translate3d(-50%, 0, 0) scale(1)' },
    ], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }
  scheduleToastHide(duration);
}

toastEl.addEventListener('click', (event) => {
  const button = event.target.closest('[data-toast-action]');
  if (!button) return;
  const callback = toastState.action;
  toastState.action = null;
  hideToast();
  if (typeof callback === 'function') {
    Promise.resolve().then(callback).catch((error) => {
      console.error(error);
      showToast('操作失败，请重试');
    });
  }
});
toastEl.addEventListener('pointerenter', pauseToast);
toastEl.addEventListener('pointerleave', resumeToast);
toastEl.addEventListener('focusin', pauseToast);
toastEl.addEventListener('focusout', (event) => {
  if (!toastEl.contains(event.relatedTarget)) resumeToast();
});

/* --------------------------------------------------------------------------
   Modal layers (native <dialog> gives us a real top layer, focus trap, inert)
   -------------------------------------------------------------------------- */

function layerTop() {
  return layers.length ? layers[layers.length - 1] : null;
}

function updateLayerLock() {
  root.classList.toggle('has-layer', layers.some((layer) => !layer.closing) || layers.length > 0);
}

function runEntryAnimation(element, frames, options) {
  if (!element || effectiveReduceMotion()) return null;
  try {
    return element.animate(frames, { duration: options.duration, easing: options.easing, fill: 'both' });
  } catch (error) {
    return null;
  }
}

function cancelEntryAnimations(layer) {
  if (!layer || !layer.entryAnimations) return;
  layer.entryAnimations.forEach((animation) => {
    try { animation.cancel(); } catch (error) { /* noop */ }
  });
  layer.entryAnimations = [];
  if (layer.sheet) {
    layer.sheet.style.transform = '';
    layer.sheet.style.opacity = '';
  }
  if (layer.backdrop) layer.backdrop.style.opacity = '';
  if (layer.content) {
    layer.content.style.transform = '';
    layer.content.style.opacity = '';
  }
}

function openLayer({ kind = 'sheet', html, ariaLabel = '对话框', dismissible = true, entrance = true, onClosed = null, setup = null, className = '' }) {
  if (toastState.visible) hideToast(true);
  state.lastFocusBeforeDialog = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.className = `layer layer--${kind} ${className}`.trim();
  dialog.dataset.layerKind = kind;
  dialog.setAttribute('aria-label', ariaLabel);
  dialog.innerHTML = `<div class="layer__backdrop" data-layer-backdrop></div>${html}`;
  dialogRoot.appendChild(dialog);
  const layer = {
    id: ++layerSequence,
    kind,
    dialog,
    dismissible,
    closing: false,
    beforeClose: null,
    customClose: null,
    onClosed,
    entryAnimations: [],
    backdrop: dialog.querySelector('[data-layer-backdrop]'),
    sheet: dialog.querySelector('.sheet'),
    content: dialog.querySelector('.modal, .viewer-surface, .search-surface'),
  };
  layers.push(layer);
  updateLayerLock();
  try {
    dialog.showModal();
    syncNativeOverlayBars();
  } catch (error) {
    layers.pop();
    updateLayerLock();
    dialog.remove();
    syncNativeOverlayBars();
    throw error;
  }

  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-layer-close]')) {
      event.preventDefault();
      closeLayer(layer);
      return;
    }
    if (!layer.dismissible || layer.closing) return;
    if (event.target === dialog || event.target === layer.backdrop) closeLayer(layer);
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (layer.dismissible) closeLayer(layer);
  });
  dialog.addEventListener('close', () => finalizeLayer(layer));

  if (entrance && !effectiveReduceMotion()) {
    if (kind === 'sheet') {
      if (layer.sheet) {
        layer.sheet.style.transform = 'translate3d(0, 100%, 0)';
        layer.entryAnimations.push(runEntryAnimation(layer.sheet, [
          { transform: 'translate3d(0, 100%, 0)' },
          { transform: 'translate3d(0, 0, 0)' },
        ], { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }));
      }
      if (layer.backdrop) {
        layer.backdrop.style.opacity = '0';
        layer.entryAnimations.push(runEntryAnimation(layer.backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' }));
      }
    } else if (kind === 'center') {
      if (layer.content) {
        layer.content.style.opacity = '0';
        layer.content.style.transform = 'translate3d(0, 8px, 0) scale(.95)';
        layer.entryAnimations.push(runEntryAnimation(layer.content, [
          { opacity: 0, transform: 'translate3d(0, 8px, 0) scale(.95)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        ], { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }));
      }
      if (layer.backdrop) {
        layer.backdrop.style.opacity = '0';
        layer.entryAnimations.push(runEntryAnimation(layer.backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }));
      }
    } else if (kind === 'search') {
      if (layer.content) {
        layer.entryAnimations.push(runEntryAnimation(layer.content, [
          { opacity: 0, transform: 'translate3d(0, -12px, 0) scale(.985)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        ], { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }));
      }
      if (layer.backdrop) {
        layer.entryAnimations.push(runEntryAnimation(layer.backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }));
      }
    } else if (kind === 'viewer' && entrance !== 'custom') {
      if (layer.backdrop) {
        layer.entryAnimations.push(runEntryAnimation(layer.backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }));
      }
    }
  }
  if (kind === 'sheet' && layer.sheet) attachSheetDrag(layer);
  if (typeof setup === 'function') setup(dialog, layer);
  return layer;
}

function finalizeLayer(layer) {
  const index = layers.indexOf(layer);
  if (index !== -1) layers.splice(index, 1);
  try { layer.dialog.remove(); } catch (error) { /* noop */ }
  updateLayerLock();
  syncNativeOverlayBars();
  if (typeof layer.onClosed === 'function') {
    try { layer.onClosed(); } catch (error) { console.error(error); }
  }
  if (!layers.length) {
    const fallback = state.lastFocusBeforeDialog;
    if (fallback && fallback.isConnected && typeof fallback.focus === 'function') {
      try { fallback.focus({ preventScroll: true }); } catch (error) { /* noop */ }
    }
  }
}

async function defaultCloseAnimation(layer) {
  if (effectiveReduceMotion()) return;
  const jobs = [];
  if (layer.kind === 'sheet' && layer.sheet) {
    let from = 'translate3d(0, 0, 0)';
    try {
      const computed = getComputedStyle(layer.sheet).transform;
      if (computed && computed !== 'none') from = computed;
    } catch (error) { /* noop */ }
    jobs.push(layer.sheet.animate([
      { transform: from, opacity: 1 },
      { transform: 'translate3d(0, 105%, 0)', opacity: 1 },
    ], { duration: 230, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished.catch(() => {}));
  } else if (layer.kind === 'center' && layer.content) {
    jobs.push(layer.content.animate([
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      { opacity: 0, transform: 'translate3d(0, 6px, 0) scale(.97)' },
    ], { duration: 160, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished.catch(() => {}));
  } else if (layer.kind === 'search' && layer.content) {
    jobs.push(layer.content.animate([
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      { opacity: 0, transform: 'translate3d(0, -10px, 0) scale(.99)' },
    ], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished.catch(() => {}));
  } else if (layer.kind === 'viewer' && layer.content) {
    jobs.push(layer.content.animate([
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      { opacity: 0, transform: 'translate3d(0, 0, 0) scale(.975)' },
    ], { duration: 190, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished.catch(() => {}));
  }
  if (layer.backdrop) {
    jobs.push(layer.backdrop.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 190,
      easing: 'ease-out',
      fill: 'forwards',
    }).finished.catch(() => {}));
  }
  await Promise.all(jobs);
}

async function closeLayer(layer, { immediate = false } = {}) {
  if (!layer || layer.closing) return false;
  if (typeof layer.beforeClose === 'function') {
    try {
      if (layer.beforeClose() === false) return false;
    } catch (error) {
      console.error(error);
      return false;
    }
  }
  layer.closing = true;
  updateLayerLock();
  try {
    if (!immediate) {
      if (typeof layer.customClose === 'function') await layer.customClose();
      else await defaultCloseAnimation(layer);
    }
  } catch (error) {
    console.error(error);
  }
  try {
    if (layer.dialog.open) layer.dialog.close();
  } catch (error) {
    finalizeLayer(layer);
  }
  return true;
}

function closeTopLayer() {
  const layer = layerTop();
  if (!layer) return false;
  closeLayer(layer);
  return true;
}

async function dismissAllLayersImmediately() {
  const existing = [...layers].reverse();
  existing.forEach((layer) => {
    layer.closing = true;
    layer.onClosed = null;
    try {
      if (layer.dialog.open) layer.dialog.close();
      else finalizeLayer(layer);
    } catch (error) {
      finalizeLayer(layer);
    }
  });
}

function attachSheetDrag(layer) {
  const grab = layer.dialog.querySelector('[data-sheet-grab]');
  const sheet = layer.sheet;
  const backdrop = layer.backdrop;
  if (!grab || !sheet) return;
  let drag = null;
  let snapAnimation = null;

  function finishSnapback() {
    sheet.style.transform = '';
    sheet.style.opacity = '';
    if (backdrop) backdrop.style.opacity = '';
    snapAnimation = null;
  }

  grab.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!layer.dismissible || layer.closing) return;
    if (event.target.closest('button, a, input, textarea, select, label')) return;
    cancelEntryAnimations(layer);
    if (snapAnimation) {
      try { snapAnimation.cancel(); } catch (error) { /* noop */ }
      snapAnimation = null;
      finishSnapback();
    }
    drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: performance.now(),
      dy: 0,
      velocity: 0,
      height: sheet.getBoundingClientRect().height || 500,
    };
    try { grab.setPointerCapture(event.pointerId); } catch (error) { /* noop */ }
    sheet.style.transition = 'none';
    if (backdrop) backdrop.style.transition = 'none';
    layer.drag = drag;
  });

  grab.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const now = performance.now();
    const rawDy = event.clientY - drag.startY;
    const dy = rawDy > 0 ? rawDy : rawDy * 0.12;
    const elapsed = Math.max(1, now - drag.lastTime);
    const instantVelocity = (event.clientY - drag.lastY) / elapsed;
    drag.velocity = drag.velocity * 0.65 + instantVelocity * 0.35;
    drag.lastY = event.clientY;
    drag.lastTime = now;
    drag.dy = Math.max(0, dy);
    sheet.style.transform = `translate3d(0, ${drag.dy}px, 0)`;
    if (backdrop) {
      const progress = clamp(drag.dy / Math.max(1, drag.height), 0, 1);
      backdrop.style.opacity = String(1 - progress * 0.55);
    }
  });

  function endDrag(event, cancelled = false) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    const active = drag;
    drag = null;
    layer.drag = null;
    try { grab.releasePointerCapture(active.pointerId); } catch (error) { /* noop */ }
    sheet.style.transition = '';
    if (backdrop) backdrop.style.transition = '';
    const shouldDismiss = !cancelled && layer.dismissible && (active.dy > active.height * 0.3 || active.velocity > 0.55);
    if (shouldDismiss) {
      closeLayer(layer);
      return;
    }
    if (effectiveReduceMotion()) {
      finishSnapback();
      return;
    }
    const fromTransform = sheet.style.transform || 'translate3d(0, 0, 0)';
    const fromOpacity = backdrop ? (backdrop.style.opacity || '1') : '1';
    snapAnimation = sheet.animate([
      { transform: fromTransform },
      { transform: 'translate3d(0, 0, 0)' },
    ], { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    if (backdrop) {
      backdrop.animate([{ opacity: fromOpacity }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }
    Promise.resolve(snapAnimation.finished).catch(() => {}).then(finishSnapback);
  }

  grab.addEventListener('pointerup', (event) => endDrag(event));
  grab.addEventListener('pointercancel', (event) => endDrag(event, true));
}

let layerSequence = 0;

function openConfirm({ eyebrow = 'PLEASE CONFIRM', title, body, confirmLabel = '删除', cancelLabel = '取消', tone = 'danger', onConfirm }) {
  let busy = false;
  const iconName = tone === 'danger' ? 'trash' : 'info';
  const layer = openLayer({
    kind: 'center',
    ariaLabel: title,
    html: `<section class="modal">
      <span class="modal__icon ${tone === 'danger' ? 'modal__icon--danger' : ''}">${icon(iconName)}</span>
      <h2>${esc(title)}</h2>
      <p class="modal__body">${esc(body)}</p>
      <div class="modal__actions">
        <button type="button" class="btn btn--soft" data-layer-close autofocus>${esc(cancelLabel)}</button>
        <button type="button" class="btn ${tone === 'danger' ? 'btn--danger' : 'btn--primary'}" data-confirm-action>${esc(confirmLabel)}</button>
      </div>
    </section>`,
    setup(dialog, currentLayer) {
      const confirmButton = dialog.querySelector('[data-confirm-action]');
      confirmButton.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        confirmButton.disabled = true;
        const label = confirmButton.textContent;
        confirmButton.textContent = '处理中…';
        await closeLayer(currentLayer);
        try {
          await onConfirm();
        } catch (error) {
          console.error(error);
          showToast('操作失败，请重试');
        }
        if (confirmButton.isConnected) {
          busy = false;
          confirmButton.disabled = false;
          confirmButton.textContent = label;
        }
      });
    },
  });
  return layer;
}

/* --------------------------------------------------------------------------
   Book create/edit + book menu
   -------------------------------------------------------------------------- */

function openBookForm({ mode = 'new', bookId = null } = {}) {
  const book = bookId ? bookById(bookId) : null;
  if (mode === 'edit' && !book) return;
  let selectedColor = safeColor(book ? book.color : BOOK_COLORS[state.books.length % BOOK_COLORS.length].hex);
  const isNew = mode === 'new';
  const title = isNew ? '新建攻略册' : '编辑攻略册';
  const layer = openLayer({
    kind: 'sheet',
    ariaLabel: title,
    html: `<section class="sheet">
      <div class="sheet__head" data-sheet-grab>
        <div class="sheet__handle" aria-hidden="true"></div>
        <h2>${title}</h2>
      </div>
      <form class="form" id="book-form" novalidate>
        <label class="field" for="book-title-input">
          <span class="field__label">攻略册名称</span>
          <input class="input" id="book-title-input" name="title" type="text" maxlength="30" placeholder="例如，云南旅行" value="${esc(book ? book.title : '')}" autocomplete="off" enterkeyhint="done" aria-describedby="book-title-error" required autofocus>
          <span class="field__error" id="book-title-error" role="alert"></span>
        </label>
        <fieldset class="field field--colors">
          <legend class="field__label">封面颜色</legend>
          <div class="swatches" role="radiogroup" aria-label="封面颜色">
            ${BOOK_COLORS.map((color) => `<button type="button" class="swatch ${color.hex === selectedColor ? 'is-selected' : ''}" style="--swatch:${color.hex}" data-color="${color.hex}" role="radio" aria-checked="${color.hex === selectedColor}" aria-label="${color.name}">${icon('check')}</button>`).join('')}
          </div>
        </fieldset>
        <div class="sheet__actions">
          <button type="button" class="btn btn--soft" data-layer-close>取消</button>
          <button type="submit" class="btn btn--primary" id="book-submit"><span>${isNew ? '创建' : '保存'}</span>${icon('arrow-right')}</button>
        </div>
      </form>
    </section>`,
    setup(dialog) {
      const form = dialog.querySelector('#book-form');
      const input = dialog.querySelector('#book-title-input');
      const error = dialog.querySelector('#book-title-error');
      const submit = dialog.querySelector('#book-submit');
      dialog.querySelectorAll('.swatch').forEach((swatch) => {
        swatch.addEventListener('click', () => {
          selectedColor = safeColor(swatch.dataset.color);
          dialog.querySelectorAll('.swatch').forEach((item) => {
            const active = item.dataset.color === selectedColor;
            item.classList.toggle('is-selected', active);
            item.setAttribute('aria-checked', String(active));
          });
          haptic();
        });
      });
      input.addEventListener('input', () => {
        error.textContent = '';
        input.removeAttribute('aria-invalid');
      });
      if (book) {
        window.setTimeout(() => {
          if (!input.isConnected) return;
          input.focus({ preventScroll: true });
          try { input.setSelectionRange(input.value.length, input.value.length); } catch (error) { /* noop */ }
        }, 80);
      }
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (submit.disabled) return;
        const nextTitle = input.value.replace(/\s+/g, ' ').trim();
        if (!nextTitle) {
          error.textContent = '请填写攻略册名称';
          input.setAttribute('aria-invalid', 'true');
          input.focus({ preventScroll: true });
          return;
        }
        submit.disabled = true;
        const label = submit.querySelector('span');
        const previousLabel = label.textContent;
        label.textContent = isNew ? '创建中…' : '保存中…';
        try {
          if (isNew) {
            const now = Date.now();
            const record = {
              id: uid('book'),
              title: nextTitle,
              color: selectedColor,
              coverId: null,
              createdAt: now,
              updatedAt: now,
              isDemo: false,
            };
            await db.putBook(record);
            state.books.push(record);
            haptic();
            await closeLayer(layer);
            navigate('book', { bookId: record.id });
          } else {
            const updated = await db.putBookPatch(book.id, {
              title: nextTitle,
              color: selectedColor,
              updatedAt: Date.now(),
            });
            state.books = state.books.map((item) => (item.id === updated.id ? updated : item));
            haptic();
            await closeLayer(layer);
            render({ animate: false });
            showToast('已保存');
          }
        } catch (failure) {
          console.error(failure);
          submit.disabled = false;
          label.textContent = previousLabel;
          error.textContent = '保存失败，请重试';
        }
      });
    },
  });
  return layer;
}

function openBookMenu() {
  const book = bookById(state.bookId);
  if (!book) return;
  const images = bookImages(book.id);
  const title = book.title;
  const layer = openLayer({
    kind: 'sheet',
    ariaLabel: title,
    html: `<section class="sheet">
      <div class="sheet__head" data-sheet-grab>
        <div class="sheet__handle" aria-hidden="true"></div>
        <h2 class="sheet__title-truncate">${esc(book.title)}</h2>
      </div>
      <div class="menu-list">
        <button type="button" class="menu-row" data-menu-action="pin">
          <span class="menu-row__icon">${icon(book.pinnedAt ? 'pin-off' : 'pin')}</span>
          <span class="menu-row__text"><strong>${book.pinnedAt ? '取消置顶' : '置顶攻略册'}</strong></span>
        </button>
        <button type="button" class="menu-row" data-menu-action="edit">
          <span class="menu-row__icon">${icon('edit')}</span>
          <span class="menu-row__text"><strong>编辑名称和颜色</strong></span>
          ${icon('chevron-right', 'menu-row__arrow')}
        </button>
        <button type="button" class="menu-row" data-menu-action="reorder" ${images.length < 2 ? 'disabled' : ''}>
          <span class="menu-row__icon">${icon('grip')}</span>
          <span class="menu-row__text"><strong>调整图片顺序</strong></span>
          ${icon('chevron-right', 'menu-row__arrow')}
        </button>
        <button type="button" class="menu-row menu-row--danger" data-menu-action="delete">
          <span class="menu-row__icon">${icon('trash')}</span>
          <span class="menu-row__text"><strong>删除攻略册</strong></span>
          ${icon('chevron-right', 'menu-row__arrow')}
        </button>
      </div>
      <button type="button" class="btn btn--soft btn--block" data-layer-close>关闭</button>
    </section>`,
    setup(dialog) {
      dialog.querySelectorAll('[data-menu-action]').forEach((button) => {
        button.addEventListener('click', async () => {
          const action = button.dataset.menuAction;
          if (action === 'pin') {
            button.disabled = true;
            const pinnedAt = book.pinnedAt ? null : Date.now();
            try {
              const updated = await db.putBookPatch(book.id, { pinnedAt });
              state.books = state.books.map(item => item.id === book.id ? updated : item);
            } catch {
              button.disabled = false;
              showToast('保存失败，请重试');
              return;
            }
            haptic();
            await closeLayer(layer);
            if (state.view === 'book' && state.bookId === book.id) {
              // Keep the current photo and scroll position. Only empty covers have a rank.
              screen.querySelector('.post-top__title').innerHTML = postTopTitleHTML(bookById(book.id));
              const number = screen.querySelector('.gencover__number');
              if (number) number.textContent = `No. ${postNumber(sortedBooks().findIndex(item => item.id === book.id) + 1)}`;
            }
            showToast(pinnedAt ? '已置顶到书架' : '已取消置顶', { duration: 1800 });
          } else if (action === 'edit') {
            await closeLayer(layer);
            openBookForm({ mode: 'edit', bookId: book.id });
          } else if (action === 'reorder') {
            await closeLayer(layer);
            openReorder(book.id);
          } else if (action === 'delete') {
            const count = images.length;
            await closeLayer(layer);
            openConfirm({
              title: `删除「${book.title}」？`,
              body: count
                ? `攻略册和其中的 ${count} 张攻略图会一并删除，无法撤销。`
                : '这本空的攻略册会被移除，无法撤销。',
              confirmLabel: '删除',
              onConfirm: async () => {
                await deleteBooks([book.id]);
                navigate('home');
                showToast(`已删除「${book.title}」`);
              },
            });
          }
        });
      });
    },
  });
  return layer;
}

/* --------------------------------------------------------------------------
   Local data helpers + undoable deletion
   -------------------------------------------------------------------------- */

function clearThumbCache() {
  const urls = [...thumbUrls.values()];
  thumbUrls.clear();
  window.setTimeout(() => urls.forEach((url) => URL.revokeObjectURL(url)), 1400);
}

async function deleteBooks(ids) {
  const idSet = new Set(ids.filter(Boolean));
  if (!idSet.size) return { images: [] };
  const result = await db.deleteBooksCascade([...idSet]);
  result.images.forEach((image) => revokeThumb(image.id));
  state.books = state.books.filter((book) => !idSet.has(book.id));
  state.images = state.images.filter((image) => !idSet.has(image.bookId));
  return result;
}

async function removeImageBatch(ids) {
  const snapshot = await db.removeImages(ids);
  if (!snapshot.images.length) return null;
  const removed = new Set(snapshot.images.map((image) => image.id));
  state.books = state.books.map((book) => snapshot.updated.get(book.id) || book);
  state.images = state.images.filter((image) => !removed.has(image.id));
  removed.forEach((id) => {
    revokeThumb(id);
    state.selected.delete(id);
    state.batchSelected.delete(id);
  });
  return snapshot;
}

async function undoImageRemoval(snapshot) {
  const candidates = snapshot.images.filter((image) => !imageById(image.id) && bookById(image.bookId));
  if (!candidates.length) return false;
  const candidateIds = new Set(candidates.map((image) => image.id));
  const originals = snapshot.originals.filter((original) => candidateIds.has(original.id));
  const covers = new Map();
  for (const image of candidates) {
    const book = bookById(image.bookId);
    const before = snapshot.booksBefore.get(book.id);
    if (!covers.has(book.id)) covers.set(book.id, book.coverId || image.id);
    if (before?.coverId === image.id && book.coverId === snapshot.updated.get(book.id).coverId) {
      covers.set(book.id, image.id);
    }
  }
  const updated = await db.addImages(candidates, originals, { covers });
  state.books = state.books.map((book) => updated.get(book.id) || book);
  state.images.push(...candidates);
  return true;
}

function showUndoToast(snapshot, message) {
  showToast(message, {
    actionLabel: '撤销',
    duration: 6500,
    onAction: async () => {
      try {
        const restored = await undoImageRemoval(snapshot);
        if (!restored) {
          showToast('攻略册已不存在，无法撤销');
          return;
        }
        if (state.viewer) {
          state.viewerDirty = true;
        } else if (state.view === 'book' && state.bookId) {
          render({ animate: false });
        } else {
          render({ animate: false });
        }
        showToast('已撤销删除');
      } catch (error) {
        console.error(error);
        showToast('撤销没有完成，请再试一次');
      }
    },
  });
}

/* --------------------------------------------------------------------------
   Post-page selection + deletion
   -------------------------------------------------------------------------- */

function enterPostSelectMode() {
  const ctx = getPostState();
  if (!ctx || !ctx.images.length) return;
  state.selectMode = true;
  state.selected.clear();
  render({ animate: false });
  haptic();
}

function exitPostSelectMode() {
  if (!state.selectMode) return;
  state.selectMode = false;
  state.selected.clear();
  render({ animate: false });
}

function togglePostSelection(id) {
  if (!state.selectMode || !imageById(id)) return;
  if (state.selected.has(id)) state.selected.delete(id);
  else state.selected.add(id);
  syncPostView();
  const escaped = window.CSS && typeof window.CSS.escape === 'function' ? window.CSS.escape(id) : id;
  const slide = document.querySelector(`.post-slide[data-id="${escaped}"]`);
  const check = slide ? slide.querySelector('.post-slide__check') : null;
  if (check && state.selected.has(id) && !effectiveReduceMotion()) {
    check.animate([
      { transform: 'scale(.72)' },
      { transform: 'scale(1.16)' },
      { transform: 'scale(1)' },
    ], { duration: 240, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' });
  }
  haptic();
}

function selectAllPostImages() {
  if (!state.selectMode) return;
  const images = bookImages(state.bookId);
  if (!images.length) return;
  if (state.selected.size === images.length) state.selected.clear();
  else images.forEach((image) => state.selected.add(image.id));
  syncPostView();
  haptic();
}

async function deletePostImage(imageId) {
  const before = bookImages(state.bookId);
  const removedAt = before.findIndex((image) => image.id === imageId);
  if (removedAt < 0) return;
  try {
    const snapshot = await removeImageBatch([imageId]);
    if (!snapshot) return;
    if (removedAt < state.postIndex) state.postIndex -= 1;
    const remaining = bookImages(state.bookId);
    state.postIndex = clamp(state.postIndex, 0, Math.max(0, remaining.length - 1));
    render({ animate: false });
    showUndoToast(snapshot, `已删除「${snapshot.images[0] ? snapshot.images[0].name : '攻略图'}」`);
  } catch (error) {
    console.error(error);
    showToast('删除没有完成，请再试一次');
  }
}

async function deletePostSelectionBatch() {
  const ids = [...state.selected];
  if (!ids.length) return;
  const before = bookImages(state.bookId);
  const removedBeforeCurrent = before
    .slice(0, state.postIndex)
    .filter((image) => ids.includes(image.id)).length;
  try {
    const snapshot = await removeImageBatch(ids);
    if (!snapshot) return;
    const remaining = bookImages(state.bookId);
    state.postIndex = clamp(state.postIndex - removedBeforeCurrent, 0, Math.max(0, remaining.length - 1));
    state.selected.clear();
    state.selectMode = false;
    render({ animate: false });
    showUndoToast(snapshot, `已删除 ${snapshot.images.length} 张攻略图`);
    haptic();
  } catch (error) {
    console.error(error);
    state.selected.clear();
    state.selectMode = false;
    render({ animate: false });
    showToast('删除没有完成，请再试一次');
  }
}

/* --------------------------------------------------------------------------
   Image decoding, thumbnails, sample library, import
   -------------------------------------------------------------------------- */

async function decodeImageBlob(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release() { try { bitmap.close(); } catch (error) { /* noop */ } },
      };
    } catch (error) {
      // Fall through to an <img> decode for WebViews that can display but not bitmap-decode a format.
    }
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = objectUrl;
    if (typeof img.decode === 'function') await img.decode();
    else await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; });
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('图片没有有效尺寸');
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      release() { URL.revokeObjectURL(objectUrl); },
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function makeThumbnail(decoded, maxSide = 720) {
  const scale = Math.min(1, maxSide / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建缩略图画布');
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(decoded.source, 0, 0, width, height);
  const thumbnail = await new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, 'image/jpeg', 0.84);
    } catch (error) {
      resolve(null);
    }
  });
  canvas.width = 1;
  canvas.height = 1;
  if (!thumbnail) throw new Error('缩略图生成失败');
  return thumbnail;
}

function uniqueImageName(baseName, taken) {
  if (!taken.has(baseName)) {
    taken.add(baseName);
    return baseName;
  }
  for (let number = 2; number < 1000; number += 1) {
    const suffix = ` ${number}`;
    const candidate = `${baseName.slice(0, 60 - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) {
      taken.add(candidate);
      return candidate;
    }
  }
  return `${baseName.slice(0, 54)} ${Date.now().toString(36)}`;
}

async function seedDemoBooks() {
  const manifestResponse = await fetch('./assets/demo/manifest.json', { cache: 'no-cache' });
  if (!manifestResponse.ok) throw new Error('示例数据清单不可用');
  const manifest = await manifestResponse.json();
  const now = Date.now();
  const newBooks = [];
  const newImages = [];
  const newOriginals = [];
  for (const book of manifest.books || []) {
    if (bookById(book.id)) continue;
    const rawImages = (manifest.images || [])
      .filter((image) => image.bookId === book.id)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    if (!rawImages.length) continue;
    const bookImagesNew = [];
    for (const entry of rawImages) {
      if (imageById(entry.id)) continue;
      const response = await fetch(`./assets/demo/${encodeURIComponent(entry.file)}`);
      if (!response.ok) throw new Error(`示例图片 ${entry.file} 不可用`);
      const blob = await response.blob();
      const decoded = await decodeImageBlob(blob);
      try {
        const thumb = await makeThumbnail(decoded, 720);
        const ageHours = Number(entry.ageHours);
        const fallbackTime = now - ((Number(book.ageDays) || 0) * 24 * 60 * 60 * 1000) - bookImagesNew.length * 3600000;
        const timestamp = Number.isFinite(ageHours) && ageHours > 0 ? now - ageHours * 3600000 : fallbackTime;
        const meta = {
          id: entry.id,
          bookId: book.id,
          name: entry.name || `示例攻略图 ${bookImagesNew.length + 1}`,
          note: entry.note || '',
          width: decoded.width,
          height: decoded.height,
          mime: blob.type || 'image/jpeg',
          size: blob.size,
          createdAt: timestamp,
          updatedAt: timestamp,
          order: bookImagesNew.length + 1,
          isDemo: true,
          thumb,
        };
        bookImagesNew.push(meta);
        newOriginals.push({ id: meta.id, blob });
      } finally {
        decoded.release();
      }
    }
    if (!bookImagesNew.length) continue;
    const createdAt = Math.min(...bookImagesNew.map((image) => image.createdAt)) - 3600000;
    const updatedAt = Math.max(...bookImagesNew.map((image) => image.updatedAt));
    newBooks.push({
      id: book.id,
      title: book.title || '示例攻略册',
      color: safeColor(book.color),
      coverId: bookImagesNew[0].id,
      createdAt,
      updatedAt,
      isDemo: true,
    });
    newImages.push(...bookImagesNew);
  }
  if (!newBooks.length) return 0;
  await db.addImages(newImages, newOriginals, { newBooks });
  state.books.push(...newBooks);
  state.images.push(...newImages);
  return newBooks.length;
}

async function seedDemoFromUI() {
  if (state.importing || state.seedingDemo) return;
  state.seedingDemo = true;
  try {
    const added = await seedDemoBooks();
    if (!added) {
      showToast('示例已在书架中');
      return;
    }
    haptic();
    if (state.view === 'settings') {
      render({ animate: false });
    } else {
      render({ animate: true });
      screen.parentElement.scrollTop = 0;
    }
    showToast(`已载入 ${added} 本示例攻略册`);
  } catch (error) {
    console.error(error);
    showToast('示例载入失败');
  } finally {
    state.seedingDemo = false;
  }
}

function askRemoveDemo() {
  const demoIds = state.books.filter((book) => book.isDemo).map((book) => book.id);
  const replacements = new Map(demoIds.map((id) => [id, uid('book')]));
  const demoImages = state.images.filter((image) => replacements.has(image.bookId) && image.isDemo);
  openConfirm({
    title: '移除示例？',
    body: `将移除 ${demoImages.length} 张示例图片。你导入的图片会留在原册中，该册将转为普通攻略册。`,
    confirmLabel: '移除',
    onConfirm: async () => {
      const { savedBooks, savedImages } = await db.removeDemoBooks(replacements);
      demoImages.forEach((image) => revokeThumb(image.id));
      state.books = state.books.filter((book) => !replacements.has(book.id)).concat(savedBooks);
      state.images = state.images.filter((image) => !replacements.has(image.bookId)).concat(savedImages);
      render({ animate: false });
      showToast('已移除示例');
    },
  });
}

function askClearAll() {
  const bookCount = state.books.length;
  const imageCount = state.images.length;
  openConfirm({
    title: '清空全部数据？',
    body: `本机的 ${bookCount} 本攻略册、${imageCount} 张图片会被删除，无法撤销。`,
    confirmLabel: '清空',
    onConfirm: async () => {
      await db.clearAllData();
      clearThumbCache();
      state.books = [];
      state.images = [];
      state.selectMode = false;
      state.selected.clear();
      state.allFilter = 'all';
      state.allQuery = '';
      state.postIndex = 0;
      state.justAdded.clear();
      state.view = 'home';
      state.bookId = null;
      history.replaceState({ shilue: true, view: 'home', bookId: null }, '', '#/home');
      render({ animate: true });
      screen.parentElement.scrollTop = 0;
      showToast('已清空');
    },
  });
}

function openImportProgress(total) {
  return openLayer({
    kind: 'sheet',
    ariaLabel: '正在保存图片',
    dismissible: false,
    html: `<section class="sheet sheet--progress">
      <div class="sheet__head">
        <div class="sheet__handle" aria-hidden="true"></div>
        <h2>正在保存</h2>
        <p class="sheet__sub" id="import-progress-label">${total} 张图片</p>
      </div>
      <div class="import-progress" id="import-progress" role="progressbar" aria-label="导入进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="import-progress-bar"></span></div>
    </section>`,
  });
}

function updateImportProgress(layer, processed, total, detail = '') {
  if (!layer || layer.closing) return;
  const progress = clamp(processed / Math.max(1, total), 0, 1);
  const bar = layer.dialog.querySelector('#import-progress-bar');
  const label = layer.dialog.querySelector('#import-progress-label');
  const meter = layer.dialog.querySelector('#import-progress');
  if (bar) bar.style.transform = `scaleX(${progress.toFixed(3)})`;
  if (meter) meter.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
  if (label) label.textContent = detail || `${Math.min(total, processed + 1)} / ${total}`;
}

function releaseImportBatch(batch) {
  if (!batch) return;
  try { window.ShilueNative.finishImport(batch, ''); } catch { /* no deletion requested */ }
}

// Re-read each committed copy rather than hashing the temporary picker file.
// The native side only accepts indexes into this exact, single-use selection.
async function confirmSourceRemoval(batch, metas, indexes, hint) {
  const saved = [];
  for (let i = 0; i < metas.length; i++) {
    const meta = metas[i];
    hint.textContent = `核对已保存的副本 · ${i + 1} / ${metas.length}`;
    const blob = await db.getOriginal(meta.id);
    if (!blob || !blob.size || blob.size !== meta.size) throw new Error('原图副本不可用');
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
    saved.push([indexes[i], hash]);
  }
  hint.textContent = '正在核对相册原图，请稍候…';
  return new Promise((resolve, reject) => {
    window.__importResult = (id, deleted) => {
      if (String(id) !== batch) return;
      delete window.__importResult;
      resolve(deleted);
    };
    try {
      window.ShilueNative.finishImport(batch, JSON.stringify(saved));
    } catch (error) {
      delete window.__importResult;
      reject(error);
    }
  });
}

async function startImport(files, bookId) {
  const book = bookById(bookId);
  if (!book || state.importing) return;
  let batch = String(window.ShilueNative?.importBatch?.() || '');
  const candidates = files.map((file, index) => ({ file, index })).filter(item => isProbablyImage(item.file));
  if (!candidates.length) {
    releaseImportBatch(batch);
    showToast('没有可导入的图片');
    return;
  }
  let skipped = files.length - candidates.length;
  const firstBefore = bookImages(bookId);
  const hadImages = firstBefore.length > 0;
  const validCoverBefore = hadImages && firstBefore.some((image) => image.id === book.coverId);
  state.importing = true;
  let progressLayer = null;
  const nextOrder = firstBefore.length ? firstBefore[firstBefore.length - 1].order + 1 : 1;
  let storageError = false;
  try {
    progressLayer = openImportProgress(candidates.length);
    progressLayer.beforeClose = () => !state.importing;
    await nextFrame();
    const accepted = [];
    const sourceIndexes = [];
    const takenNames = new Set(firstBefore.map((image) => image.name));
    const baseTime = Date.now();
    for (let index = 0; index < candidates.length; index += 1) {
      const { file, index: sourceIndex } = candidates[index];
      updateImportProgress(progressLayer, index, candidates.length, `${index + 1} / ${candidates.length} · ${file.name || '图片'}`);
      if (!file || !file.size || file.size > MAX_IMPORT_BYTES) {
        skipped += 1;
        updateImportProgress(progressLayer, index + 1, candidates.length);
        continue;
      }
      let decoded = null;
      try {
        const mime = file.type || (/\.png$/i.test(file.name || '') ? 'image/png' : 'image/jpeg');
        // Persist a self-contained Blob copied from the picked bytes. Keeping the
        // picker's File handle can leave IndexedDB pointing at a temporary cache
        // file that disappears after the app restarts.
        const originalBlob = new Blob([await file.arrayBuffer()], { type: mime });
        decoded = await decodeImageBlob(originalBlob);
        const thumb = await makeThumbnail(decoded, 720);
        const baseName = defaultImageName(file.name || '', firstBefore.length + accepted.length + 1);
        const name = uniqueImageName(baseName, takenNames);
        const timestamp = baseTime + accepted.length;
        const meta = {
          id: uid('img'),
          bookId,
          name,
          note: '',
          width: decoded.width,
          height: decoded.height,
          mime,
          size: file.size,
          createdAt: timestamp,
          updatedAt: timestamp,
          order: nextOrder + accepted.length,
          isDemo: false,
          thumb,
        };
        const coverId = validCoverBefore ? book.coverId : firstBefore[0]?.id || accepted[0]?.id || meta.id;
        try {
          const updated = await db.addImages([meta], [{ id: meta.id, blob: originalBlob }], {
            covers: new Map([[bookId, coverId]]),
          });
          state.books = state.books.map((item) => updated.get(item.id) || item);
          state.images.push(meta);
        } catch (error) {
          storageError = true;
          skipped += candidates.length - index;
          break;
        }
        accepted.push(meta);
        sourceIndexes.push(sourceIndex);
      } catch (error) {
        skipped += 1;
      } finally {
        if (decoded) decoded.release();
      }
      updateImportProgress(progressLayer, index + 1, candidates.length);
    }
    if (!accepted.length) {
      state.importing = false;
      await closeLayer(progressLayer);
      progressLayer = null;
      showToast(storageError ? '保存失败，请检查本机剩余空间' : '图片读取失败');
      return;
    }
    state.importing = false;
    await closeLayer(progressLayer);
    progressLayer = null;
    openImportNaming(accepted, skipped, batch, sourceIndexes);
    batch = '';
    if (storageError) showToast('部分图片未保存，请检查本机剩余空间');
  } catch (error) {
    console.error(error);
    state.importing = false;
    if (progressLayer) {
      try { await closeLayer(progressLayer); } catch (closeError) { /* noop */ }
    }
    showToast('导入失败，请重试');
  } finally {
    releaseImportBatch(batch);
  }
}

function openImportNaming(metas, skippedCount, batch, sourceIndexes) {
  if (!metas.length) return;
  const ids = new Set(metas.map((meta) => meta.id));
  const canRemove = Boolean(batch && window.ShilueNative?.finishImport);
  let remove = canRemove && state.deleteSources;
  let cleanupMessage = '';
  const layer = openLayer({
    kind: 'sheet',
    ariaLabel: '命名图片',
    className: 'layer--tall-sheet',
    html: `<section class="sheet sheet--tall">
      <div class="sheet__head" data-sheet-grab>
        <div class="sheet__handle" aria-hidden="true"></div>
        <h2 tabindex="-1" autofocus>已保存</h2>
        <p class="sheet__sub">${metas.length} 张攻略图${skippedCount ? ` · 跳过 ${skippedCount} 个文件` : ''}</p>
      </div>
      <form class="import-form" id="import-names-form" novalidate>
        <div class="import-list">
          ${metas.map((meta, index) => `<label class="import-row">
            <span class="import-row__index">${String(index + 1).padStart(2, '0')}</span>
            <img class="import-row__thumb" src="${thumbUrl(meta)}" alt="" draggable="false">
            <span class="import-row__field"><input class="input input--compact" type="text" maxlength="60" value="${esc(meta.name)}" data-import-name="${esc(meta.id)}" autocomplete="off" enterkeyhint="done" aria-label="第 ${index + 1} 张图片的名称"></span>
          </label>`).join('')}
        </div>
        <button type="button" class="import-cleanup" id="delete-sources" role="checkbox"
          aria-checked="${remove}" aria-labelledby="cleanup-title" aria-describedby="cleanup-note" ${canRemove ? '' : 'disabled'}>
          <span class="import-cleanup__box" aria-hidden="true">${icon('check')}</span>
          <span><span id="cleanup-title">删除相册中的原图</span><small id="cleanup-note">${canRemove ? '点「完成」后确认，删除后可能无法恢复' : '此来源仅支持导入，原图会保留'}</small></span>
        </button>
        <div class="sheet__actions import-actions">
          <span class="form-hint" id="import-form-hint" role="alert"></span>
          <button type="button" class="btn btn--soft" data-layer-close>跳过</button>
          <button type="submit" class="btn btn--primary" id="import-save-names"><span>完成</span>${icon('check')}</button>
        </div>
      </form>
    </section>`,
    onClosed() {
      releaseImportBatch(batch);
      state.justAdded = new Set(ids);
      if (state.view === 'book' && state.bookId) {
        const firstIndex = bookImages(state.bookId).findIndex((image) => ids.has(image.id));
        state.postIndex = Math.max(0, firstIndex);
        render({ animate: false });
      }
      window.setTimeout(() => {
        ids.forEach((id) => state.justAdded.delete(id));
      }, 1500);
      if (state.view === 'book' && state.bookId) {
        const count = metas.length;
        const summary = skippedCount ? `已添加 ${count} 张，跳过 ${skippedCount} 个文件` : `已添加 ${count} 张攻略图`;
        showToast(cleanupMessage || summary);
      }
    },
    setup(dialog, currentLayer) {
      const form = dialog.querySelector('#import-names-form');
      const submit = dialog.querySelector('#import-save-names');
      const checkbox = form.querySelector('#delete-sources');
      const hint = form.querySelector('#import-form-hint');
      currentLayer.beforeClose = () => !submit.disabled;
      // Keep the keyboard from moving the sheet between touch-down and click.
      checkbox.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'touch' && document.activeElement?.matches('[data-import-name]')) {
          event.preventDefault();
        }
      });
      checkbox.addEventListener('click', () => {
        if (!canRemove || layer.closing || submit.disabled) return;
        remove = !remove;
        checkbox.setAttribute('aria-checked', String(remove));
        haptic();
      });
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (submit.disabled || layer.closing) return;
        for (const control of form.elements) control.disabled = true;
        const patches = [];
        dialog.querySelectorAll('[data-import-name]').forEach((input) => {
          const id = input.dataset.importName;
          const original = metas.find((meta) => meta.id === id);
          const name = input.value.replace(/\s+/g, ' ').trim() || (original ? original.name : '攻略图');
          patches.push({ id, name, updatedAt: Date.now() });
        });
        try {
          await db.patchImages(patches);
          const byId = new Map(patches.map((patch) => [patch.id, patch]));
          state.images = state.images.map((image) => (byId.has(image.id) ? { ...image, ...byId.get(image.id) } : image));
        } catch (failure) {
          console.error(failure);
          for (const control of form.elements) control.disabled = false;
          checkbox.disabled = !canRemove;
          hint.textContent = '保存失败，请重试';
          return;
        }
        if (remove) {
          try {
            const deleted = await confirmSourceRemoval(batch, metas, sourceIndexes, hint);
            batch = '';
            cleanupMessage = deleted < 0 ? '已导入，原图已保留'
              : deleted === 0 ? '已导入，原图已变化或无权删除，已保留原图'
              : deleted < metas.length ? `删除了 ${deleted} 张原图，其余 ${metas.length - deleted} 张已保留`
              : `已导入 ${metas.length} 张，删除了 ${deleted} 张相册原图`;
          } catch {
            cleanupMessage = '已导入，无法核对副本，已保留原图';
          }
        }
        haptic();
        layer.beforeClose = null;
        await closeLayer(layer);
      });
    },
  });
  return layer;
}

/* --------------------------------------------------------------------------
   Search — across guide books, image names, notes and links
   -------------------------------------------------------------------------- */

function searchResultsFor(query) {
  const q = normalizeText(query);
  if (!q) return { books: [], images: [] };
  const books = sortedBooks().filter((book) => normalizeText(book.title).includes(q));
  const images = [...state.images]
    .sort((a, b) => b.createdAt - a.createdAt)
    .filter((image) => {
      const book = bookById(image.bookId);
      return normalizeText(image.name).includes(q)
        || normalizeText(image.note).includes(q)
        || normalizeText(book && book.title).includes(q);
    });
  return { books, images };
}

function searchSuggestionsHTML() {
  const books = sortedBooks();
  return `<div class="search-empty">
    <span class="search-empty__mark">${icon('search')}</span>
    <h2>想翻哪一页？</h2>
    ${books.length ? `<div class="search-suggest"><span class="search-suggest__label">攻略册</span><div class="search-chips">${books.map((book) => `<button type="button" class="search-chip" data-search-suggestion="${esc(book.title)}"><span class="dot" style="background:${safeColor(book.color)}"></span>${esc(book.title)}</button>`).join('')}</div></div>` : ''}
    ${state.images.length ? `<button type="button" class="btn btn--soft btn--block" data-search-suggestion="">${icon('images')} 查看全部 ${state.images.length} 张攻略图</button>` : ''}
  </div>`;
}

function searchResultsHTML(query) {
  const { books, images } = searchResultsFor(query);
  if (!books.length && !images.length) {
    return `<div class="search-noresult">
      <span class="search-empty__mark">${icon('search')}</span>
      <h2>没找到「${esc(query.trim())}」</h2>
    </div>`;
  }
  return `<div class="search-summary"><strong>${images.length}</strong> 张攻略图${books.length ? ` · <strong>${books.length}</strong> 本攻略册` : ''}</div>
    ${books.length ? `<section class="search-section" aria-label="匹配的攻略册">
      <p class="search-section__title">攻略册</p>
      <div class="search-book-list">
        ${books.map((book) => {
          const imagesInBook = bookImages(book.id);
          const cover = resolveCover(book);
          return `<button type="button" class="search-book" data-search-book="${esc(book.id)}">
            <span class="search-book__cover" ${safeColorStyle(book.color)}>${cover ? `<img src="${thumbUrl(cover)}" alt="" loading="lazy" decoding="async">` : generatedCoverHTML(book)}</span>
            <span class="search-book__text"><strong>${esc(book.title)}</strong><small>${imagesInBook.length} 张</small></span>
            ${icon('chevron-right', 'search-book__arrow')}
          </button>`;
        }).join('')}
      </div>
    </section>` : ''}
    ${images.length ? `<section class="search-section" aria-label="匹配的攻略图">
      <p class="search-section__title">攻略图</p>
      <div class="masonry masonry--search" id="search-image-grid">${masonryHTML(images, 'search')}</div>
    </section>` : ''}`;
}

function openSearch() {
  state.searchQuery = '';
  const layer = openLayer({
    kind: 'search',
    ariaLabel: '搜索攻略',
    html: `<section class="search-surface">
      <header class="search-top">
        <button type="button" class="icon-btn" data-layer-close aria-label="关闭搜索">${icon('arrow-left')}</button>
        <label class="search-input" for="search-input">
          ${icon('search')}
          <input id="search-input" type="search" inputmode="search" enterkeyhint="search" placeholder="攻略册名称、图片名或备注…" autocomplete="off" spellcheck="false" aria-label="搜索攻略">
          <button type="button" class="search-clear" id="search-clear" aria-label="清空搜索关键词" hidden>${icon('x')}</button>
        </label>
      </header>
      <div id="search-results" class="search-results" aria-live="polite"></div>
    </section>`,
    setup(dialog, currentLayer) {
      const input = dialog.querySelector('#search-input');
      const clear = dialog.querySelector('#search-clear');
      const results = dialog.querySelector('#search-results');
      const paint = (value) => {
        state.searchQuery = value;
        clear.hidden = !value;
        results.innerHTML = value.trim() ? searchResultsHTML(value) : searchSuggestionsHTML();
        results.scrollTop = 0;
      };
      paint('');
      input.addEventListener('input', () => paint(input.value));
      clear.addEventListener('click', () => {
        input.value = '';
        paint('');
        input.focus({ preventScroll: true });
      });
      results.addEventListener('click', async (event) => {
        const suggestion = event.target.closest('[data-search-suggestion]');
        if (suggestion) {
          const value = suggestion.dataset.searchSuggestion || '';
          if (!value) {
            await closeLayer(currentLayer);
            navigate('images');
            return;
          }
          input.value = value;
          paint(value);
          input.focus({ preventScroll: true });
          return;
        }
        const bookButton = event.target.closest('[data-search-book]');
        if (bookButton) {
          const bookId = bookButton.dataset.searchBook;
          await closeLayer(currentLayer);
          navigate('book', { bookId });
          return;
        }
        const imageButton = event.target.closest('.shot-card__main');
        if (imageButton) {
          const image = imageById(imageButton.dataset.id);
          if (!image) return;
          const index = bookImages(image.bookId).findIndex((item) => item.id === image.id);
          await closeLayer(currentLayer);
          navigate('book', { bookId: image.bookId, postIndex: Math.max(0, index) });
        }
      });
      window.setTimeout(() => {
        if (!input.isConnected || currentLayer.closing) return;
        input.focus({ preventScroll: true });
      }, effectiveReduceMotion() ? 20 : 90);
    },
  });
  return layer;
}

/* --------------------------------------------------------------------------
   Reorder sheet — pointer drag follows the finger, neighbours make room.
   Up/down buttons provide the same result for keyboard and very long lists.
   -------------------------------------------------------------------------- */

function openReorder(bookId) {
  const book = bookById(bookId);
  const initial = bookImages(bookId);
  if (!book || initial.length < 2) return;
  let items = initial.map((image) => ({ ...image }));
  let changed = false;
  let drag = null;
  let persistChain = Promise.resolve();
  let layerRef = null;
  const layer = openLayer({
    kind: 'sheet',
    ariaLabel: '调整图片顺序',
    className: 'layer--tall-sheet',
    html: `<section class="sheet sheet--tall">
      <div class="sheet__head" data-sheet-grab>
        <div class="sheet__handle" aria-hidden="true"></div>
        <h2>调整顺序</h2>
      </div>
      <ol class="reorder-list" id="reorder-list" aria-label="攻略图顺序"></ol>
      <div class="reorder-foot">
        <span class="reorder-foot__hint">拖动排序</span>
        <button type="button" class="btn btn--primary" data-layer-close><span>完成</span>${icon('check')}</button>
      </div>
    </section>`,
    setup(dialog, currentLayer) {
      layerRef = currentLayer;
      const list = dialog.querySelector('#reorder-list');
      const abortController = new AbortController();
      const signal = abortController.signal;
      const rowsHTML = () => items.map((item, index) => {
        const image = typeof item.thumb !== 'undefined' ? item : imageById(item.id);
        return `<li class="reorder-item" data-reorder-id="${esc(item.id)}">
          <span class="reorder-item__num">${String(index + 1).padStart(2, '0')}</span>
          <img class="reorder-item__thumb" src="${thumbUrl(image || item)}" alt="" draggable="false">
          <span class="reorder-item__name">${esc(item.name)}</span>
          <span class="reorder-item__tools">
            <button type="button" class="reorder-mini" data-reorder-move="-1" aria-label="上移「${esc(item.name)}」" ${index === 0 ? 'disabled' : ''}>${icon('arrow-up')}</button>
            <button type="button" class="reorder-mini" data-reorder-move="1" aria-label="下移「${esc(item.name)}」" ${index === items.length - 1 ? 'disabled' : ''}>${icon('arrow-down')}</button>
            <button type="button" class="reorder-grip" data-reorder-handle aria-label="按住拖动「${esc(item.name)}」">${icon('grip')}</button>
          </span>
        </li>`;
      }).join('');
      const renderRows = () => {
        list.innerHTML = rowsHTML();
      };
      const updateLocalOrder = (ids, updatedAt) => {
        const orderMap = new Map(ids.map((id, index) => [id, index]));
        state.images = state.images.map((image) => (orderMap.has(image.id) ? { ...image, order: orderMap.get(image.id), updatedAt } : image));
        state.books = state.books.map((entry) => (entry.id === bookId ? { ...entry, updatedAt } : entry));
      };
      const persistOrder = () => {
        const ids = items.map((item) => item.id);
        const updatedAt = Date.now();
        updateLocalOrder(ids, updatedAt);
        persistChain = persistChain
          .then(() => db.replaceImageOrders(bookId, ids, updatedAt))
          .catch((error) => {
            console.error(error);
            showToast('顺序保存失败');
          });
        return persistChain;
      };
      const cleanupTransforms = () => {
        Array.from(list.children).forEach((row) => {
          row.style.transform = '';
          row.classList.remove('is-drag-source');
        });
      };
      const cleanupDrag = () => {
        if (!drag) return;
        const current = drag;
        drag = null;
        try { current.handle.releasePointerCapture(current.pointerId); } catch (error) { /* noop */ }
        if (current.ghost && current.ghost.isConnected) current.ghost.remove();
        dialog.classList.remove('is-reordering');
        list.classList.remove('is-reordering');
        cleanupTransforms();
      };
      const finishDrag = (cancelled = false) => {
        if (!drag) return;
        const current = drag;
        const fromIndex = current.fromIndex;
        const targetIndex = current.targetIndex;
        cleanupDrag();
        if (!cancelled && targetIndex !== fromIndex) {
          const [moved] = items.splice(fromIndex, 1);
          items.splice(targetIndex, 0, moved);
          changed = true;
          renderRows();
          persistOrder();
          haptic();
          const row = list.querySelector(`[data-reorder-id="${CSS.escape(moved.id)}"]`);
          if (row) {
            const handle = row.querySelector('[data-reorder-handle]');
            if (handle) handle.focus({ preventScroll: true });
          }
        } else {
          renderRows();
        }
      };
      list.innerHTML = rowsHTML();
      list.addEventListener('click', (event) => {
        const button = event.target.closest('[data-reorder-move]');
        if (!button) return;
        const row = button.closest('.reorder-item');
        if (!row) return;
        const from = items.findIndex((item) => item.id === row.dataset.reorderId);
        const delta = Number(button.dataset.reorderMove);
        const to = clamp(from + delta, 0, items.length - 1);
        if (from === to || from < 0) return;
        const [moved] = items.splice(from, 1);
        items.splice(to, 0, moved);
        changed = true;
        renderRows();
        persistOrder();
        haptic();
        const nextRow = list.querySelector(`[data-reorder-id="${CSS.escape(moved.id)}"]`);
        const nextButton = nextRow ? nextRow.querySelector(`[data-reorder-move="${delta}"]`) : null;
        if (nextButton && !nextButton.disabled) nextButton.focus({ preventScroll: true });
        else if (nextRow) {
          const other = nextRow.querySelector(delta < 0 ? '[data-reorder-move="1"]:not(:disabled)' : '[data-reorder-move="-1"]:not(:disabled)');
          if (other) other.focus({ preventScroll: true });
        }
      });
      list.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        const handle = event.target.closest('[data-reorder-handle]');
        if (!handle) return;
        const row = handle.closest('.reorder-item');
        if (!row || drag) return;
        event.preventDefault();
        const rows = Array.from(list.children);
        const fromIndex = rows.indexOf(row);
        const rect = row.getBoundingClientRect();
        const ghost = row.cloneNode(true);
        ghost.classList.add('reorder-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${rect.height}px`;
        ghost.style.left = `${rect.left}px`;
        ghost.style.top = `${rect.top}px`;
        dialog.appendChild(ghost);
        row.classList.add('is-drag-source');
        list.classList.add('is-reordering');
        dialog.classList.add('is-reordering');
        drag = {
          pointerId: event.pointerId,
          handle,
          ghost,
          row,
          fromIndex,
          targetIndex: fromIndex,
          startY: event.clientY,
          startScroll: list.scrollTop,
        };
        try { handle.setPointerCapture(event.pointerId); } catch (error) { /* noop */ }
        try { ghost.animate([{ opacity: 0.7, transform: 'translate3d(0,0,0) scale(.985)' }, { opacity: 1, transform: 'translate3d(0,0,0) scale(1.018) rotate(.35deg)' }], { duration: 140, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }); } catch (error) { /* noop */ }
      });
      window.addEventListener('pointermove', (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        const listRect = list.getBoundingClientRect();
        if (event.clientY < listRect.top + 54) list.scrollTop -= 9;
        else if (event.clientY > listRect.bottom - 54) list.scrollTop += 9;
        const scrollDelta = list.scrollTop - drag.startScroll;
        const visualDy = event.clientY - drag.startY + scrollDelta;
        drag.ghost.style.transform = `translate3d(0, ${visualDy}px, 0) scale(1.018) rotate(.35deg)`;
        const rows = Array.from(list.children);
        const otherRows = rows.filter((row) => row !== drag.row);
        let target = 0;
        const listTop = listRect.top - list.scrollTop;
        otherRows.forEach((row) => {
          const center = listTop + row.offsetTop + row.offsetHeight / 2;
          if (event.clientY > center) target += 1;
        });
        target = clamp(target, 0, items.length - 1);
        const firstOther = otherRows[0];
        const step = firstOther
          ? Math.abs(firstOther.offsetTop - drag.row.offsetTop) || (drag.row.offsetHeight + 8)
          : drag.row.offsetHeight + 8;
        rows.forEach((row, index) => {
          if (row === drag.row) return;
          let shift = 0;
          if (drag.fromIndex < target && index > drag.fromIndex && index <= target) shift = -step;
          else if (target < drag.fromIndex && index >= target && index < drag.fromIndex) shift = step;
          row.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
        });
        drag.targetIndex = target;
      }, { signal, passive: false });
      window.addEventListener('pointerup', (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        finishDrag(false);
      }, { signal });
      window.addEventListener('pointercancel', (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        finishDrag(true);
      }, { signal });
      list.addEventListener('scroll', () => {
        if (!drag) return;
        const scrollDelta = list.scrollTop - drag.startScroll;
        drag.ghost.style.transform = `translate3d(0, ${(drag.lastClientY ?? drag.startY) - drag.startY + scrollDelta}px, 0) scale(1.018) rotate(.35deg)`;
      }, { signal });
      window.addEventListener('pointermove', (event) => {
        if (drag && event.pointerId === drag.pointerId) drag.lastClientY = event.clientY;
      }, { signal, passive: true });
      currentLayer.beforeClose = () => {
        if (drag) {
          finishDrag(true);
          return false;
        }
        return true;
      };
      currentLayer.abortController = abortController;
    },
    onClosed() {
      if (layerRef && layerRef.abortController) layerRef.abortController.abort();
      if (changed && state.view === 'book' && state.bookId === bookId) render({ animate: false });
    },
  });
  return layer;
}

/* --------------------------------------------------------------------------
   Full-screen viewer — zoom, pan, swipe, double-tap, shared element flight.
   -------------------------------------------------------------------------- */

function viewerSurfaceHTML(image, book, index, total) {
  return `<section class="viewer-surface" id="viewer-surface" tabindex="-1">
    <header class="viewer__top">
      <button type="button" class="viewer-btn" data-viewer="close" aria-label="关闭看图">${icon('x')}</button>
      <div class="viewer__heading">
        <h2 class="viewer__title" id="viewer-title"><span id="viewer-title-text">${esc(image.name)}</span></h2>
        <p class="viewer__sub"><span id="viewer-counter">${index + 1} / ${total}</span><span class="viewer__dot">·</span><span id="viewer-book">${esc(book.title)}</span></p>
      </div>
      <span class="viewer__spacer" aria-hidden="true"></span>
    </header>
    <div class="viewer__stage" id="viewer-stage" role="group" aria-label="图片查看区，可双指缩放，双击放大或还原，左右滑动切换，下滑关闭；轻点隐藏或显示界面，按 H 键也可切换">
      <div class="viewer__zoom" id="viewer-zoom"><img class="viewer__img" id="viewer-img" src="${thumbUrl(image)}" alt="${esc(image.name)}" draggable="false"></div>
      <button type="button" class="viewer__zoom-pill" id="viewer-zoom-pill" data-viewer="reset-zoom" aria-label="恢复原始缩放" hidden>${icon('zoom')}<span id="viewer-zoom-text">1.0×</span></button>
      <div class="viewer__hint" id="viewer-hint" aria-hidden="true">双击放大或还原 · 轻点隐藏界面</div>
      <div class="viewer__trash-target" id="viewer-trash-target" aria-hidden="true">${icon('trash')}</div>
    </div>
    <footer class="viewer__controls">
      <button type="button" class="viewer-nav" data-viewer="prev" id="viewer-prev" aria-label="上一张" ${index === 0 ? 'disabled' : ''}>${icon('chevron-left')}</button>
      <button type="button" class="viewer-edit-pill" data-viewer="edit">${icon('edit')}<span>编辑</span></button>
      <button type="button" class="viewer-nav" data-viewer="next" id="viewer-next" aria-label="下一张" ${index === total - 1 ? 'disabled' : ''}>${icon('chevron-right')}</button>
    </footer>
  </section>`;
}

function openViewer(imageId, ids = null) {
  if (state.viewer) return;
  const image = imageById(imageId);
  if (!image) return;
  const book = bookById(image.bookId);
  if (!book) return;
  let list = Array.isArray(ids) && ids.length ? ids.filter((id) => imageById(id)) : bookImages(image.bookId).map((item) => item.id);
  if (!list.includes(imageId)) list = [...list, imageId];
  const index = Math.max(0, list.indexOf(imageId));
  let viewerInstance = null;
  const layer = openLayer({
    kind: 'viewer',
    ariaLabel: `查看攻略图：${image.name}`,
    entrance: false,
    dismissible: true,
    html: viewerSurfaceHTML(image, book, index, list.length),
    setup(dialog, currentLayer) {
      viewerInstance = initViewerController(dialog, currentLayer, image, book, list, index);
    },
    onClosed() {
      const viewer = viewerInstance;
      if (!viewer) return;
      window.clearTimeout(viewer.hintTimer);
      window.clearTimeout(viewer.singleTapTimer);
      window.clearTimeout(viewer.transitionTimer);
      window.clearTimeout(viewer.upgradeTimer);
      if (viewer.upgradeIdle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(viewer.upgradeIdle);
      viewer.upgradeIdle = 0;
      if (viewer.abortController) viewer.abortController.abort();
      viewer.loadToken += 1;
      viewer.img.removeAttribute('src');
      if (viewer.originalUrl) URL.revokeObjectURL(viewer.originalUrl);
      viewer.originalUrl = null;
      if (state.viewer === viewer) state.viewer = null;
      const shouldRender = viewer.dirty || state.viewerDirty;
      state.viewerDirty = false;
      if (shouldRender) render({ animate: false });
    },
  });
  return layer;
}

function initViewerController(dialog, layer, image, book, ids, index) {
  const viewer = {
    layer,
    dialog,
    book,
    ids: [...ids],
    index,
    currentId: image.id,
    surface: dialog.querySelector('.viewer-surface'),
    stage: dialog.querySelector('#viewer-stage'),
    zoomLayer: dialog.querySelector('#viewer-zoom'),
    img: dialog.querySelector('#viewer-img'),
    titleEl: dialog.querySelector('#viewer-title-text'),
    counterEl: dialog.querySelector('#viewer-counter'),
    bookEl: dialog.querySelector('#viewer-book'),
    prevBtn: dialog.querySelector('#viewer-prev'),
    nextBtn: dialog.querySelector('#viewer-next'),
    hintEl: dialog.querySelector('#viewer-hint'),
    zoomPill: dialog.querySelector('#viewer-zoom-pill'),
    zoomText: dialog.querySelector('#viewer-zoom-text'),
    trashTarget: dialog.querySelector('#viewer-trash-target'),
    topChrome: dialog.querySelector('.viewer__top'),
    bottomChrome: dialog.querySelector('.viewer__controls'),
    backdrop: layer.backdrop,
    scale: 1,
    tx: 0,
    ty: 0,
    baseW: 0,
    baseH: 0,
    stageW: 0,
    stageH: 0,
    opening: true,
    closing: false,
    deleting: false,
    loadToken: 0,
    upgradeTimer: 0,
    upgradeIdle: 0,
    naturalWidth: Number(image.width) || 0,
    naturalHeight: Number(image.height) || 0,
    originalUrl: null,
    openAnim: null,
    flightEl: null,
    flightAnim: null,
    hintTimer: 0,
    singleTapTimer: 0,
    transitionTimer: 0,
    lastTap: null,
    pointers: new Map(),
    gesture: null,
    dirty: false,
    hintShown: false,
    chromeHidden: false,
    abortController: new AbortController(),
  };
  state.viewer = viewer;
  layer.beforeClose = () => !viewer.deleting;
  layer.customClose = () => animateViewerClose(viewer);
  bindViewerControls(viewer);
  attachViewerGestures(viewer);
  animateViewerOpen(viewer);
  return viewer;
}

function bindViewerControls(viewer) {
  const { dialog, layer } = viewer;
  dialog.addEventListener('click', (event) => {
    const control = event.target.closest('[data-viewer]');
    if (!control) return;
    const action = control.dataset.viewer;
    if (action === 'close') {
      closeLayer(layer);
    } else if (action === 'edit') {
      hideViewerHint(viewer);
      openShotInfo(viewer.currentId);
    } else if (action === 'prev') {
      if (viewer.index > 0) showViewerImage(viewer, viewer.index - 1, -1);
    } else if (action === 'next') {
      if (viewer.index < viewer.ids.length - 1) showViewerImage(viewer, viewer.index + 1, 1);
    } else if (action === 'reset-zoom') {
      resetViewerZoom(viewer, true);
    }
  });
  viewer.img.addEventListener('load', () => {
    if (viewer.closing) return;
    recalcViewerBase(viewer);
    applyViewerTransform(viewer, false);
  });
  viewer.img.addEventListener('error', () => {
    if (!viewer.closing) viewer.img.style.opacity = '1';
  });
  window.addEventListener('keydown', (event) => {
    if (layerTop() !== viewer.layer || viewer.deleting || viewer.closing) return;
    if (event.key === 'ArrowLeft') {
      if (viewer.index > 0) { event.preventDefault(); showViewerImage(viewer, viewer.index - 1, -1); }
    } else if (event.key === 'ArrowRight') {
      if (viewer.index < viewer.ids.length - 1) { event.preventDefault(); showViewerImage(viewer, viewer.index + 1, 1); }
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      const rect = viewer.stage.getBoundingClientRect();
      zoomViewerAtPoint(viewer, viewer.scale * 1.3, rect.left + rect.width / 2, rect.top + rect.height / 2, true);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      const rect = viewer.stage.getBoundingClientRect();
      zoomViewerAtPoint(viewer, viewer.scale / 1.3, rect.left + rect.width / 2, rect.top + rect.height / 2, true);
    } else if (event.key === '0') {
      event.preventDefault();
      resetViewerZoom(viewer, true);
    } else if (event.key === 'h' || event.key === 'H') {
      event.preventDefault();
      toggleViewerChrome(viewer);
    }
  }, { signal: viewer.abortController.signal });
}

function recalcViewerBase(viewer) {
  if (!viewer.stage) return;
  viewer.stageW = viewer.stage.clientWidth;
  viewer.stageH = viewer.stage.clientHeight;
  viewer.baseW = viewer.img.offsetWidth || viewer.img.naturalWidth || 1;
  viewer.baseH = viewer.img.offsetHeight || viewer.img.naturalHeight || 1;
}

function clampViewerPan(viewer, scale, tx, ty) {
  const maxX = Math.max(0, (viewer.baseW * scale - viewer.stageW) / 2);
  const maxY = Math.max(0, (viewer.baseH * scale - viewer.stageH) / 2);
  return { tx: clamp(tx, -maxX, maxX), ty: clamp(ty, -maxY, maxY) };
}

function updateViewerZoomPill(viewer) {
  if (!viewer.zoomPill) return;
  const zoomed = viewer.scale > 1.015;
  viewer.zoomPill.hidden = !zoomed;
  if (viewer.zoomText) viewer.zoomText.textContent = `${viewer.scale.toFixed(1)}×`;
}

function applyViewerTransform(viewer, animate = false, duration = 260) {
  viewer.zoomLayer.style.transition = animate && !effectiveReduceMotion() ? `transform ${duration}ms cubic-bezier(0.23, 1, 0.32, 1)` : 'none';
  viewer.zoomLayer.style.transform = `translate3d(${viewer.tx.toFixed(2)}px, ${viewer.ty.toFixed(2)}px, 0) scale(${viewer.scale.toFixed(4)})`;
  updateViewerZoomPill(viewer);
  if (animate && !effectiveReduceMotion()) {
    window.clearTimeout(viewer.transitionTimer);
    viewer.transitionTimer = window.setTimeout(() => {
      if (viewer.zoomLayer) viewer.zoomLayer.style.transition = 'none';
    }, duration + 30);
  }
}

function resetViewerZoom(viewer, animate = false) {
  viewer.scale = 1;
  viewer.tx = 0;
  viewer.ty = 0;
  applyViewerTransform(viewer, animate, 240);
}

function zoomViewerAtPoint(viewer, targetScale, clientX, clientY, animate = false) {
  const stageRect = viewer.stage.getBoundingClientRect();
  const centerX = stageRect.left + stageRect.width / 2;
  const centerY = stageRect.top + stageRect.height / 2;
  const px = clientX - centerX;
  const py = clientY - centerY;
  const qx = (px - viewer.tx) / viewer.scale;
  const qy = (py - viewer.ty) / viewer.scale;
  const nextScale = clamp(targetScale, 1, 5);
  let nextTx = px - nextScale * qx;
  let nextTy = py - nextScale * qy;
  const next = clampViewerPan(viewer, nextScale, nextTx, nextTy);
  viewer.scale = nextScale;
  viewer.tx = next.tx;
  viewer.ty = next.ty;
  applyViewerTransform(viewer, animate);
}

function hideViewerHint(viewer) {
  if (!viewer.hintEl) return;
  viewer.hintEl.classList.remove('is-visible');
  window.clearTimeout(viewer.hintTimer);
}

function showViewerHint(viewer) {
  if (!viewer || viewer.hintShown || viewer.closing || viewer.deleting) return;
  viewer.hintShown = true;
  if (!viewer.hintEl) return;
  viewer.hintEl.classList.add('is-visible');
  window.clearTimeout(viewer.hintTimer);
  viewer.hintTimer = window.setTimeout(() => hideViewerHint(viewer), 3200);
}

/**
 * A single tap toggles the immersive view (top/bottom gradient chrome).
 * A second tap within 300ms is a double-tap: zoom in from 1× to 2.45×, or
 * back to 1× if the image is already enlarged. The chrome toggle is delayed
 * by one short beat so a double-tap never flashes the controls.
 */
function handleViewerTap(viewer, event) {
  if (!viewer || viewer.closing || viewer.deleting) return;
  const now = performance.now();
  const last = viewer.lastTap;
  window.clearTimeout(viewer.singleTapTimer);
  viewer.singleTapTimer = 0;
  if (last && now - last.time <= 300 && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= 32) {
    viewer.lastTap = null;
    const targetScale = viewer.scale > 1.05 ? 1 : 2.45;
    zoomViewerAtPoint(viewer, targetScale, event.clientX, event.clientY, true);
    haptic();
    return;
  }
  viewer.lastTap = { time: now, x: event.clientX, y: event.clientY };
  viewer.singleTapTimer = window.setTimeout(() => {
    viewer.singleTapTimer = 0;
    viewer.lastTap = null;
    toggleViewerChrome(viewer);
  }, 320);
}

function toggleViewerChrome(viewer, forceHidden) {
  if (!viewer || viewer.closing || viewer.deleting) return;
  const hidden = typeof forceHidden === 'boolean' ? forceHidden : !viewer.chromeHidden;
  if (hidden === viewer.chromeHidden) return;
  viewer.chromeHidden = hidden;
  viewer.surface.classList.toggle('is-chrome-hidden', hidden);
  [viewer.topChrome, viewer.bottomChrome, viewer.zoomPill].forEach((element) => {
    if (!element) return;
    element.toggleAttribute('inert', hidden);
    if (hidden) element.setAttribute('aria-hidden', 'true');
    else element.removeAttribute('aria-hidden');
  });
  if (hidden) hideViewerHint(viewer);
  viewer.hintShown = true;
  // Chrome is only an overlay. The picture keeps the exact same layout box
  // while the bars leave, so nothing bumps or enlarges during immersion.
}

function cancelViewerUpgrade(viewer) {
  window.clearTimeout(viewer.upgradeTimer);
  viewer.upgradeTimer = 0;
  if (viewer.upgradeIdle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(viewer.upgradeIdle);
  viewer.upgradeIdle = 0;
  viewer.loadToken += 1;
}

function scheduleViewerUpgrade(viewer, delay = 140) {
  window.clearTimeout(viewer.upgradeTimer);
  viewer.upgradeTimer = window.setTimeout(() => {
    viewer.upgradeTimer = 0;
    const run = () => {
      viewer.upgradeIdle = 0;
      if (viewer.closing || viewer.deleting || viewer.opening || !viewer.img.isConnected) return;
      // Zooming, panning or another swipe is more important than swapping in
      // the larger source. Yield and try again once the gesture settles.
      if (viewer.gesture || viewer.scale > 1.015) {
        scheduleViewerUpgrade(viewer, 360);
        return;
      }
      loadViewerOriginal(viewer);
    };
    if (typeof window.requestIdleCallback === 'function') {
      viewer.upgradeIdle = window.requestIdleCallback(run, { timeout: 900 });
    } else {
      run();
    }
  }, delay);
}

async function animateViewerOpen(viewer) {
  viewer.opening = true;
  viewer.img.style.opacity = '0';
  viewer.img.style.transform = 'none';
  const reduce = effectiveReduceMotion();
  if (!reduce) {
    try {
      // Uniform zoom only: both axes share the same scale factor, so the photo
      // can never be stretched while the viewer enters.
      viewer.openAnim = viewer.surface.animate([
        { opacity: 0, transform: 'scale(0.975)' },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      if (viewer.backdrop) viewer.backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    } catch (error) { /* noop */ }
  }
  try {
    if (typeof viewer.img.decode === 'function') await viewer.img.decode();
  } catch (error) { /* error listener keeps the frame usable */ }
  if (viewer.closing || !viewer.layer.dialog.open) return;
  recalcViewerBase(viewer);
  viewer.img.style.opacity = '1';
  if (!reduce) {
    try {
      viewer.img.animate([
        { opacity: 0, transform: 'scale(0.94)' },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    } catch (error) { /* noop */ }
  }
  viewer.opening = false;
  if (!readBoolean('shilue:viewerHintSeen')) {
    showViewerHint(viewer);
    writePreference('shilue:viewerHintSeen', 'true');
  }
  scheduleViewerUpgrade(viewer, reduce ? 80 : 220);
}

async function loadViewerOriginal(viewer) {
  const token = ++viewer.loadToken;
  const id = viewer.currentId;
  let objectUrl = '';
  try {
    const blob = await db.getOriginal(id);
    if (!blob) throw new Error('原图不存在');
    if (token !== viewer.loadToken || viewer.closing || viewer.deleting || viewer.opening || !viewer.img.isConnected) return;
    // Blob URLs avoid the FileReader/base64 copy and its extra memory spike.
    objectUrl = URL.createObjectURL(blob);
    const probe = new Image();
    probe.decoding = 'async';
    probe.src = objectUrl;
    if (typeof probe.decode === 'function') await probe.decode();
    else await new Promise((resolve, reject) => { probe.onload = resolve; probe.onerror = reject; });
    if (token !== viewer.loadToken || viewer.closing || viewer.deleting || viewer.opening || !viewer.img.isConnected) {
      URL.revokeObjectURL(objectUrl);
      return;
    }
    const previousUrl = viewer.originalUrl;
    viewer.originalUrl = objectUrl;
    objectUrl = '';
    viewer.img.src = viewer.originalUrl;
    if (previousUrl) window.setTimeout(() => URL.revokeObjectURL(previousUrl), 800);
  } catch (error) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    // The thumbnail remains visible; a full-size copy is a progressive enhancement.
  }
}

function updateViewerChrome(viewer, image) {
  const book = bookById(image.bookId) || viewer.book;
  viewer.titleEl.textContent = image.name;
  viewer.counterEl.textContent = `${viewer.index + 1} / ${viewer.ids.length}`;
  viewer.bookEl.textContent = book ? book.title : '';
  viewer.prevBtn.disabled = viewer.index <= 0;
  viewer.nextBtn.disabled = viewer.index >= viewer.ids.length - 1;
  viewer.layer.dialog.setAttribute('aria-label', `查看攻略图：${image.name}`);
  viewer.img.alt = image.name;
}

async function showViewerImage(viewer, nextIndex, direction = 0, { animate = true } = {}) {
  if (!viewer || viewer.closing || viewer.deleting) return;
  window.clearTimeout(viewer.singleTapTimer);
  viewer.singleTapTimer = 0;
  viewer.lastTap = null;
  const validIds = viewer.ids.filter((id) => imageById(id));
  if (!validIds.length) {
    await closeLayer(viewer.layer);
    return;
  }
  const normalizedIndex = clamp(nextIndex, 0, validIds.length - 1);
  const image = imageById(validIds[normalizedIndex]);
  if (!image) return;
  viewer.ids = validIds;
  viewer.index = normalizedIndex;
  viewer.currentId = image.id;
  if (state.view === 'book' && state.bookId === viewer.book.id) {
    const bookPosition = bookImages(viewer.book.id).findIndex((item) => item.id === image.id);
    state.postIndex = Math.max(0, bookPosition);
    syncPostView();
    positionPostMedia('auto');
  }
  window.clearTimeout(viewer.transitionTimer);
  cancelViewerUpgrade(viewer);
  const previousOriginalUrl = viewer.originalUrl;
  viewer.originalUrl = null;
  viewer.scale = 1;
  viewer.tx = 0;
  viewer.ty = 0;
  viewer.zoomLayer.style.transition = 'none';
  viewer.zoomLayer.style.visibility = '';
  viewer.zoomLayer.style.opacity = '';
  viewer.zoomLayer.style.transform = '';
  viewer.backdrop.style.opacity = '';
  viewer.surface.classList.remove('is-deleting');
  updateViewerZoomPill(viewer);
  viewer.img.style.opacity = '1';
  viewer.img.style.transform = '';
  viewer.img.src = thumbUrl(image);
  if (previousOriginalUrl) URL.revokeObjectURL(previousOriginalUrl);
  updateViewerChrome(viewer, image);
  recalcViewerBase(viewer);
  if (animate && direction && !effectiveReduceMotion()) {
    try {
      const animation = viewer.img.animate([
        { opacity: 0.45, transform: `translate3d(${direction * 22}px, 0, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      Promise.resolve(animation.finished).catch(() => {}).then(() => {
        if (!viewer.closing && viewer.img.src === thumbUrl(imageById(viewer.currentId))) {
          scheduleViewerUpgrade(viewer, 120);
        }
      });
      return;
    } catch (error) { /* fall through to an immediate upgrade */ }
  }
  scheduleViewerUpgrade(viewer, 120);
}

async function animateViewerClose(viewer) {
  if (viewer.closing) return;
  viewer.closing = true;
  cancelViewerUpgrade(viewer);
  hideViewerHint(viewer);
  window.clearTimeout(viewer.singleTapTimer);
  window.clearTimeout(viewer.transitionTimer);
  viewer.singleTapTimer = 0;
  viewer.lastTap = null;
  window.clearTimeout(viewer.transitionTimer);
  if (viewer.openAnim) {
    try { viewer.openAnim.cancel(); } catch (error) { /* noop */ }
    viewer.openAnim = null;
  }
  if (viewer.flightAnim) {
    try { viewer.flightAnim.cancel(); } catch (error) { /* noop */ }
    viewer.flightAnim = null;
  }
  if (viewer.flightEl) {
    viewer.flightEl.remove();
    viewer.flightEl = null;
  }
  if (!effectiveReduceMotion()) {
    try {
      await Promise.all([
        viewer.surface.animate([
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(0.985)' },
        ], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished.catch(() => {}),
        viewer.backdrop ? viewer.backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}) : Promise.resolve(),
      ]);
    } catch (error) { /* noop */ }
  }
  // The full-size URL is released in onClosed, after the top-layer dialog (and its
  // <img>) has actually been removed from the document.
}

function attachViewerGestures(viewer) {
  const stage = viewer.stage;
  const pointers = viewer.pointers;
  const signal = viewer.abortController.signal;

  const activePoints = () => [...pointers.values()];
  const stageCenter = () => {
    const rect = stage.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };
  const resetSwipeVisual = (immediate = false) => {
    window.clearTimeout(viewer.transitionTimer);
    if (immediate || effectiveReduceMotion()) {
      viewer.zoomLayer.style.transition = 'none';
      viewer.zoomLayer.style.transform = 'translate3d(0, 0, 0) scale(1)';
      if (viewer.backdrop) viewer.backdrop.style.opacity = '';
      return;
    }
    viewer.zoomLayer.style.transition = 'transform 300ms cubic-bezier(0.23, 1, 0.32, 1)';
    viewer.zoomLayer.style.transform = 'translate3d(0, 0, 0) scale(1)';
    if (viewer.backdrop) {
      viewer.backdrop.style.transition = 'opacity 220ms ease-out';
      viewer.backdrop.style.opacity = '1';
    }
    viewer.transitionTimer = window.setTimeout(() => {
      if (!viewer.zoomLayer) return;
      viewer.zoomLayer.style.transition = 'none';
      if (viewer.backdrop) viewer.backdrop.style.transition = '';
    }, 320);
  };

  stage.addEventListener('pointerdown', (event) => {
    if (viewer.opening || viewer.closing || viewer.deleting) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('button')) return;
    if (pointers.size >= 2) return;
    event.preventDefault();
    window.clearTimeout(viewer.singleTapTimer);
    viewer.singleTapTimer = 0;
    hideViewerHint(viewer);
    viewer.zoomLayer.style.transition = 'none';
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try { stage.setPointerCapture(event.pointerId); } catch (error) { /* noop */ }
    if (pointers.size === 1) {
      viewer.gesture = {
        type: viewer.scale > 1.015 ? 'pan' : 'swipe',
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startT: performance.now(),
        startTx: viewer.tx,
        startTy: viewer.ty,
        startScale: viewer.scale,
        moved: false,
      };
    } else if (pointers.size === 2) {
      viewer.lastTap = null;
      const [a, b] = activePoints();
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const center = stageCenter();
      viewer.gesture = {
        type: 'pinch',
        startDist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        startMidX: midX,
        startMidY: midY,
        startScale: viewer.scale,
        startTx: viewer.tx,
        startTy: viewer.ty,
        qx: (midX - center.x - viewer.tx) / viewer.scale,
        qy: (midY - center.y - viewer.ty) / viewer.scale,
      };
    }
  });

  stage.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const point = pointers.get(event.pointerId);
    point.x = event.clientX;
    point.y = event.clientY;
    const gesture = viewer.gesture;
    if (!gesture) return;
    if (gesture.type === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = activePoints();
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const center = stageCenter();
      const nextScale = clamp(gesture.startScale * (distance / gesture.startDist), 1, 5);
      const nextTx = midX - center.x - nextScale * gesture.qx;
      const nextTy = midY - center.y - nextScale * gesture.qy;
      const bounded = clampViewerPan(viewer, nextScale, nextTx, nextTy);
      viewer.scale = nextScale;
      viewer.tx = bounded.tx;
      viewer.ty = bounded.ty;
      applyViewerTransform(viewer, false);
      return;
    }
    if (gesture.type === 'none' || gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dx, dy) > 6) {
      gesture.moved = true;
      viewer.lastTap = null;
      window.clearTimeout(viewer.singleTapTimer);
      viewer.singleTapTimer = 0;
    }
    if (gesture.type === 'pan') {
      const bounded = clampViewerPan(viewer, viewer.scale, gesture.startTx + dx, gesture.startTy + dy);
      viewer.tx = bounded.tx;
      viewer.ty = bounded.ty;
      applyViewerTransform(viewer, false);
    } else {
      if (Math.abs(dx) >= Math.abs(dy) * 0.85) {
        viewer.zoomLayer.style.transform = `translate3d(${(dx * 0.82).toFixed(2)}px, 0, 0) scale(1)`;
      } else {
        const py = dy * 0.58;
        viewer.zoomLayer.style.transform = `translate3d(0, ${py.toFixed(2)}px, 0) scale(${(1 - Math.min(Math.max(dy, 0) / 1900, 0.065)).toFixed(4)})`;
        if (viewer.backdrop) viewer.backdrop.style.opacity = String(1 - Math.min(Math.abs(py) / 760, 0.42));
      }
    }
  });

  const finishPointer = (event, cancelled = false) => {
    if (!pointers.has(event.pointerId)) return;
    const gesture = viewer.gesture;
    pointers.delete(event.pointerId);
    try { stage.releasePointerCapture(event.pointerId); } catch (error) { /* noop */ }
    if (!gesture) return;
    if (gesture.type === 'pinch') {
      if (pointers.size < 2) {
        viewer.gesture = pointers.size === 1 ? { type: 'none', pointerId: activePoints()[0] && [...pointers.keys()][0] } : null;
        if (viewer.scale <= 1.03) {
          viewer.scale = 1;
          viewer.tx = 0;
          viewer.ty = 0;
          applyViewerTransform(viewer, true);
        } else {
          const bounded = clampViewerPan(viewer, viewer.scale, viewer.tx, viewer.ty);
          viewer.tx = bounded.tx;
          viewer.ty = bounded.ty;
          applyViewerTransform(viewer, true);
        }
      }
      return;
    }
    if (gesture.type === 'pan') {
      viewer.gesture = pointers.size ? { type: 'none', pointerId: [...pointers.keys()][0] } : null;
      // A tap while zoomed in (no pan movement) still participates in the
      // double-tap toggle: 2.45× → 1×, and a single tap hides/shows the chrome.
      if (!cancelled && !gesture.moved) handleViewerTap(viewer, event);
      return;
    }
    if (gesture.type === 'none') {
      if (!pointers.size) viewer.gesture = null;
      return;
    }
    if (gesture.pointerId !== event.pointerId) return;
    viewer.gesture = null;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const elapsed = Math.max(1, performance.now() - gesture.startT);
    const vx = dx / elapsed;
    const vy = dy / elapsed;
    const stageWidth = stage.clientWidth;
    const isTap = !cancelled && !gesture.moved && Math.abs(dx) < 8 && Math.abs(dy) < 8;
    if (isTap) {
      resetSwipeVisual(true);
      handleViewerTap(viewer, event);
      return;
    }
    if (cancelled) {
      resetSwipeVisual(false);
      return;
    }
    if (Math.abs(dx) > Math.abs(dy) * 1.08 && (Math.abs(dx) > Math.min(88, stageWidth * 0.22) || Math.abs(vx) > 0.45)) {
      resetSwipeVisual(true);
      const direction = dx < 0 ? 1 : -1;
      const nextIndex = viewer.index + direction;
      if (nextIndex >= 0 && nextIndex < viewer.ids.length) {
        showViewerImage(viewer, nextIndex, direction);
      } else {
        resetSwipeVisual(false);
      }
      return;
    }
    if (dy > Math.min(110, window.innerHeight * 0.13) || vy > 0.55) {
      closeLayer(viewer.layer);
      return;
    }
    resetSwipeVisual(false);
  };

  stage.addEventListener('pointerup', (event) => finishPointer(event, false));
  stage.addEventListener('pointercancel', (event) => finishPointer(event, true));
  stage.addEventListener('wheel', (event) => {
    if (viewer.opening || viewer.closing || viewer.deleting) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    hideViewerHint(viewer);
    const factor = Math.exp(-event.deltaY * 0.0016);
    zoomViewerAtPoint(viewer, viewer.scale * factor, event.clientX, event.clientY, false);
  }, { signal, passive: false });
  stage.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
}

async function animateViewerDelete(viewer) {
  viewer.deleting = true;
  hideViewerHint(viewer);
  viewer.surface.classList.add('is-deleting');
  const target = viewer.trashTarget;
  if (target) target.classList.add('is-visible');
  if (effectiveReduceMotion()) {
    try { await viewer.zoomLayer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1 }).finished; } catch (error) { /* noop */ }
    viewer.zoomLayer.style.visibility = 'hidden';
    if (target) target.classList.remove('is-visible');
    return;
  }
  await nextFrame();
  try {
    const imgRect = viewer.img.getBoundingClientRect();
    const targetRect = target ? target.getBoundingClientRect() : null;
    const destX = targetRect && targetRect.width ? targetRect.left + targetRect.width / 2 : window.innerWidth / 2;
    const destY = targetRect && targetRect.height ? targetRect.top + targetRect.height / 2 : window.innerHeight - 90;
    const startX = imgRect.left + imgRect.width / 2;
    const startY = imgRect.top + imgRect.height / 2;
    const dx = destX - startX;
    const dy = destY - startY;
    const flight = document.createElement('div');
    flight.className = 'viewer-flight viewer-flight--delete';
    flight.setAttribute('aria-hidden', 'true');
    flight.style.left = `${imgRect.left}px`;
    flight.style.top = `${imgRect.top}px`;
    flight.style.width = `${imgRect.width}px`;
    flight.style.height = `${imgRect.height}px`;
    flight.innerHTML = `<img src="${viewer.img.currentSrc || viewer.img.src}" alt="" draggable="false">`;
    viewer.dialog.appendChild(flight);
    viewer.zoomLayer.style.visibility = 'hidden';
    const animation = flight.animate([
      { transform: 'translate3d(0, 0, 0) rotate(0deg) scale(1)', opacity: 1, offset: 0 },
      { transform: `translate3d(${dx * 0.3 - 22}px, ${dy * 0.48}px, 0) rotate(-6deg) scale(.62)`, opacity: 1, offset: 0.46 },
      { transform: `translate3d(${dx * 0.72}px, ${dy * 0.83}px, 0) rotate(-11deg) scale(.3)`, opacity: 0.92, offset: 0.78 },
      { transform: `translate3d(${dx}px, ${dy}px, 0) rotate(-16deg) scale(.1)`, opacity: 0, offset: 1 },
    ], { duration: 470, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'both' });
    viewer.flightEl = flight;
    viewer.flightAnim = animation;
    await animation.finished.catch(() => {});
    flight.remove();
    viewer.flightEl = null;
    viewer.flightAnim = null;
    if (target) {
      target.animate([
        { transform: 'translateX(-50%) scale(1)' },
        { transform: 'translateX(-50%) scale(1.22)' },
        { transform: 'translateX(-50%) scale(1)' },
      ], { duration: 260, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
    }
  } catch (error) {
    if (viewer.flightEl) viewer.flightEl.remove();
    viewer.flightEl = null;
  }
  // Keep the image hidden until the caller either swaps to the next shot or closes
  // the viewer. This prevents a one-frame flash of the deleted image while IndexedDB
  // finishes committing the removal.
  if (target) target.classList.remove('is-visible');
}

async function deleteViewerImage(imageId) {
  const viewer = state.viewer;
  if (!viewer || viewer.currentId !== imageId || viewer.deleting) return;
  const removedPosition = bookImages(viewer.book.id).findIndex((image) => image.id === imageId);
  if (removedPosition >= 0 && removedPosition < state.postIndex) {
    state.postIndex = Math.max(0, state.postIndex - 1);
  }
  await animateViewerDelete(viewer);
  let snapshot = null;
  try {
    snapshot = await removeImageBatch([imageId]);
  } catch (error) {
    console.error(error);
    viewer.deleting = false;
    viewer.surface.classList.remove('is-deleting');
    viewer.zoomLayer.style.visibility = '';
    viewer.scale = 1;
    viewer.tx = 0;
    viewer.ty = 0;
    applyViewerTransform(viewer, false);
    showViewerNotice(viewer, '删除没有完成，请再试一次');
    return;
  }
  if (!snapshot) {
    viewer.deleting = false;
    viewer.surface.classList.remove('is-deleting');
    viewer.zoomLayer.style.visibility = '';
    viewer.scale = 1;
    viewer.tx = 0;
    viewer.ty = 0;
    applyViewerTransform(viewer, false);
    return;
  }
  viewer.deleting = false;
  viewer.dirty = true;
  state.viewerDirty = true;
  const removedName = snapshot.images[0] ? snapshot.images[0].name : '攻略图';
  await closeLayer(viewer.layer);
  showUndoToast(snapshot, `已删除「${removedName}」`);
}

function showViewerNotice(viewer, message) {
  if (!viewer || viewer.closing || !viewer.surface) return;
  hideViewerHint(viewer);
  const previous = viewer.surface.querySelectorAll('.viewer__notice');
  previous.forEach((node) => node.remove());
  const notice = document.createElement('div');
  notice.className = 'viewer__notice';
  notice.setAttribute('role', 'status');
  notice.textContent = message;
  viewer.surface.appendChild(notice);
  if (!effectiveReduceMotion()) {
    try {
      notice.animate([
        { opacity: 0, transform: 'translate3d(-50%, -6px, 0)' },
        { opacity: 1, transform: 'translate3d(-50%, 0, 0)' },
      ], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    } catch (error) { /* noop */ }
  }
  window.setTimeout(() => {
    if (!notice.isConnected) return;
    if (effectiveReduceMotion()) {
      notice.remove();
      return;
    }
    const animation = notice.animate([
      { opacity: 1, transform: 'translate3d(-50%, 0, 0)' },
      { opacity: 0, transform: 'translate3d(-50%, -5px, 0)' },
    ], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    Promise.resolve(animation.finished).catch(() => {}).then(() => notice.remove());
  }, 2300);
}

function openShotInfo(imageId) {
  const image = imageById(imageId);
  if (!image) return;
  const book = bookById(image.bookId);
  if (!book) return;
  const isCover = (resolveCover(book) || {}).id === image.id;
  const initialNote = image.note || '';
  const initialUrl = extractHttpUrl(initialNote);
  const layer = openLayer({
    kind: 'sheet',
    ariaLabel: '编辑攻略图信息',
    className: 'layer--over-viewer',
    html: `<section class="sheet sheet--shot-info">
      <div class="sheet__head" data-sheet-grab>
        <div class="sheet__handle" aria-hidden="true"></div>
        <h2>编辑攻略图</h2>
      </div>
      <form class="form" id="shot-form" novalidate>
        <div class="shot-preview">
          <img src="${thumbUrl(image)}" alt="">
          <div class="shot-preview__text"><strong>${esc(book.title)}</strong><span>${image.width} × ${image.height} · ${formatBytes(image.size)}</span></div>
        </div>
        <label class="field" for="shot-name-input">
          <span class="field__label">图片名称</span>
          <input class="input" id="shot-name-input" type="text" maxlength="60" value="${esc(image.name)}" placeholder="例如：无伤打法 · 三阶段" autocomplete="off" enterkeyhint="next" aria-describedby="shot-name-error" required autofocus>
          <span class="field__error" id="shot-name-error" role="alert"></span>
        </label>
        <label class="field" for="shot-note-input">
          <span class="field__label">备注或来源</span>
          <textarea class="input input--textarea" id="shot-note-input" rows="2" maxlength="200" placeholder="写一句提示，或粘贴原帖链接">${esc(initialNote)}</textarea>
        </label>
        <div class="source-preview ${initialUrl ? '' : 'is-empty'}" id="source-preview" aria-live="polite">
          ${icon('external')}<a href="${initialUrl ? esc(initialUrl) : '#'}" id="source-link" target="_blank" rel="noopener noreferrer" ${initialUrl ? '' : 'tabindex="-1"'}>打开来源链接</a><span id="source-host"></span>
        </div>
        <div class="sheet__actions">
          <button type="button" class="btn btn--soft" data-layer-close>取消</button>
          <button type="submit" class="btn btn--primary" id="shot-save-btn"><span>保存</span>${icon('check')}</button>
        </div>
      </form>
      <div class="shot-quick">
        <button type="button" class="action-row ${isCover ? 'is-current' : ''}" id="shot-cover-btn" ${isCover ? 'disabled' : ''}>
          <span class="action-row__icon">${icon(isCover ? 'bookmark-fill' : 'bookmark')}</span>
          <span class="action-row__text"><strong>${isCover ? '已是封面' : '设为封面'}</strong></span>
          ${icon(isCover ? 'check' : 'arrow-right', 'action-row__trail')}
        </button>
        <button type="button" class="action-row action-row--danger" id="shot-delete-btn">
          <span class="action-row__icon">${icon('trash')}</span>
          <span class="action-row__text"><strong>删除这张攻略图</strong></span>
          ${icon('arrow-right', 'action-row__trail')}
        </button>
      </div>
    </section>`,
    setup(dialog, currentLayer) {
      const form = dialog.querySelector('#shot-form');
      const nameInput = dialog.querySelector('#shot-name-input');
      const noteInput = dialog.querySelector('#shot-note-input');
      const error = dialog.querySelector('#shot-name-error');
      const sourcePreview = dialog.querySelector('#source-preview');
      const sourceLink = dialog.querySelector('#source-link');
      const sourceHost = dialog.querySelector('#source-host');
      const saveButton = dialog.querySelector('#shot-save-btn');
      const coverButton = dialog.querySelector('#shot-cover-btn');
      const deleteButton = dialog.querySelector('#shot-delete-btn');
      const updateSource = () => {
        const url = extractHttpUrl(noteInput.value);
        if (url) {
          sourcePreview.classList.remove('is-empty');
          sourceLink.href = url;
          sourceLink.removeAttribute('tabindex');
          try { sourceHost.textContent = new URL(url).hostname.replace(/^www\./, ''); } catch (error) { sourceHost.textContent = ''; }
        } else {
          sourcePreview.classList.add('is-empty');
          sourceLink.href = '#';
          sourceLink.setAttribute('tabindex', '-1');
          sourceHost.textContent = '';
        }
      };
      updateSource();
      noteInput.addEventListener('input', updateSource);
      sourceLink.addEventListener('click', (event) => {
        if (!extractHttpUrl(noteInput.value)) {
          event.preventDefault();
          return;
        }
        if (window.ShilueNative && typeof window.ShilueNative.openExternal === 'function') {
          event.preventDefault();
          try {
            window.ShilueNative.openExternal(sourceLink.href);
          } catch (error) { /* fall back to the regular anchor */ }
        }
      });
      nameInput.addEventListener('input', () => {
        error.textContent = '';
        nameInput.removeAttribute('aria-invalid');
      });
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (saveButton.disabled) return;
        const nextName = nameInput.value.replace(/\s+/g, ' ').trim();
        if (!nextName) {
          error.textContent = '请填写图片名称';
          nameInput.setAttribute('aria-invalid', 'true');
          nameInput.focus({ preventScroll: true });
          return;
        }
        saveButton.disabled = true;
        const label = saveButton.querySelector('span');
        label.textContent = '保存中…';
        try {
          const updatedAt = Date.now();
          const nextNote = noteInput.value.trim().slice(0, 200);
          await db.patchImages([{ id: imageId, name: nextName, note: nextNote, updatedAt }]);
          state.images = state.images.map((item) => (item.id === imageId ? { ...item, name: nextName, note: nextNote, updatedAt } : item));
          if (state.viewer) {
            state.viewer.dirty = true;
            state.viewerDirty = true;
            state.viewer.titleEl.textContent = nextName;
            state.viewer.img.alt = nextName;
            state.viewer.layer.dialog.setAttribute('aria-label', `查看攻略图：${nextName}`);
          }
          haptic();
          await closeLayer(currentLayer);
          if (state.viewer) showViewerNotice(state.viewer, '名称与备注已保存');
          else {
            if (state.view === 'book') render({ animate: false });
            showToast('已保存');
          }
        } catch (saveError) {
          console.error(saveError);
          saveButton.disabled = false;
          label.textContent = '保存';
          error.textContent = '保存失败，请重试';
        }
      });
      coverButton.addEventListener('click', async () => {
        if (coverButton.disabled) return;
        coverButton.disabled = true;
        try {
          const currentBook = bookById(image.bookId);
          if (!currentBook) throw new Error('攻略册不存在');
          if ((resolveCover(currentBook) || {}).id === imageId) {
            await closeLayer(currentLayer);
            return;
          }
          const updated = await db.putBookPatch(currentBook.id, { coverId: imageId, updatedAt: Date.now() });
          state.books = state.books.map((item) => (item.id === updated.id ? updated : item));
          if (state.viewer) {
            state.viewer.dirty = true;
            state.viewerDirty = true;
          }
          haptic();
          await closeLayer(currentLayer);
          if (state.viewer) showViewerNotice(state.viewer, '已设为攻略册封面');
          else {
            if (state.view === 'book') render({ animate: false });
            showToast('已设为封面');
          }
        } catch (coverError) {
          console.error(coverError);
          coverButton.disabled = false;
          const copy = coverButton.querySelector('.action-row__text strong');
          if (copy) copy.textContent = '设置失败，重试';
        }
      });
      deleteButton.addEventListener('click', async () => {
        await closeLayer(currentLayer);
        openConfirm({
          title: '删除这张攻略图？',
          body: '相册里的原图不受影响，6 秒内可撤销。',
          confirmLabel: '删除',
          onConfirm: async () => {
            if (state.viewer) await deleteViewerImage(imageId);
            else await deletePostImage(imageId);
          },
        });
      });
    },
  });
  return layer;
}

/* --------------------------------------------------------------------------
   Main-screen actions and app bootstrap
   -------------------------------------------------------------------------- */

function pickImagesForBook(bookId) {
  if (!bookId || !bookById(bookId) || state.importing) return;
  state.pendingBookId = bookId;
  try {
    filePicker.value = '';
    filePicker.click();
  } catch (error) {
    console.error(error);
    showToast('无法打开相册');
  }
}

function applyAllFilter(bookId, sourceChip = null) {
  if (state.view !== 'images') return;
  if (state.batchMode === 'images') exitBatchMode();
  state.galleryPage = 0;
  state.allFilter = bookId || 'all';
  ensureAllFilter();
  const chips = Array.from(document.querySelectorAll('.filter-chip'));
  const activeIndex = chips.findIndex((chip) => chip.dataset.bookId === state.allFilter);
  chips.forEach((chip, index) => {
    chip.classList.toggle('is-active', index === activeIndex);
    chip.classList.toggle('is-before', index < activeIndex);
    chip.classList.toggle('is-after', index > activeIndex);
    chip.setAttribute('aria-pressed', String(index === activeIndex));
  });
  const activeChip = chips[activeIndex] || sourceChip;
  if (activeChip && typeof activeChip.scrollIntoView === 'function') {
    try { activeChip.scrollIntoView({ behavior: effectiveReduceMotion() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }); } catch (error) { /* noop */ }
  }
  updateAllResults();
  haptic();
}

async function onFilePickerChange() {
  const files = Array.from(filePicker.files || []);
  const bookId = state.pendingBookId;
  state.pendingBookId = null;
  if (!files.length) return;
  try {
    await startImport(files, bookId);
  } finally {
    try { filePicker.value = ''; } catch (error) { /* noop */ }
  }
}

async function handleAction(action, target, event) {
  if (!action) return;
  switch (action) {
    case 'go-home':
      navigate('home');
      break;
    case 'nav':
      navigate(target.dataset.view || 'home');
      break;
    case 'toggle-layout':
      toggleLayout(target);
      break;
    case 'toggle-theme':
      await toggleTheme(target);
      break;
    case 'toggle-reduce':
      toggleReducePreference();
      break;
    case 'toggle-delete-sources':
      state.deleteSources = !state.deleteSources;
      writePreference('shilue:deleteSources', String(state.deleteSources));
      target.setAttribute('aria-checked', String(state.deleteSources));
      target.querySelector('.switch').classList.toggle('is-on', state.deleteSources);
      haptic();
      break;
    case 'project-link':
      openProject();
      break;
    case 'check-updates':
      await checkUpdates(target);
      break;
    case 'seed-demo':
      await seedDemoFromUI();
      break;
    case 'remove-demo':
      askRemoveDemo();
      break;
    case 'new-book':
      openBookForm({ mode: 'new' });
      break;
    case 'open-book': {
      const bookId = target.dataset.bookId;
      if (bookId && state.batchMode === 'books') toggleBatchItem('books', bookId);
      else if (bookId && bookById(bookId)) navigate('book', { bookId });
      break;
    }
    case 'open-search':
      openSearch();
      break;
    case 'back-book':
      if (state.selectMode) exitPostSelectMode();
      else navigate('home');
      break;
    case 'open-book-menu':
      openBookMenu();
      break;
    case 'toggle-book-select':
      enterPostSelectMode();
      break;
    case 'toggle-shot-select': {
      const id = target.dataset.id;
      if (state.view === 'book' && state.selectMode) togglePostSelection(id);
      else if (state.view === 'images' && state.batchMode === 'images') toggleBatchItem('images', id);
      break;
    }
    case 'batch-select-all':
      toggleBatchAll();
      break;
    case 'batch-cancel':
      exitBatchMode();
      break;
    case 'batch-delete':
      askDeleteBatchSelection();
      break;
    case 'cancel-select':
      exitPostSelectMode();
      break;
    case 'select-all':
      selectAllPostImages();
      break;
    case 'post-prev':
      changePostIndex(-1);
      break;
    case 'post-next':
      changePostIndex(1);
      break;
    case 'post-slide': {
      const id = target.dataset.id;
      const ctx = getPostState();
      if (!ctx || !id) break;
      if (state.selectMode) {
        togglePostSelection(id);
        break;
      }
      const targetIndex = ctx.images.findIndex((image) => image.id === id);
      if (targetIndex >= 0 && targetIndex !== state.postIndex) {
        state.postIndex = targetIndex;
        syncPostView();
        positionPostMedia('auto');
      }
      openViewer(id, ctx.images.map((image) => image.id));
      break;
    }
    case 'edit-current-shot': {
      const ctx = getPostState();
      if (ctx && ctx.current) openShotInfo(ctx.current.id);
      break;
    }
    case 'open-shot': {
      const id = target.dataset.id;
      if (state.view === 'images' && state.batchMode === 'images') {
        toggleBatchItem('images', id);
        break;
      }
      const context = target.dataset.context || 'all';
      const ids = context === 'all'
        ? filteredAllImages().map((image) => image.id)
        : bookImages(state.bookId).map((image) => image.id);
      openViewer(id, ids);
      break;
    }
    case 'pick-files':
      pickImagesForBook(target.dataset.bookId);
      break;
    case 'ask-delete-selected': {
      if (!state.selected.size) break;
      const count = state.selected.size;
      openConfirm({
        title: `删除所选 ${count} 张攻略图？`,
        body: '相册里的原图不受影响，6 秒内可撤销。',
        confirmLabel: `删除 ${count} 张`,
        onConfirm: deletePostSelectionBatch,
      });
      break;
    }
    case 'filter-game':
      applyAllFilter(target.dataset.bookId, target);
      break;
    case 'gallery-page':
      setGalleryPage(Number(target.dataset.page));
      break;
    case 'clear-all-search': {
      if (state.batchMode === 'images') exitBatchMode();
      state.galleryPage = 0;
      state.allQuery = '';
      const input = document.getElementById('all-search');
      if (input) {
        input.value = '';
        input.focus({ preventScroll: true });
      }
      updateAllResults();
      break;
    }
    case 'reset-all-filters': {
      if (state.batchMode === 'images') exitBatchMode();
      state.allQuery = '';
      state.allFilter = 'all';
      state.galleryPage = 0;
      render({ animate: false });
      break;
    }
    case 'ask-clear-all':
      askClearAll();
      break;
    case 'reload-app':
      window.location.reload();
      break;
    default:
      break;
  }
}

function showBootError(error) {
  console.error(error);
  state.loaded = true;
  screen.className = 'screen screen--error';
  screen.innerHTML = `<div class="boot-error">
    ${brandMark('brand-mark--lg')}
    <h1>存储不可用</h1>
    <p>本机存储空间不足，或浏览器限制了本地数据库。相册原图未受影响。</p>
    <button type="button" class="btn btn--primary" data-action="reload-app">重试</button>
  </div>`;
}

const LONG_PRESS_MS = 460;

function libraryCardForPress(node) {
  if (!node || state.batchMode || layers.length) return null;
  if (state.view === 'home') {
    const book = node.closest('.book-card');
    return book ? { card: book, mode: 'books', id: book.dataset.bookId } : null;
  }
  if (state.view === 'images') {
    const shot = node.closest('#all-grid .shot-card');
    return shot ? { card: shot, mode: 'images', id: shot.dataset.shotId } : null;
  }
  return null;
}

function clearCardPress() {
  if (cardPress && cardPress.timer) window.clearTimeout(cardPress.timer);
  cardPress = null;
}

function bindLibraryPressGestures() {
  document.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const hit = libraryCardForPress(event.target);
    if (!hit || !hit.id) return;
    clearCardPress();
    const press = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      mode: hit.mode,
      id: hit.id,
      card: hit.card,
      longPressed: false,
      timer: 0,
    };
    press.timer = window.setTimeout(() => {
      if (cardPress !== press) return;
      press.longPressed = true;
      press.timer = 0;
      suppressCardClickUntil = performance.now() + 560;
      suppressCardClickTarget = press.card;
      enterBatchMode(press.mode, press.id);
    }, LONG_PRESS_MS);
    cardPress = press;
  }, { passive: true });

  window.addEventListener('pointermove', (event) => {
    if (!cardPress || cardPress.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - cardPress.x, event.clientY - cardPress.y) > 9) clearCardPress();
  }, { passive: true });

  const endPress = (event) => {
    if (!cardPress || cardPress.pointerId !== event.pointerId) return;
    if (cardPress.longPressed) {
      suppressCardClickUntil = performance.now() + 360;
      suppressCardClickTarget = cardPress.card;
    }
    clearCardPress();
  };
  window.addEventListener('pointerup', endPress, { passive: true });
  window.addEventListener('pointercancel', endPress, { passive: true });
  window.addEventListener('blur', clearCardPress);

  document.addEventListener('contextmenu', (event) => {
    if (state.batchMode) {
      const inLibrary = (state.view === 'home' && event.target.closest('.book-card'))
        || (state.view === 'images' && event.target.closest('#all-grid .shot-card'));
      if (inLibrary) event.preventDefault();
      return;
    }
    const hit = libraryCardForPress(event.target);
    if (!hit) return;
    event.preventDefault();
    clearCardPress();
    suppressCardClickUntil = performance.now() + 560;
    suppressCardClickTarget = hit.card;
    enterBatchMode(hit.mode, hit.id);
  });

  document.addEventListener('keydown', (event) => {
    if (!event.shiftKey || (event.key !== 'Enter' && event.key !== ' ')) return;
    if (state.batchMode || layers.length) return;
    const hit = libraryCardForPress(event.target);
    if (!hit) return;
    event.preventDefault();
    suppressCardClickUntil = performance.now() + 500;
    suppressCardClickTarget = hit.card;
    enterBatchMode(hit.mode, hit.id);
  });

  document.addEventListener('click', (event) => {
    if (performance.now() > suppressCardClickUntil) {
      suppressCardClickTarget = null;
      return;
    }
    const card = event.target.closest('.book-card, .shot-card');
    if (!card || card !== suppressCardClickTarget) return;
    suppressCardClickTarget = null;
    suppressCardClickUntil = 0;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

function bindGlobalEvents() {
  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    if (target.closest('dialog')) return;
    if (target.disabled) return;
    event.preventDefault();
    handleAction(target.dataset.action, target, event).catch((error) => {
      console.error(error);
      showToast('操作失败，请重试');
    });
  });
  document.addEventListener('input', (event) => {
    if (event.target && event.target.id === 'all-search') {
      if (state.batchMode === 'images') exitBatchMode();
      state.galleryPage = 0;
      state.allQuery = event.target.value;
      updateAllResults();
    }
  });
  document.addEventListener('scroll', (event) => {
    const target = event.target;
    if (target && target.id === 'post-media') handlePostScroll(target);
  }, true);
  filePicker.addEventListener('change', () => {
    onFilePickerChange().catch((error) => console.error(error));
  });
  window.addEventListener('popstate', handleLocationChange);
  bindLibraryPressGestures();
  bindPager();
  reducedMotionQuery.addEventListener('change', (event) => {
    state.osReduce = event.matches;
    syncReduceMotion();
    if (mainViews[state.view] && !layers.length) render({ animate: false });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseToast();
    else resumeToast();
  });
}

window.__handleBack = function handleBack() {
  if (state.importing) return true;
  if (layers.length) {
    const top = layerTop();
    if (top && top.kind === 'viewer' && state.viewer && state.viewer.deleting) return true;
    if (top && top.dismissible === false) return true;
    closeLayer(top);
    return true;
  }
  if (state.batchMode) {
    exitBatchMode();
    return true;
  }
  if (state.view === 'book') {
    if (state.selectMode) exitPostSelectMode();
    else navigate('home');
    return true;
  }
  if (state.view === 'images' || state.view === 'settings') {
    navigate('home');
    return true;
  }
  return false;
};

const INTRO_DURATION_MS = 800;
const INTRO_FADE_MS = 140;

// Run the entire timeline in parallel with IndexedDB, including the fade.
async function playIntro(boot) {
  if (!boot) return;
  const intro = boot.querySelector('.boot__intro');
  boot.removeAttribute('data-pending');
  if (effectiveReduceMotion() || !intro.animate) {
    intro.hidden = true;
    return;
  }
  const easing = 'cubic-bezier(.2,.8,.2,1)';
  const fadeAt = INTRO_DURATION_MS - INTRO_FADE_MS;
  const brandDelay = 100;
  const icon = boot.querySelector('.boot__icon');
  const brand = boot.querySelector('.boot__brand');
  icon.animate([
    { transform: 'scale(.92) rotate(-6deg)' },
    { transform: 'scale(1.04) rotate(2deg)', offset: .65 },
    { transform: 'none' },
  ], { duration: 480, easing });
  brand.animate([
    { opacity: 0, transform: 'translateY(16px)' },
    { opacity: 1, transform: 'none', offset: .7 },
    { opacity: 1, transform: 'none' },
  ], { delay: brandDelay, duration: fadeAt - brandDelay, easing, fill: 'backwards' });
  const exit = intro.animate([{ opacity: 1 }, { opacity: 0 }], {
    delay: fadeAt, duration: INTRO_FADE_MS, fill: 'forwards',
  });
  await exit.finished?.catch(() => {});
  // The loading line is only visible if the library is still being read.
  intro.hidden = true;
}

async function init() {
  state.theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
  state.osReduce = Boolean(reducedMotionQuery.matches);
  state.reducePref = readBoolean('shilue:reduce');
  syncReduceMotion();
  themeMeta.setAttribute('content', state.theme === 'dark' ? '#161616' : '#FFFFFF');
  syncNativeChrome();
  bindGlobalEvents();
  try {
    const boot = screen.querySelector('.boot');
    const [books, images] = await Promise.all([db.getAllBooks(), db.getAllImages(), playIntro(boot)]);
    state.books = books;
    state.images = images;
    state.loaded = true;
    const route = parseRoute();
    state.view = route.view;
    state.bookId = route.bookId;
    history.replaceState({ shilue: true, view: state.view, bookId: state.bookId }, '', routeHash());
    render({ animate: true });
    screen.parentElement.scrollTop = 0;
    if (state.view === 'book') playBookOpenMotion();
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
  } catch (error) {
    showBootError(error);
  }
}

window.__shilue = {
  version: APP_VERSION,
  getImageWindow() {
    const info = galleryPageInfo(filteredAllImages());
    return {
      page: state.galleryPage,
      pageSize: info.pageSize,
      pageCount: info.pageCount,
      total: info.total,
      activePages: info.activePages,
      activeIds: [...galleryUrls.keys()],
      preloadIds: [...galleryPreloads.keys()],
      preloadsReady: [...galleryPreloads.values()].filter((image) => image.complete && image.naturalWidth > 0).length,
      domCards: document.querySelectorAll('#all-grid .shot-card').length,
      domImagesWithSrc: document.querySelectorAll('#all-grid .shot-card img[src]').length,
      domImagesReady: [...document.querySelectorAll('#all-grid .shot-card img[src]')].filter((image) => image.complete && image.naturalWidth > 0).length,
      postActiveIds: [...postUrls.keys()],
      postDomWithSrc: document.querySelectorAll('.post-slide img[src]').length,
      postDomTotal: document.querySelectorAll('.post-slide img').length,
    };
  },
  getState() {
    return {
      view: state.view,
      bookId: state.bookId,
      loaded: state.loaded,
      selectMode: state.selectMode,
      selected: [...state.selected],
      batchMode: state.batchMode,
      batchSelected: [...state.batchSelected],
      postIndex: state.postIndex,
      postCount: state.view === 'book' && state.bookId ? bookImages(state.bookId).length : 0,
      allFilter: state.allFilter,
      allQuery: state.allQuery,
      theme: state.theme,
      reduceMotion: effectiveReduceMotion(),
      viewer: state.viewer ? {
        id: state.viewer.currentId,
        ids: [...state.viewer.ids],
        index: state.viewer.index,
        scale: state.viewer.scale,
      } : null,
      books: state.books.map((book) => ({ ...book })),
      images: state.images.map((image) => ({
        id: image.id,
        bookId: image.bookId,
        name: image.name,
        note: image.note,
        width: image.width,
        height: image.height,
        size: image.size,
        order: image.order,
        isDemo: image.isDemo,
        createdAt: image.createdAt,
        updatedAt: image.updatedAt,
      })),
    };
  },
  seedDemo: seedDemoFromUI,
  openBookForm,
  openViewer,
};

init();
