// LOW HP: what the HUD does around Miro's health bar (src/battle.js calls tick() every frame).
//   - damage ghost: the chunk just lost stays as a cream segment behind the red fill, then drains away (stepped)
//   - below LOW_HP of max HP: the fill blinks, the heart beats and a faint red pixel edge pulses around the screen,
//     all on the same beat; Miro switches to his "wounded" idle (src/character.js, when the sheet has it)
// The pulse itself is CSS (src/style.css, LOW HP block).

export const LOW_HP = 0.3;   // share of max HP below which he is "low"
const GHOST_WAIT = 400;      // ms the lost chunk stays before it drains
const BEAT = 900;            // ms: the length of one pulse (matches the CSS animations)

/** the heart on the beat: the 10x10 HUD heart (src/battle.js STAT_ICONS) one art pixel bigger all round, a bit brighter */
function bigHeart() {
  const rows = ['.####..####.', '#hhhr##rrrr#', '#hhrrrrrrrr#', '#hrrrrrrrrr#', '#rrrrrrrrrr#', '#rrrrrrrrrr#',
    '#rrrrrrrrrr#', '.#rrrrrrrr#.', '..#rrrrrr#..', '...#rrrr#...', '....#rr#....', '.....##.....'];
  const cols = { '#': '#000', r: '#e2584a', h: '#ffa88c' };
  const c = document.createElement('canvas');
  c.width = c.height = 12;
  const g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (cols[ch]) { g.fillStyle = cols[ch]; g.fillRect(x, y, 1, 1); } }));
  return c.toDataURL();
}

export class LowHp {
  constructor(hud) {
    this.fill = document.getElementById('hp-fill');
    this.bar = this.fill.closest('.stat-bar');
    this.heart = document.getElementById('hp-ico');
    this.heart.style.setProperty('--beat', `url(${bigHeart()})`);
    this.ghost = document.createElement('div');
    this.ghost.className = 'ghost';
    this.fill.before(this.ghost); // behind the fill
    // the red edge: under every HUD element (first child of the HUD), over the 3D picture
    this.edge = document.createElement('div');
    this.edge.className = 'lowhp-edge';
    hud.prepend(this.edge);
    this.pct = null;     // the fill's width last frame (%)
    this.gpct = 0;       // the ghost's width (%)
    this.drainAt = 0;
    this.low = false;
    this.warn = false;
  }

  /** run: a run is on (not the house); fight: monsters are on the field; hero: gets .wounded */
  tick(hp, max, run, fight, hero) {
    const now = performance.now();
    const pct = max > 0 ? Math.max(0, Math.min(100, (hp / max) * 100)) : 0;
    if (this.pct == null || !run) this.setGhost(pct, false); // a new run / the house: no ghost
    else if (pct < this.pct) this.drainAt = now + GHOST_WAIT; // hit again before it drained: it waits again
    else if (pct > this.gpct) this.setGhost(pct, false); // healing just grows the fill (the ghost hides behind it)
    if (this.gpct > pct && now >= this.drainAt) this.setGhost(pct, true);
    this.pct = pct;

    const low = run && hp > 0 && hp < max * LOW_HP;
    const warn = low && fight;
    if (low !== this.low || warn !== this.warn) {
      // every piece starts at the same point of the beat, so they pulse together however they were switched on
      const delay = `${-(now % BEAT)}ms`;
      for (const el of [this.bar, this.heart, this.edge]) el.style.setProperty('--low-d', delay);
      this.bar.classList.toggle('low', low);
      this.heart.classList.toggle('low', low);
      this.edge.classList.toggle('on', warn);
      this.low = low;
      this.warn = warn;
    }
    if (hero) hero.wounded = low;
  }

  setGhost(pct, drain) {
    if (this.gpct === pct && !drain) return;
    this.gpct = pct;
    this.ghost.classList.toggle('drain', drain);
    this.ghost.style.width = pct + '%';
  }
}
