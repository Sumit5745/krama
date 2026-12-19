export const BUBBLES = 8;

export class Spring {
  x = 0;
  v = 0;
  to = 0;

  constructor(
    initial = 0,
    private hz = 2.2,
    private zeta = 0.26
  ) {
    this.x = initial;
    this.to = initial;
  }

  step(dt: number) {
    const w = this.hz * Math.PI * 2;
    this.v += (w * w * (this.to - this.x) - 2 * this.zeta * w * this.v) * dt;
    this.x += this.v * dt;
  }
}

export interface Spot {
  x: number;
  y: number;
  wide: number;
}

export class SystemCore {
  x = new Spring(0, 3.2, 0.34);
  y = new Spring(0, 3.2, 0.34);
  radius = new Spring(0.05, 2.8, 0.36);

  yaw = new Spring(0, 1.8, 0.32);
  pitch = new Spring(0, 2.0, 0.28);
  roll = new Spring(0, 2.1, 0.22);

  // 27 ringing springs: 9 affine (stretch/shear) + 18 quadratic (bend/bulge)
  a = new Float32Array(9);
  av = new Float32Array(9);
  q = new Float32Array(18);
  qv = new Float32Array(18);

  // 8 internal floating bubbles (x, y, z, r)
  bub = new Float32Array(BUBBLES * 4);
  private bubAge = new Float32Array(BUBBLES);

  shape = new Spring(0, 2.2, 0.6);
  split = new Spring(0, 2.4, 0.55);
  wave = 0;

  sig: [number, number, number] = [2.0, 0.65, 0.08];
  lit: [number, number, number] = [0.1, 0.48, 1.0];
  milk: [number, number, number] = [0.88, 0.94, 1.0];

  constructor() {
    for (let i = 0; i < BUBBLES; i++) this.resetBubble(i, true);
  }

  private resetBubble(i: number, randomAge: boolean) {
    const k = i * 4;
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * 0.65;
    this.bub[k] = Math.cos(ang) * rad;
    this.bub[k + 1] = -0.35 + Math.random() * 0.5;
    this.bub[k + 2] = (Math.random() - 0.5) * 0.26;
    this.bub[k + 3] = 0.025 + Math.random() * 0.045;
    this.bubAge[i] = randomAge ? Math.random() : 0;
  }

  /** A knock at a point of the jelly (body space) with a velocity. */
  knock(at: [number, number, number], v: [number, number, number], size = 1) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        this.av[i * 3 + j] += v[i] * at[j] * 1.6 * size;
      }
      const f = v[i] * 1.3 * size;
      const k = i * 6;
      this.qv[k] += f * (at[0] * at[0] - 0.2);
      this.qv[k + 1] += f * (at[1] * at[1] - 0.2);
      this.qv[k + 2] += f * (at[2] * at[2] - 0.2);
      this.qv[k + 3] += f * at[0] * at[1];
      this.qv[k + 4] += f * at[1] * at[2];
      this.qv[k + 5] += f * at[2] * at[0];
    }
  }

  squash(v: number) {
    this.av[4] -= v;
    this.av[0] += v * 0.5;
    this.av[8] += v * 0.5;
    this.qv[7] -= v * 0.25;
  }

  step(dt: number) {
    this.wave += dt * 1.4;
    this.x.step(dt);
    this.y.step(dt);
    this.radius.step(dt);
    this.yaw.step(dt);
    this.pitch.step(dt);
    this.roll.step(dt);
    this.shape.step(dt);
    this.split.step(dt);

    // Step 27 ringing springs
    const kA = 260;
    const dA = 6.2;
    const kQ = 320;
    const dQ = 7.4;
    for (let i = 0; i < 9; i++) {
      this.av[i] += (-kA * this.a[i] - dA * this.av[i]) * dt;
      this.a[i] = Math.max(-0.45, Math.min(0.45, this.a[i] + this.av[i] * dt));
    }
    for (let i = 0; i < 18; i++) {
      this.qv[i] += (-kQ * this.q[i] - dQ * this.qv[i]) * dt;
      this.q[i] = Math.max(-0.38, Math.min(0.38, this.q[i] + this.qv[i] * dt));
    }

    // Float internal bubbles upward
    for (let i = 0; i < BUBBLES; i++) {
      this.bubAge[i] += dt * 0.14;
      this.bub[i * 4 + 1] += dt * 0.08;
      if (this.bubAge[i] > 1 || this.bub[i * 4 + 1] > 0.65) {
        this.resetBubble(i, false);
      }
    }
  }
}
