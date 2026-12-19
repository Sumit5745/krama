export const MAX_BODIES = 6;
export const BUBBLES = 8;

export const VS = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uWave;
uniform float uShape;      // 0 = slab, 1 = workflow, 2 = solutions reel, 3 = aeo beacon
uniform float uGoo;
uniform float uSplit;
uniform float uReelMode;   // 0..1 when solutions 3D carousel is active
uniform vec3 uSig;
uniform vec3 uLit;
uniform vec3 uMilk0;       // previous world milk
uniform vec3 uMilk1;       // current world milk
uniform vec3 uInk0;
uniform vec3 uInk1;
uniform vec4 uWipe;        // xy = origin on wall, z = radius, w = ring distortion
uniform vec3 uL;
uniform vec4 uPointer;
uniform vec4 uBodies[${MAX_BODIES}]; // xyz = pos, w = radius
uniform vec3 uInvA[3];
uniform vec3 uQ[6];
uniform vec4 uBub[${BUBBLES}];
uniform sampler2D uWord0;
uniform sampler2D uWord1;
uniform vec4 uWordRect0;
uniform vec4 uWordRect1;

float smin(float a, float b, float k) {
  k = max(k, 0.001);
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float sdRod(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

float boxMask(vec2 p, vec2 b, float s) {
  vec2 d = smoothstep(b + s, b - s, abs(p));
  return d.x * d.y;
}

vec3 studio(vec3 r, float blur) {
  vec3 c = mix(uMilk1 * 0.92, uMilk1 * 0.46 + 0.02, smoothstep(-0.05, 0.8, r.y));
  c = mix(c, uMilk1 * 0.8, smoothstep(0.0, -0.5, r.y));
  if (r.y > 0.03) {
    vec2 p = r.xz / r.y - vec2(-0.62, 0.36);
    p = vec2(p.x * 0.96 + p.y * 0.27, -p.x * 0.27 + p.y * 0.96);
    c += vec3(30.0, 29.0, 28.0) * mix(1.0, 0.13, blur) * boxMask(p, vec2(0.50, 0.34) * (1.0 - 0.4 * blur), 0.05 + 1.05 * blur);
  }
  vec2 s = vec2(atan(r.x, r.z), r.y);
  c += vec3(9.0, 9.2, 9.6) * mix(1.0, 0.12, blur) * boxMask(s - vec2(1.22, 0.22), vec2(0.07, 0.46), 0.05 + 0.5 * blur);
  c += vec3(4.2, 4.0, 4.0) * mix(1.0, 0.3, blur) * boxMask(s - vec2(-2.35, 0.42), vec2(0.5, 0.22), 0.16 + 0.5 * blur);
  return c;
}

float slab(vec3 x) {
  float r = length(x.xy);
  float a = r > 1e-4 ? atan(x.y, x.x) : 0.0;
  float w = 1.0 + smoothstep(0.1, 0.8, r) * (0.011 * sin(3.0 * a + uWave) + 0.003 * sin(5.0 * a - uWave * 0.8 + 1.3) + 0.013 * sin(2.0 * a - uWave * 0.5));
  float u = max(r / w, 1e-3);
  float v = max(abs(x.z) / 0.44, 1e-3);
  float k = pow(pow(u, 3.2) + pow(v, 3.2), 1.0 / 3.2);
  float g = pow(k, 1.0 - 3.2) * length(vec2(pow(u, 2.2) / w, pow(v, 2.2) / 0.44));
  float s = 1.0 / g;
  return (k - 1.0) * (k < 1.0 ? mix(s, min(s, 0.56), smoothstep(0.1, 0.3, 1.0 - k)) : s * 0.95);
}

float sampleWord(sampler2D tex, vec4 rect, vec2 p) {
  vec2 u = (p - rect.xy) / max(rect.zw, vec2(0.001));
  if (abs(u.x) > 1.0 || abs(u.y) > 1.0) return 0.0;
  return texture(tex, vec2(u.x * 0.5 + 0.5, 0.5 - u.y * 0.5)).r;
}

// Dual-world wall with radial wobbling colour wipe (like jellico)
vec3 sampleWall(vec2 q, float inkBoost) {
  float deep = 0.45 * smoothstep(1.2, 8.5, length((q - vec2(-0.6, 0.8)) * vec2(0.72, 0.86)));

  vec2 d = q - uWipe.xy;
  float l = length(d);
  float a = atan(d.y, d.x);
  float x = l - uWipe.z * (1.0 + 0.045 * sin(3.0 * a + uWipe.z * 0.9) + 0.03 * sin(5.0 * a - uWipe.z * 1.3 + 1.0) + 0.016 * sin(9.0 * a + uWipe.z * 2.0));
  float k = smoothstep(0.06, -0.06, x);
  float ring = exp(-x * x * 5.0) * uWipe.w;
  vec2 p = q - d / max(l, 0.01) * ring * 0.32;

  vec2 e = (q - uBodies[0].xy) / max(uBodies[0].w * 2.0, 0.6);
  float halo = exp(-dot(e, e)) * 0.55;

  vec3 c0 = uMilk0 * mix(vec3(1.0), uMilk0, deep);
  vec3 c1 = uMilk1 * mix(vec3(1.0), uMilk1, deep);
  c1 = mix(c1, mix(c1, uLit, 0.28), halo);

  if (k < 1.0) c0 = mix(c0, uInk0, sampleWord(uWord0, uWordRect0, p) * 0.14 * inkBoost);
  if (k > 0.0) c1 = mix(c1, uInk1, sampleWord(uWord1, uWordRect1, p) * 0.14 * inkBoost);

  return mix(c0, c1, k) * (1.0 + 0.08 * ring * sign(-x));
}

vec3 unplace(vec3 p) {
  vec3 r = p - uBodies[0].xyz;
  vec3 x = vec3(dot(uInvA[0], r), dot(uInvA[1], r), dot(uInvA[2], r));
  vec3 c = x / max(1.0, length(x) / 1.3);
  x -= uQ[0] * c.x * c.x + uQ[1] * c.y * c.y + uQ[2] * c.z * c.z + uQ[3] * c.x * c.y + uQ[4] * c.y * c.z + uQ[5] * c.z * c.x;
  return x;
}

float map(vec3 p) {
  float scale = max(uBodies[0].w, 0.08);
  vec3 x = unplace(p);

  float dSlab = slab(x) * scale;
  float d = dSlab;

  if (uShape > 1.0) {
    vec3 rp = x;
    rp.xz *= rot(uTime * 0.35);
    float dBox = sdRoundBox(rp, vec3(0.58, 0.58, 0.34), 0.22) * scale;
    vec3 tp = x;
    tp.xy *= rot(0.45);
    tp.yz *= rot(uTime * 0.45);
    float dBeacon = smin(slab(x * 1.45) / 1.45, sdTorus(tp, vec2(0.76, 0.16)), 0.22) * scale;

    if (uShape < 2.0) d = mix(dSlab, dBox, uShape - 1.0);
    else d = mix(dBox, dBeacon, clamp(uShape - 2.0, 0.0, 1.0));
  }

  for (int i = 1; i < ${MAX_BODIES}; i++) {
    vec4 b = uBodies[i];
    if (b.w > 0.01) {
      vec3 sp = (p - b.xyz) / b.w;
      float nd = slab(sp) * b.w;
      // Blend with smin in workflow mode, keep distinct bodies in carousel mode
      float k = mix(uGoo, 0.04, uReelMode);
      d = smin(d, nd, k);
      if (uSplit > 0.12 && uReelMode < 0.5) {
        float rod = sdRod(p, uBodies[0].xyz, b.xyz, b.w * 0.24 * (1.0 - uSplit * 0.35));
        d = smin(d, rod, uGoo * 0.65);
      }
    }
  }

  if (uPointer.w > 0.01 && uPointer.z > 0.5) {
    float pd = length(p.xy - uPointer.xy);
    d += exp(-pd * 2.5) * 0.14;
  }

  return d;
}

vec3 calcNormal(vec3 p, float size) {
  float e = clamp(size * 0.035, 0.005, 0.035);
  return normalize(vec3(
    map(p + vec3(e, 0.0, 0.0)) - map(p - vec3(e, 0.0, 0.0)),
    map(p + vec3(0.0, e, 0.0)) - map(p - vec3(0.0, e, 0.0)),
    map(p + vec3(0.0, 0.0, e)) - map(p - vec3(0.0, 0.0, e))
  ));
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 ndc = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.0, 0.0, 6.4);
  vec3 rd = normalize(vec3(ndc * 0.34, -1.0));
  float wallZ = -2.4;
  float size = max(uBodies[0].w, 0.08);

  vec3 col = vec3(0.0);
  vec3 thr = vec3(1.0);
  float way = 1.0;

  for (int leg = 0; leg < 6; leg++) {
    float u = way < 0.0 ? 0.02 : 1.5;
    float end = way < 0.0 ? 6.0 : 10.5;
    bool hit = false;

    for (int k = 0; k < 68; k++) {
      float d = way * map(ro + rd * u);
      if (d < (way < 0.0 ? 0.003 : 0.0014)) {
        hit = true;
        break;
      }
      u += d * 0.92 + (way < 0.0 ? 0.0015 : 0.0);
      if (u > end) break;
    }

    if (!hit) {
      float wt = (wallZ - ro.z) / min(rd.z, -0.15);
      vec2 wallP = (ro + rd * wt).xy;
      col += thr * sampleWall(wallP, leg == 0 ? 1.0 : 2.5);
      break;
    }

    vec3 P = ro + rd * u;
    vec3 N = calcNormal(P, size) * way;

    if (way > 0.0) {
      N = normalize(N + (sin(P.yzx * vec3(5.1, 6.3, 4.7) / size + vec3(0.0, 2.0, 4.0)) + 0.5 * sin(P.zxy * vec3(11.0, 9.0, 13.0) / size)) * 0.011);

      float cosI = clamp(-dot(rd, N), 0.0, 1.0);
      float F = 0.024 + 0.976 * pow(1.0 - cosI, 4.5);
      vec3 refl = reflect(rd, N);
      col += thr * F * studio(refl, 0.0);
      thr *= (1.0 - F);

      vec3 refr = refract(rd, N, 1.0 / 1.35);
      if (dot(refr, refr) < 0.001) {
        rd = refl;
      } else {
        ro = P - N * 0.008;
        rd = refr;
        way = -1.0;
      }
    } else {
      vec3 pick = vec3(0.0);
      vec3 dim = vec3(1.0);

      vec3 q = unplace(ro);
      vec3 w = vec3(dot(uInvA[0], rd), dot(uInvA[1], rd), dot(uInvA[2], rd));
      for (int k = 0; k < ${BUBBLES}; k++) {
        vec4 b4 = uBub[k];
        vec3 c = q - b4.xyz;
        float a = dot(w, w);
        float b = dot(c, w) / a;
        float m = sqrt(max(dot(c, c) - b * b * a, 0.0)) / b4.w;
        if (m < 1.0 && b < 0.0 && -b < u) {
          float ring = smoothstep(0.45, 0.86, m) * smoothstep(1.0, 0.9, m);
          vec3 e = (c - w * b) / b4.w;
          dim *= 1.0 - 0.42 * ring;
          pick += (0.55 * smoothstep(0.5, 0.1, length(e.xy - vec2(-0.3, 0.36))) + 0.28 * ring * smoothstep(0.1, -0.9, e.y)) * exp(uSig * b * 0.8);
        }
      }

      for (int k = 0; k < 3; k++) {
        float f = (k == 0 ? 0.12 : k == 1 ? 0.44 : 0.80) * u;
        float deep = 0.0;
        float l = 0.0;
        for (int j = 0; j < 4; j++) {
          float d = map(ro + rd * f + uL * (size * 0.44 * float(j)));
          if (j == 0) deep = max(-d, 0.0);
          else l += clamp(0.5 - d / (size * 0.3), 0.0, 1.0) * size * 0.44;
        }
        vec3 lit = 0.36 * exp(-uSig * l * 0.45) * (1.0 + 8.0 * pow(clamp(l / (size * 1.32), 0.0, 1.0), 2.0)) + 0.14 * uMilk1 * exp(-uSig * deep * 1.1);
        pick += lit * uLit * exp(-uSig * f * 0.55) * (1.0 - exp(-u * 1.25)) * (k == 1 ? 0.21 : 0.15);
      }

      col += thr * pick;
      thr *= dim * exp(-uSig * u);

      vec3 refr = refract(rd, N, 1.35);
      if (dot(refr, refr) < 0.001) {
        rd = reflect(rd, N);
        ro = P + N * 0.008;
      } else {
        ro = P - N * 0.008;
        rd = refr;
        way = 1.0;
      }
    }
  }

  col = col / (1.0 + col * 0.12);
  fragColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
}
`;
