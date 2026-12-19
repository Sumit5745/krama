import gsap from 'gsap';
import { SystemCore, type Spot } from './body';
import { FS, MAX_BODIES, VS } from './shader';
import { soak, THEMES } from './themes';
import { Wall } from './wall';

export interface StageEvents {
  frame?(): void;
}

const SCENE_WORDS: Record<string, string> = {
  hero: 'KRAMA',
  workflow: 'FLOW',
  solutions: 'BUILD',
  aeo: 'ANSWER',
  process: 'SCALE',
  contact: 'START',
};

const linear = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2)) as [number, number, number];

export class Stage {
  readonly core = new SystemCore();
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private wall: Wall | null = null;
  private program: WebGLProgram | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private pointer = { x: 0, y: 0, press: 0, active: 0 };
  private grabbing = false;
  private grabOffset: [number, number] = [0, 0];
  private anchorSpot: [number, number] = [0, 0];
  private w = 1;
  private h = 1;
  private time = 0;

  // Dual-world colours for radial wipe
  private milk0: [number, number, number] = [...THEMES.hero.milk];
  private milk1: [number, number, number] = [...THEMES.hero.milk];
  private ink0: [number, number, number] = linear(THEMES.hero.ink);
  private ink1: [number, number, number] = linear(THEMES.hero.ink);

  private targetSig: [number, number, number] = THEMES.hero.clear.map(soak) as [number, number, number];
  private targetLit: [number, number, number] = [...THEMES.hero.lit];

  // Carousel state for Solutions section
  private reelActive = 0;
  private reelTarget = 0;
  private reelPos = 0;
  private reelTo = 0;

  private off: (() => void)[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private events: StageEvents = {}
  ) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });

    if (gl && this.initGL(gl)) {
      this.gl = gl;
      this.wall = new Wall(gl);
      this.wall.setWord('KRAMA', [0, 0], false);
    } else {
      this.ctx2d = canvas.getContext('2d');
    }

    this.resize();
    this.listen();
    gsap.ticker.add(this.tick);
  }

  private initGL(gl: WebGL2RenderingContext): boolean {
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn(gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VS);
    const fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.useProgram(prog);
    this.program = prog;

    for (const name of [
      'uRes',
      'uTime',
      'uWave',
      'uShape',
      'uGoo',
      'uSplit',
      'uReelMode',
      'uSig',
      'uLit',
      'uMilk0',
      'uMilk1',
      'uInk0',
      'uInk1',
      'uWipe',
      'uL',
      'uPointer',
      'uBodies',
      'uInvA',
      'uQ',
      'uBub',
      'uWord0',
      'uWord1',
      'uWordRect0',
      'uWordRect1',
    ]) {
      this.uniforms[name] = gl.getUniformLocation(prog, name);
    }
    return true;
  }

  private screenToWorld(sx: number, sy: number): [number, number] {
    const aspect = this.w / Math.max(this.h, 1);
    const nx = (sx / Math.max(this.w, 1)) * 2 - 1;
    const ny = 1 - (sy / Math.max(this.h, 1)) * 2;
    const scale = 6.4 * 0.34;
    return [nx * aspect * scale, ny * scale];
  }

  place(spot: Spot) {
    const [wx, wy] = this.screenToWorld(spot.x, spot.y);
    this.anchorSpot = [wx, wy];
    if (!this.grabbing) {
      this.core.x.to = wx;
      this.core.y.to = wy;
    }
    const worldRadius = (spot.wide / Math.max(this.h, 1)) * 6.4 * 0.34;
    this.core.radius.to = Math.max(0.35, Math.min(1.38, worldRadius));
  }

  setMode(shape: number, split: number, reel: boolean) {
    this.core.shape.to = shape;
    this.core.split.to = split;
    this.reelTarget = reel ? 1 : 0;
  }

  setReelIndex(index: number) {
    this.reelTo = index;
    this.poke();
  }

  setTheme(sceneKey: string) {
    const t = THEMES[sceneKey] ?? THEMES.hero;
    this.milk0 = [...this.milk1];
    this.ink0 = [...this.ink1];
    this.milk1 = [...t.milk];
    this.ink1 = linear(t.ink);
    this.targetSig = t.clear.map(soak) as [number, number, number];
    this.targetLit = [...t.lit];
    this.wall?.setWord(SCENE_WORDS[sceneKey] ?? 'KRAMA', [this.core.x.x, this.core.y.x], true);
  }

  drag(deltaY: number) {
    const v = Math.max(-0.35, Math.min(0.35, deltaY * 0.0024));
    this.core.knock([0, -0.5, 0], [0, v * 12, 0], 1);
    this.core.pitch.v += v * 9;
    this.core.y.v -= v * 4.5;
  }

  poke() {
    this.core.squash(3.6);
    this.core.knock([0.2, 0.2, 0.4], [0, -1.8, -2.4], 1);
  }

  private resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, this.gl ? 1.5 : 2);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.w * dpr));
    this.canvas.height = Math.max(1, Math.floor(this.h * dpr));
    this.gl?.viewport(0, 0, this.canvas.width, this.canvas.height);
  };

  private listen() {
    const onMove = (e: PointerEvent) => {
      const [wx, wy] = this.screenToWorld(e.clientX, e.clientY);
      const prevX = this.pointer.x;
      const prevY = this.pointer.y;
      this.pointer.x = wx;
      this.pointer.y = wy;
      this.pointer.active = 1;

      if (this.grabbing) {
        const tx = wx - this.grabOffset[0];
        const ty = wy - this.grabOffset[1];
        this.core.x.to = this.anchorSpot[0] + (tx - this.anchorSpot[0]) * 0.72;
        this.core.y.to = this.anchorSpot[1] + (ty - this.anchorSpot[1]) * 0.72;
        const dx = wx - prevX;
        const dy = wy - prevY;
        this.core.knock([0, 0, 0.5], [dx * 22, dy * 22, 0], 1);
      } else {
        const dx = wx - this.core.x.x;
        const dy = wy - this.core.y.x;
        if (Math.hypot(dx, dy) < this.core.radius.x * 1.45) {
          this.core.yaw.to = dx * 0.26;
          this.core.pitch.to = -dy * 0.26;
        } else {
          this.core.yaw.to = 0;
          this.core.pitch.to = 0;
        }
      }
    };

    const onDown = (e: PointerEvent) => {
      const [wx, wy] = this.screenToWorld(e.clientX, e.clientY);
      const dx = wx - this.core.x.x;
      const dy = wy - this.core.y.x;
      this.pointer.press = 1;
      if (Math.hypot(dx, dy) < this.core.radius.x * 1.35) {
        this.grabbing = true;
        this.grabOffset = [dx, dy];
        this.poke();
      }
    };

    const onUp = () => {
      this.pointer.press = 0;
      if (this.grabbing) {
        this.grabbing = false;
        this.core.x.to = this.anchorSpot[0];
        this.core.y.to = this.anchorSpot[1];
        this.core.squash(-2.8);
      }
    };

    addEventListener('resize', this.resize);
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerdown', onDown, { passive: true });
    addEventListener('pointerup', onUp, { passive: true });
    this.off.push(
      () => removeEventListener('resize', this.resize),
      () => removeEventListener('pointermove', onMove),
      () => removeEventListener('pointerdown', onDown),
      () => removeEventListener('pointerup', onUp)
    );
  }

  private tick = (_t: number, ms: number) => {
    const dt = Math.min(0.033, ms / 1000);
    this.time += dt;
    this.events.frame?.();
    this.core.step(dt);

    const lerp = 1 - Math.exp(-dt * 4.5);
    for (let i = 0; i < 3; i++) {
      this.core.sig[i] += (this.targetSig[i] - this.core.sig[i]) * lerp;
      this.core.lit[i] += (this.targetLit[i] - this.core.lit[i]) * lerp;
    }
    this.reelActive += (this.reelTarget - this.reelActive) * lerp;
    this.reelPos += (this.reelTo - this.reelPos) * (1 - Math.exp(-dt * 7));

    if (this.gl && this.program) {
      this.renderGL();
    } else if (this.ctx2d) {
      this.render2D();
    }
  };

  private renderGL() {
    const gl = this.gl!;
    const u = this.uniforms;
    const c = this.core;
    const s = Math.max(c.radius.x, 0.08);

    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform1f(u.uWave, c.wave);
    gl.uniform1f(u.uShape, c.shape.x);
    gl.uniform1f(u.uGoo, 0.38);
    gl.uniform1f(u.uSplit, c.split.x);
    gl.uniform1f(u.uReelMode, this.reelActive);
    gl.uniform3fv(u.uSig, c.sig);
    gl.uniform3fv(u.uLit, c.lit);
    gl.uniform3fv(u.uMilk0, this.milk0);
    gl.uniform3fv(u.uMilk1, this.milk1);
    gl.uniform3fv(u.uInk0, this.ink0);
    gl.uniform3fv(u.uInk1, this.ink1);
    const w = this.wall?.wipe ?? { x: 0, y: 0, r: 99, ring: 0 };
    gl.uniform4f(u.uWipe, w.x, w.y, w.r, w.ring);
    gl.uniform3f(u.uL, -0.45, 0.78, -0.33);
    gl.uniform4f(u.uPointer, this.pointer.x, this.pointer.y, this.pointer.press, this.pointer.active);

    const cy = Math.cos(c.yaw.x), sy = Math.sin(c.yaw.x);
    const cp = Math.cos(c.pitch.x), sp = Math.sin(c.pitch.x);
    const cr = Math.cos(c.roll.x), sr = Math.sin(c.roll.x);
    const r00 = cy * cr + sy * sp * sr, r01 = -cy * sr + sy * sp * cr, r02 = sy * cp;
    const r10 = cp * sr, r11 = cp * cr, r12 = -sp;
    const r20 = -sy * cr + cy * sp * sr, r21 = sy * sr + cy * sp * cr, r22 = cy * cp;
    const a = c.a;
    const invA = new Float32Array([
      (r00 * (1 - a[0]) + r10 * -a[3] + r20 * -a[6]) / s,
      (r01 * (1 - a[0]) + r11 * -a[3] + r21 * -a[6]) / s,
      (r02 * (1 - a[0]) + r12 * -a[3] + r22 * -a[6]) / s,
      (r00 * -a[1] + r10 * (1 - a[4]) + r20 * -a[7]) / s,
      (r01 * -a[1] + r11 * (1 - a[4]) + r21 * -a[7]) / s,
      (r02 * -a[1] + r12 * (1 - a[4]) + r22 * -a[7]) / s,
      (r00 * -a[2] + r10 * -a[5] + r20 * (1 - a[8])) / s,
      (r01 * -a[2] + r11 * -a[5] + r21 * (1 - a[8])) / s,
      (r02 * -a[2] + r12 * -a[5] + r22 * (1 - a[8])) / s,
    ]);
    gl.uniform3fv(u.uInvA, invA);

    const q = c.q;
    const qPacked = new Float32Array(18);
    for (let k = 0; k < 6; k++) {
      qPacked[k * 3] = q[k];
      qPacked[k * 3 + 1] = q[6 + k];
      qPacked[k * 3 + 2] = q[12 + k];
    }
    gl.uniform3fv(u.uQ, qPacked);
    gl.uniform4fv(u.uBub, c.bub);

    const w0 = this.wall?.prev;
    if (w0?.tex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, w0.tex);
      gl.uniform1i(u.uWord0, 1);
      const hw = 3.0;
      const hh = hw * (w0.h / Math.max(w0.w, 1));
      gl.uniform4f(u.uWordRect0, c.x.x * 0.35, c.y.x * 0.35, hw, hh);
    }

    const w1 = this.wall?.current;
    if (w1?.tex) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, w1.tex);
      gl.uniform1i(u.uWord1, 2);
      const hw = 3.0;
      const hh = hw * (w1.h / Math.max(w1.w, 1));
      gl.uniform4f(u.uWordRect1, c.x.x * 0.35, c.y.x * 0.35, hw, hh);
    }

    const bodies = new Float32Array(MAX_BODIES * 4);
    bodies[0] = c.x.x;
    bodies[1] = c.y.x;
    bodies[2] = 0;
    bodies[3] = s * (1 - c.split.x * 0.25);

    if (this.reelActive > 0.05) {
      // Horizontal 3D carousel of satellite bodies flanking the main core
      const offsets = [-1, 1, -2, 2, 0];
      for (let i = 1; i < MAX_BODIES; i++) {
        const d = offsets[i - 1] - (this.reelPos % 1) * 0.5;
        const absD = Math.abs(d);
        bodies[i * 4 + 0] = c.x.x + d * s * 1.35;
        bodies[i * 4 + 1] = c.y.x - absD * 0.14 * s;
        bodies[i * 4 + 2] = -absD * 0.35;
        bodies[i * 4 + 3] = i < 4 ? s * (0.58 - absD * 0.14) * this.reelActive : 0.0;
      }
    } else {
      const angles = [0.6, 2.2, 3.8, 5.1, 1.3];
      for (let i = 1; i < MAX_BODIES; i++) {
        const ang = angles[i - 1] + this.time * (0.35 + i * 0.08);
        const dist = s * (0.4 + c.split.x * 1.15);
        bodies[i * 4 + 0] = c.x.x + Math.cos(ang) * dist;
        bodies[i * 4 + 1] = c.y.x + Math.sin(ang) * dist * 0.72;
        bodies[i * 4 + 2] = Math.sin(ang * 1.3) * 0.22 * c.split.x;
        bodies[i * 4 + 3] = c.split.x > 0.02 ? s * (0.28 + 0.12 * c.split.x) : 0.0;
      }
    }

    gl.uniform4fv(u.uBodies, bodies);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private render2D() {
    const ctx = this.ctx2d!;
    const [r, g, b] = this.milk1.map((v) => Math.round(Math.pow(v, 1 / 2.2) * 255));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  destroy() {
    gsap.ticker.remove(this.tick);
    this.off.forEach((fn) => fn());
  }
}
