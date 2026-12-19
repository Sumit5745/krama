export class Spring {
  x = 0;
  v = 0;
  to = 0;

  constructor(
    initial = 0,
    private hz = 2.6,
    private zeta = 0.24
  ) {
    this.x = initial;
    this.to = initial;
  }

  step(dt: number) {
    const w = this.hz * Math.PI * 2;
    const f = w * w * (this.to - this.x) - 2 * this.zeta * w * this.v;
    this.v += f * dt;
    this.x += this.v * dt;
  }
}

export interface Spot {
  x: number;
  y: number;
  wide: number;
}

export class SystemCore {
  x = new Spring(0, 3.4, 0.36);
  y = new Spring(0, 3.4, 0.36);
  radius = new Spring(0.05, 3.0, 0.38); // starts tiny for arrival bounce
  sx = new Spring(1, 4.2, 0.22);
  sy = new Spring(1, 4.2, 0.22);
  shearX = new Spring(0, 3.8, 0.22);
  shearY = new Spring(0, 3.8, 0.22);
  tiltX = new Spring(0, 2.8, 0.28);
  tiltY = new Spring(0, 2.8, 0.28);
  ripple = new Spring(0, 4.5, 0.18);

  shape = new Spring(0, 2.2, 0.6);
  split = new Spring(0, 2.4, 0.55);

  absorb: [number, number, number] = [0.35, 0.14, 0.04];
  glow: [number, number, number] = [0.22, 0.52, 1.0];
  backdrop: [number, number, number] = [0.96, 0.965, 0.98];

  step(dt: number) {
    this.x.step(dt);
    this.y.step(dt);
    this.radius.step(dt);
    this.sx.step(dt);
    this.sy.step(dt);
    this.shearX.step(dt);
    this.shearY.step(dt);
    this.tiltX.step(dt);
    this.tiltY.step(dt);
    this.ripple.step(dt);
    this.shape.step(dt);
    this.split.step(dt);
  }
}
