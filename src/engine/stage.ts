import gsap from 'gsap';
import { SystemCore, type Spot } from './body';
import { FS, MAX_BODIES, VS } from './shader';
import { THEMES } from './themes';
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

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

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
  private targetAbsorb: [number, number, number] = [...THEMES.hero.absorb];
  private targetGlow: [number, number, number] = [...THEMES.hero.glow];
  private targetBackdrop: [number, number, number] = [...THEMES.hero.backdrop];
  private targetInk: [number, number, number] = hexToRgb(THEMES.hero.ink);
  private currentInk: [number, number, number] = hexToRgb(THEMES.hero.ink);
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
      this.wall.setWord('KRAMA');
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
      'uShape',
      'uGoo',
      'uSplit',
      'uAbsorb',
      'uGlow',
      'uBackdrop',
      'uInkCol',
      'uPointer',
      'uBodies',
      'uStretch',
      'uDeform',
      'uWordTex',
      'uWordRect',
    ]) {
      this.uniforms[name] = gl.getUniformLocation(prog, name);
    }
    return true;
  }

  private screenToWorld(sx: number, sy: number): [number, number] {
    const aspect = this.w / Math.max(this.h, 1);
    const nx = (sx / Math.max(this.w, 1)) * 2 - 1;
    const ny = 1 - (sy / Math.max(this.h, 1)) * 2;
    const scale = 5.2 * 0.56;
    return [nx * aspect * scale, ny * scale];
  }

  place(spot: Spot) {
    const [wx, wy] = this.screenToWorld(spot.x, spot.y);
    this.anchorSpot = [wx, wy];
    if (!this.grabbing) {
      this.core.x.to = wx;
      this.core.y.to = wy;
    }
    const worldRadius = (spot.wide / Math.max(this.h, 1)) * 5.2 * 0.56;
    this.core.radius.to = Math.max(0.35, Math.min(1.48, worldRadius));
  }

  setMode(shape: number, split: number) {
    this.core.shape.to = shape;
    this.core.split.to = split;
  }

  setTheme(sceneKey: string) {
    const t = THEMES[sceneKey] ?? THEMES.hero;
    this.targetAbsorb = [...t.absorb];
    this.targetGlow = [...t.glow];
    this.targetBackdrop = [...t.backdrop];
    this.targetInk = hexToRgb(t.ink);
    this.wall?.setWord(SCENE_WORDS[sceneKey] ?? 'KRAMA');
  }

  drag(deltaY: number) {
    const impulse = Math.max(-0.4, Math.min(0.4, deltaY * 0.0026));
    this.core.sy.v += impulse * 9;
    this.core.sx.v -= impulse * 4.5;
    this.core.tiltX.v += impulse * 10;
    this.core.y.v -= impulse * 5;
  }

  poke() {
    this.core.sy.v -= 4.2;
    this.core.sx.v += 3.8;
    this.core.ripple.v += 6.0;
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
        this.core.sx.to = 1 + Math.min(0.28, Math.abs(dx) * 1.4);
        this.core.sy.to = 1 + Math.min(0.28, Math.abs(dy) * 1.4);
        this.core.shearX.to = Math.max(-0.25, Math.min(0.25, dx * 1.6));
        this.core.shearY.to = Math.max(-0.25, Math.min(0.25, dy * 1.6));
      } else {
        const dx = wx - this.core.x.x;
        const dy = wy - this.core.y.x;
        if (Math.hypot(dx, dy) < this.core.radius.x * 1.45) {
          this.core.tiltY.to = dx * 0.28;
          this.core.tiltX.to = -dy * 0.28;
        } else {
          this.core.tiltY.to = 0;
          this.core.tiltX.to = 0;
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
        this.core.sx.to = 1;
        this.core.sy.to = 1;
        this.core.shearX.to = 0;
        this.core.shearY.to = 0;
        this.core.ripple.v += 5.5;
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
      this.core.absorb[i] += (this.targetAbsorb[i] - this.core.absorb[i]) * lerp;
      this.core.glow[i] += (this.targetGlow[i] - this.core.glow[i]) * lerp;
      this.core.backdrop[i] += (this.targetBackdrop[i] - this.core.backdrop[i]) * lerp;
      this.currentInk[i] += (this.targetInk[i] - this.currentInk[i]) * lerp;
    }

    if (this.gl && this.program) {
      this.renderGL();
    } else if (this.ctx2d) {
      this.render2D();
    }
  };

  private renderGL() {
    const gl = this.gl!;
    const u = this.uniforms;
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform1f(u.uShape, this.core.shape.x);
    gl.uniform1f(u.uGoo, 0.44);
    gl.uniform1f(u.uSplit, this.core.split.x);
    gl.uniform3fv(u.uAbsorb, this.core.absorb);
    gl.uniform3fv(u.uGlow, this.core.glow);
    gl.uniform3fv(u.uBackdrop, this.core.backdrop);
    gl.uniform3fv(u.uInkCol, this.currentInk);
    gl.uniform4f(u.uPointer, this.pointer.x, this.pointer.y, this.pointer.press, this.pointer.active);
    gl.uniform4f(u.uStretch, this.core.sx.x, this.core.sy.x, this.core.shearX.x, this.core.shearY.x);
    gl.uniform4f(u.uDeform, 0, this.core.tiltX.x, this.core.tiltY.x, this.core.ripple.x * 0.1);

    const word = this.wall?.current;
    if (word?.tex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, word.tex);
      gl.uniform1i(u.uWordTex, 1);
      const halfW = 3.2;
      const halfH = halfW * (word.h / Math.max(word.w, 1));
      gl.uniform4f(u.uWordRect, this.core.x.x * 0.35, this.core.y.x * 0.35, halfW, halfH);
    }

    const bodies = new Float32Array(MAX_BODIES * 4);
    const cx = this.core.x.x;
    const cy = this.core.y.x;
    const cr = this.core.radius.x;
    const sp = this.core.split.x;

    bodies[0] = cx;
    bodies[1] = cy;
    bodies[2] = 0;
    bodies[3] = cr * (1 - sp * 0.25);

    const angles = [0.6, 2.2, 3.8, 5.1, 1.3];
    for (let i = 1; i < MAX_BODIES; i++) {
      const a = angles[i - 1] + this.time * (0.35 + i * 0.08);
      const dist = cr * (0.4 + sp * 1.15);
      bodies[i * 4 + 0] = cx + Math.cos(a) * dist;
      bodies[i * 4 + 1] = cy + Math.sin(a) * dist * 0.72;
      bodies[i * 4 + 2] = Math.sin(a * 1.3) * 0.25 * sp;
      bodies[i * 4 + 3] = sp > 0.02 ? cr * (0.28 + 0.12 * sp) : 0.0;
    }

    gl.uniform4fv(u.uBodies, bodies);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private render2D() {
    const ctx = this.ctx2d!;
    const [r, g, b] = this.core.backdrop.map((v) => Math.round(v * 255));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  destroy() {
    gsap.ticker.remove(this.tick);
    this.off.forEach((fn) => fn());
  }
}
