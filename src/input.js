// Floating virtual joystick (touch / mouse drag) + keyboard. Also a dash button.
export class Input {
  constructor(container, dashBtn) {
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.dashPressed = false;
    this.joy = null;
    this.base = document.createElement('div');
    this.base.className = 'joy-base';
    this.knob = document.createElement('div');
    this.knob.className = 'joy-knob';
    container.append(this.base, this.knob);
    this.container = container;
    this.enabled = false;

    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space' || e.code === 'ShiftLeft') this.dashPressed = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    container.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.joy || e.target.closest('button')) return;
      const r = container.getBoundingClientRect();
      this.joy = { id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top, x: 0, y: 0 };
      this.base.style.display = this.knob.style.display = 'block';
      this.base.style.left = this.knob.style.left = this.joy.ox + 'px';
      this.base.style.top = this.knob.style.top = this.joy.oy + 'px';
    });
    container.addEventListener('pointermove', (e) => {
      if (!this.joy || e.pointerId !== this.joy.id) return;
      const r = container.getBoundingClientRect();
      let dx = e.clientX - r.left - this.joy.ox, dy = e.clientY - r.top - this.joy.oy;
      const max = 50, d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      this.joy.x = dx / max;
      this.joy.y = dy / max;
      this.knob.style.left = this.joy.ox + dx + 'px';
      this.knob.style.top = this.joy.oy + dy + 'px';
    });
    const end = (e) => {
      if (!this.joy || e.pointerId !== this.joy.id) return;
      this.joy = null;
      this.base.style.display = this.knob.style.display = 'none';
    };
    container.addEventListener('pointerup', end);
    container.addEventListener('pointercancel', end);

    dashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.dashPressed = true;
    });
  }

  read() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    if (this.joy) {
      x += this.joy.x;
      y += this.joy.y;
    }
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    if (d < 0.12) { x = 0; y = 0; }
    this.move.x = x;
    this.move.y = y;
    return this.move;
  }

  consumeDash() {
    const d = this.dashPressed;
    this.dashPressed = false;
    return d;
  }

  reset() {
    this.joy = null;
    this.keys.clear();
    this.dashPressed = false;
    this.base.style.display = this.knob.style.display = 'none';
  }
}
