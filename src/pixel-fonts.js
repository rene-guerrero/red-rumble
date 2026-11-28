// RRPixel is drawn on an 8px em. Text only looks like crisp pixel art when one font pixel covers a
// whole number of *device* pixels, which plain 8/16/24px sizes miss on 125% / 150% display scaling.
// This sets the --fs-* sizes so every font pixel lands on whole device pixels at the current zoom.
const SIZES = { s: 1.5, m: 2, l: 3, xl: 4, '2xl': 6, '3xl': 8 }; // font pixels per design pixel (8px em)

export function snapFontSizes() {
  const dpr = window.devicePixelRatio || 1;
  const root = document.documentElement.style;
  for (const [name, k] of Object.entries(SIZES)) {
    // dpr 1 keeps the classic 8px small print; elsewhere round the device-pixel size of a font pixel
    const want = name === 's' && dpr < 1.2 ? 1 : k;
    const dev = Math.max(1, Math.round(want * dpr));
    root.setProperty(`--fs-${name}`, `${(dev / dpr) * 8}px`);
  }
}

snapFontSizes();
addEventListener('resize', snapFontSizes);
