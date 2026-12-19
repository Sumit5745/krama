import gsap from 'gsap';

export interface WallWord {
  tex: WebGLTexture | null;
  w: number;
  h: number;
  text: string;
}

export class Wall {
  private prints = new Map<string, WallWord>();
  current: WallWord | null = null;
  prev: WallWord | null = null;
  wipe = { x: 0, y: 0, r: 99, ring: 0 };

  constructor(private gl: WebGL2RenderingContext | null) {}

  setWord(text: string, origin: [number, number] = [0, 0], animate = true) {
    if (this.current?.text === text) return;
    this.prev = this.current;
    this.current = this.print(text);

    gsap.killTweensOf(this.wipe);
    if (!animate || !this.prev) {
      this.wipe.r = 99;
      this.wipe.ring = 0;
      return;
    }

    this.wipe.x = origin[0];
    this.wipe.y = origin[1];
    this.wipe.r = 0.25;
    this.wipe.ring = 1;
    gsap.to(this.wipe, {
      r: 9.5,
      duration: 0.95,
      ease: 'power2.inOut',
      onComplete: () => {
        this.wipe.r = 99;
      },
    });
    gsap.to(this.wipe, {
      ring: 0,
      duration: 0.35,
      delay: 0.55,
      ease: 'power1.in',
    });
  }

  private print(text: string): WallWord {
    const cached = this.prints.get(text);
    if (cached) return cached;

    const c = document.createElement('canvas');
    const g = c.getContext('2d')!;
    const px = 220;
    g.font = `800 ${px}px "Syne", system-ui, sans-serif`;
    const m = g.measureText(text);
    const w = Math.ceil(m.width) + 48;
    const h = Math.ceil(px * 1.15) + 40;
    c.width = w;
    c.height = h;

    g.font = `800 ${px}px "Syne", system-ui, sans-serif`;
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);

    let tex: WebGLTexture | null = null;
    if (this.gl) {
      const gl = this.gl;
      tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    const entry = { tex, w, h, text };
    this.prints.set(text, entry);
    return entry;
  }
}
