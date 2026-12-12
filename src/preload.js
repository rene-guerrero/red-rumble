// Loading screen: fetches every sprite sheet, UI image and JSON up front (with a progress bar), so walking into
// a new zone on a slow network doesn't stall while its art downloads. Images are decoded and kept in memory,
// so the later THREE/Image loads of the same URLs come straight from the browser's cache.
import ASSETS from 'virtual:asset-list';

const BASE = import.meta.env.BASE_URL;
const IMG = new Map(); // url -> Promise<HTMLImageElement> (decoded)
const JSONS = new Map(); // url -> Promise<object>

/** a decoded image, from the loading screen's copy when there is one (no network round trip) */
export function assetImage(url) {
  if (!IMG.has(url)) IMG.set(url, (async () => { const img = new Image(); img.src = url; await img.decode(); return img; })());
  return IMG.get(url);
}
/** parsed JSON, from the loading screen's copy when there is one */
export function assetJson(url) {
  if (!JSONS.has(url)) JSONS.set(url, fetch(url).then((r) => r.json()));
  return JSONS.get(url);
}

export function preloadAll() {
  const el = document.getElementById('loading');
  const fill = document.getElementById('loading-fill');
  const total = ASSETS.reduce((n, a) => n + a.size, 0) || 1;
  let done = 0;
  const step = (bytes) => { done += bytes; if (fill) fill.style.width = `${Math.round((done / total) * 100)}%`; };
  const one = async ({ path, size }) => {
    const url = BASE + path;
    try {
      if (/\.(png|jpe?g|webp|gif)$/i.test(path)) await assetImage(url);
      else if (path.endsWith('.json')) await assetJson(url);
      else {
        await (await fetch(url)).arrayBuffer();
      }
    } catch { /* a missing file must never block the game */ }
    step(size);
  };
  // 6 at a time: a slow connection gets steady progress instead of everything stalling at once
  const queue = [...ASSETS].sort((a, b) => /sprites\/(hero|plains)/.test(b.path) - /sprites\/(hero|plains)/.test(a.path));
  const worker = async () => { while (queue.length) await one(queue.shift()); };
  return Promise.all(Array.from({ length: 6 }, worker)).then(() => {
    if (!el) return;
    el.classList.add('done');
    setTimeout(() => el.remove(), 400);
  });
}
