import gsap from 'gsap';

const GAP = 13;
const skins = new Set<Skin>();

export class Skin {
  private n = 0;
  private w = 0;
  private h = 0;
  private still = 0;
  private awake = false;
  private x = new Float32Array(0);
  private y = this.x;
  private nx = this.x;
  private ny = this.x;
  private u = this.x;
  private v = this.x;
  private top: [number, number] = [0, 0];
  private low: [number, number] = [0, 0];
  private ptr = { x: -999, y: -999, vx: 0, vy: 0, over: false };
  private ro: ResizeObserver;
  private host: HTMLElement;
  private paths: SVGPathElement[];
  private glints: SVGPathElement[];
  private glow: SVGPathElement;

  constructor(svg: SVGSVGElement, private most = Infinity) {
    this.host = svg.parentElement!;
    this.paths = [...svg.querySelectorAll<SVGPathElement>('.edge')];
    this.glints = [...svg.querySelectorAll<SVGPathElement>('.glint')];
    this.glow = svg.querySelector<SVGPathElement>('.glow')!;
    this.ro = new ResizeObserver(() => this.lay());
    this.ro.observe(this.host);
    this.host.addEventListener('pointerdown', this.press);
    this.host.addEventListener('pointerleave', this.leave);
    addEventListener('pointermove', this.move, { passive: true });
    skins.add(this);
    this.lay();
  }

  destroy() {
    this.ro.disconnect();
    skins.delete(this);
    gsap.ticker.remove(this.step);
    this.host.removeEventListener('pointerdown', this.press);
    this.host.removeEventListener('pointerleave', this.leave);
    removeEventListener('pointermove', this.move);
  }

  private lay() {
    const w = this.host.offsetWidth;
    const h = this.host.offsetHeight;
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    const r = Math.min(w, h, this.most * 2) / 2;
    const sx = w - 2 * r;
    const sy = h - 2 * r;
    const q = (Math.PI * r) / 2;
    const sides = [sx, q, sy, q, sx, q, sy, q];
    const all = sides.reduce((a, b) => a + b, 0);
    const n = Math.max(16, Math.round(all / GAP));
    const make = () => new Float32Array(n);
    const old = this.n === n ? this.u : null;
    this.n = n;
    this.x = make();
    this.y = make();
    this.nx = make();
    this.ny = make();
    this.u = old ?? make();
    this.v = make();

    const turn = (i: number, cx: number, cy: number, a: number) => {
      this.nx[i] = Math.cos(a);
      this.ny[i] = Math.sin(a);
      this.x[i] = cx + r * this.nx[i];
      this.y[i] = cy + r * this.ny[i];
    };
    const line = (i: number, x: number, y: number, nx: number, ny: number) => {
      this.x[i] = x;
      this.y[i] = y;
      this.nx[i] = nx;
      this.ny[i] = ny;
    };

    for (let i = 0; i < n; i++) {
      let s = (i / n) * all;
      let k = 0;
      while (k < 7 && s > sides[k]) s -= sides[k++];
      const a = q ? (s / q) * (Math.PI / 2) : 0;
      if (k === 0) line(i, r + s, 0, 0, -1);
      else if (k === 1) turn(i, w - r, r, a - Math.PI / 2);
      else if (k === 2) line(i, w, r + s, 1, 0);
      else if (k === 3) turn(i, w - r, h - r, a);
      else if (k === 4) line(i, w - r - s, h, 0, 1);
      else if (k === 5) turn(i, r, h - r, a + Math.PI / 2);
      else if (k === 6) line(i, 0, h - r - s, -1, 0);
      else turn(i, r, r, a + Math.PI);
    }

    const at = (s: number) => Math.round((s / all) * n);
    const from = sx > 300 ? 0.34 : 0.04;
    this.top = [-at(q * 0.76), at(Math.min(sx * 0.46, 170))];
    this.low = [at(sx + q * 2 + sy + sx * from), at(sx + q * 2 + sy + sx * from + Math.min(sx * 0.56, 230))];
    this.draw();
  }

  private local(e: PointerEvent) {
    const r = this.host.getBoundingClientRect();
    return [(e.clientX - r.left) * (this.w / (r.width || 1)), (e.clientY - r.top) * (this.h / (r.height || 1))] as const;
  }

  private move = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const p = this.ptr;
    const [x, y] = this.local(e);
    const near = x > -40 && y > -40 && x < this.w + 40 && y < this.h + 40;
    if (!near) {
      p.over = false;
      p.x = p.y = -999;
      return;
    }
    if (p.x > -900) {
      p.vx = x - p.x;
      p.vy = y - p.y;
    }
    p.x = x;
    p.y = y;
    p.over = true;
    this.wake();
  };

  private leave = () => {
    this.ptr.over = false;
    this.wake();
  };

  private press = (e: PointerEvent) => {
    const [x, y] = this.local(e);
    this.poke(x, y, -230);
  };

  poke(x: number, y: number, force: number, wide = 34) {
    for (let i = 0; i < this.n; i++) {
      this.v[i] += force * Math.exp(-((this.x[i] - x) ** 2 + (this.y[i] - y) ** 2) / (2 * wide * wide));
    }
    this.wake();
  }

  sag(force: number) {
    for (let i = 0; i < this.n; i++) {
      this.v[i] += force * this.ny[i] * Math.sin((Math.PI * this.x[i]) / this.w);
    }
    this.wake();
  }

  private wake() {
    this.still = 0;
    if (this.n && !this.awake && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.awake = true;
      gsap.ticker.add(this.step);
    }
  }

  private step = (_t: number, ms: number) => {
    const { n, u, v, x, y, nx, ny, ptr } = this;
    const steps = Math.min(5, Math.max(1, Math.round(ms / 8.3)));
    const dt = 1 / 120;
    let energy = 0;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < n; i++) {
        let f = -460 * u[i] + 1500 * (u[i ? i - 1 : n - 1] + u[i < n - 1 ? i + 1 : 0] - 2 * u[i]) - 8.5 * v[i];
        if (ptr.over) {
          const d = (x[i] - ptr.x) ** 2 + (y[i] - ptr.y) ** 2;
          if (d < 9000) {
            const g = Math.exp(-d / 1500);
            f += g * (1900 + 60 * (ptr.vx * nx[i] + ptr.vy * ny[i]));
          }
        }
        v[i] += f * dt;
      }
      for (let i = 0; i < n; i++) {
        u[i] = Math.max(-this.h * 0.3, Math.min(this.h * 0.3, u[i] + v[i] * dt));
      }
    }
    ptr.vx *= 0.7;
    ptr.vy *= 0.7;
    for (let i = 0; i < n; i++) energy = Math.max(energy, Math.abs(v[i]) + (ptr.over ? 0 : Math.abs(u[i]) * 8));
    this.draw();
    if (energy < 1.2 && ++this.still > 12) {
      this.awake = false;
      gsap.ticker.remove(this.step);
    }
  };

  private line(from: number, to: number, inset: number, closed: boolean) {
    const { n, x, y, nx, ny, u } = this;
    const f = (v: number) => v.toFixed(1);
    const px = (i: number) => {
      const k = ((i % n) + n) % n;
      return x[k] + nx[k] * (u[k] - inset);
    };
    const py = (i: number) => {
      const k = ((i % n) + n) % n;
      return y[k] + ny[k] * (u[k] - inset);
    };
    let d = closed
      ? `M${f((px(from) + px(from - 1)) / 2)} ${f((py(from) + py(from - 1)) / 2)}`
      : `M${f(px(from))} ${f(py(from))}`;
    for (let i = from; i < to; i++) {
      d += `Q${f(px(i))} ${f(py(i))} ${f((px(i) + px(i + 1)) / 2)} ${f((py(i) + py(i + 1)) / 2)}`;
    }
    return closed ? d + 'Z' : d;
  }

  private draw() {
    const edge = this.line(0, this.n, 0, true);
    const deep = Math.min(10, this.h * 0.16);
    const [a, b] = this.top;
    for (const p of this.paths) p.setAttribute('d', edge);
    const cut = a + Math.round((b - a) * 0.84);
    this.glints[0].setAttribute('d', this.line(a, cut, deep, false));
    this.glints[1].setAttribute('d', this.line(Math.max(cut + 1, b - 1), b + 1, deep, false));
    this.glow.setAttribute('d', this.line(this.low[0], Math.max(this.low[1], this.low[0] + 1), deep * 0.8, false));
  }

  get element() {
    return this.host;
  }
}

export const jellySkin = {
  sag(force: number) {
    for (const s of skins) {
      if (s.element.matches('.nav, .btn, .pill')) s.sag(force * 0.45);
    }
  },
};
