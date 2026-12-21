export function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uid(prefix = 'id') {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return `${prefix}_${globalThis.crypto.randomUUID()}`;
    }
  } catch (error) {
    // Fall through to a compact unique id for old WebViews.
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function normalizeText(value) {
  return String(value ?? '').trim().toLocaleLowerCase('zh-CN');
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 100 * 1024 ? 1 : 0)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function relativeTime(timestamp) {
  if (!timestamp) return '尚未整理';
  const now = Date.now();
  const delta = Math.max(0, now - timestamp);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (delta < 45 * 1000) return '刚刚';
  if (delta < hour) return `${Math.max(1, Math.floor(delta / minute))} 分钟前`;
  const date = new Date(timestamp);
  const nowDate = new Date(now);
  const startToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  if (timestamp >= startToday) return `今天 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (timestamp >= startToday - day) return '昨天';
  if (delta < 7 * day) return `${Math.floor(delta / day)} 天前`;
  if (date.getFullYear() === nowDate.getFullYear()) return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

export function formatDateTime(timestamp) {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日 · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function homeDateLine() {
  const date = new Date();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 · ${weekdays[date.getDay()]}`;
}

export function stripExtension(filename) {
  return String(filename || '').replace(/\.[^./\\]+$/, '');
}

export function defaultImageName(filename, fallbackNumber) {
  let name = stripExtension(filename).replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!name || /^(image|img|screenshot|screen shot|wx camera|mmexport|photo)[\s\-_]*\d*$/i.test(name)) {
    name = `攻略图 ${String(fallbackNumber).padStart(2, '0')}`;
  }
  return name.slice(0, 60);
}

export function extractHttpUrl(text) {
  const match = String(text || '').match(/https?:\/\/[^\s<>"'，。；、）)\]]+/i);
  if (!match) return null;
  const candidate = match[0].replace(/[.,;!?]+$/g, '');
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href;
  } catch (error) {
    return null;
  }
}

export function isProbablyImage(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  if (type === 'image/svg+xml') return false;
  if (type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || '');
}

export function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
