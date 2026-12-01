// Keyboard menus: arrow keys move between the buttons of whatever screen is on top,
// Enter (or Space) presses the highlighted one. Combat timing keys live in battle.js.

// topmost first: the first visible layer owns the keyboard
const LAYERS = ['#settings', '#confirm-new', '#pause', '#runinfo', '#relic', '#event', '#paths', '#pay', '#shop', '#choice', '#gameover', '#zoneclear', '#zones', '#collection', '#title', '#cmd-panel'];
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

function activeLayer() {
  for (const sel of LAYERS) {
    const el = document.querySelector(sel);
    if (el && el.classList.contains('show') && el.offsetParent !== null) return el;
  }
  return null;
}

function items(layer) {
  return [...layer.querySelectorAll('button, input[type=range], a.link-btn')].filter(
    (b) => !b.disabled && b.offsetParent !== null && !b.classList.contains('sold') && getComputedStyle(b).visibility !== 'hidden',
  );
}

const center = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** nearest item in the pressed direction, favouring ones straight ahead */
function nearest(from, list, [dx, dy]) {
  const a = center(from);
  let best = null, bestScore = Infinity;
  for (const el of list) {
    if (el === from) continue;
    const b = center(el);
    const along = (b.x - a.x) * dx + (b.y - a.y) * dy;
    if (along <= 4) continue;
    const across = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx);
    const score = along + across * 2.5;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

/** true while the big DODGE / ATTACK buttons are up: then Space and Enter belong to combat */
export const inCombatInput = () => document.getElementById('act-btns')?.classList.contains('show');

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const layer = inCombatInput() ? null : activeLayer();
  const focused = document.activeElement;

  if (!layer) {
    // nothing to navigate: never let Space/Enter "click" a button that kept focus (pause, settings...)
    if ((e.code === 'Space' || e.code === 'Enter') && focused && focused !== document.body) {
      e.preventDefault();
      focused.blur();
    }
    return;
  }

  // an open pixel dropdown (settings) keeps the arrows inside its list
  const list = items(layer.querySelector('.dd.open .dd-list') || layer);
  if (!list.length) return;
  const inside = list.includes(focused);
  const dir = DIRS[e.code];

  if (dir) {
    if (inside && focused.type === 'range' && dir[0]) return; // left/right moves the slider
    e.preventDefault();
    e.stopPropagation(); // menu keys never reach the combat handler
    if (!inside) return list[0].focus();
    const next = nearest(focused, list, dir);
    if (next) next.focus();
    return;
  }
  if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') {
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (!inside) return list[0].focus();
    if (focused.type !== 'range') focused.click();
  }
}, true);
