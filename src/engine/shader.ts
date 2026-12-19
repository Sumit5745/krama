export const MAX_BODIES = 6;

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
uniform float uShape;
uniform float uGoo;
uniform float uSplit;
uniform vec3 uAbsorb;
uniform vec3 uGlow;
uniform vec3 uBackdrop;
uniform vec3 uInkCol;
uniform vec4 uPointer;
uniform vec4 uBodies[${MAX_BODIES}];
uniform vec4 uStretch;
uniform vec4 uDeform;
uniform sampler2D uWordTex;
uniform vec4 uWordRect; // center xy, half-size zw in world coords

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

float sdOctahedron(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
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

// Studio softboxes for crisp wet/glossy skin reflections
vec3 studio(vec3 r, float blur) {
  vec3 c = mix(uBackdrop * 0.92, uBackdrop * 0.45 + 0.04, smoothstep(-0.05, 0.8, r.y));
  c = mix(c, uBackdrop * 0.8, smoothstep(0.0, -0.5, r.y));
  if (r.y > 0.03) {
    vec2 p = r.xz / r.y - vec2(-0.62, 0.36);
    p = vec2(p.x * 0.96 + p.y * 0.27, -p.x * 0.27 + p.y * 0.96);
    c += vec3(14.0, 13.5, 13.0) * mix(1.0, 0.14, blur) * boxMask(p, vec2(0.50, 0.34) * (1.0 - 0.4 * blur), 0.06 + 0.9 * blur);
  }
  vec2 s = vec2(atan(r.x, r.z), r.y);
  c += vec3(5.0, 5.2, 5.5) * mix(1.0, 0.12, blur) * boxMask(s - vec2(1.22, 0.22), vec2(0.07, 0.46), 0.05 + 0.45 * blur);
  return c;
}

// Virtual wall behind the core with giant typography that refracts through the jelly
vec3 sampleWall(vec2 p, float inkStrength) {
  float deep = 0.35 * smoothstep(1.2, 8.5, length((p - vec2(-0.6, 0.8)) * vec2(0.72, 0.86)));
  vec3 col = uBackdrop * mix(vec3(1.0), uBackdrop, deep);

  // Subtle coloured glow cast onto the wall behind the core
  vec2 e = (p - uBodies[0].xy) / max(uBodies[0].w * 1.9, 0.5);
  col = mix(col, mix(col, uGlow, 0.22), exp(-dot(e, e)) * 0.65);

  // Sample giant word texture
  vec2 u = (p - uWordRect.xy) / max(uWordRect.zw, vec2(0.001));
  if (abs(u.x) <= 1.0 && abs(u.y) <= 1.0) {
    float alpha = texture(uWordTex, vec2(u.x * 0.5 + 0.5, 0.5 - u.y * 0.5)).r;
    col = mix(col, uInkCol, alpha * inkStrength * 0.13);
  }
  return col;
}

float coreShape(vec3 p, float r) {
  float wave = 0.026 * sin(3.2 * p.x + uTime * 2.3)
             + 0.021 * sin(3.6 * p.y - uTime * 1.9)
             + 0.015 * sin(2.6 * p.z + uTime * 1.4);

  vec3 sp = p / max(r, 0.05);
  sp.z *= 1.25;
  float dOrb = (length(sp) - 1.0) * r * 0.8 + wave;

  vec3 rp = p;
  rp.xz *= rot(uTime * 0.42);
  rp.xy *= rot(0.35);
  float dBox = mix(
    sdRoundBox(rp, vec3(r * 0.64), r * 0.24),
    sdOctahedron(rp, r * 1.18) - r * 0.08,
    0.32
  ) + wave * 0.35;

  vec3 tp = p;
  tp.xy *= rot(0.55);
  tp.yz *= rot(uTime * 0.55);
  float dBeacon = smin(
    length(p) - r * 0.54,
    sdTorus(tp, vec2(r * 0.88, r * 0.17)),
    r * 0.26
  ) + wave * 0.35;

  if (uShape < 1.0) return dOrb;
  else if (uShape < 2.0) return mix(dOrb, dBox, uShape - 1.0);
  return mix(dBox, dBeacon, clamp(uShape - 2.0, 0.0, 1.0));
}

float map(vec3 p) {
  vec4 mainB = uBodies[0];
  vec3 lp = p - mainB.xyz;

  lp.x -= lp.y * uStretch.z;
  lp.y -= lp.x * uStretch.w;
  lp.x /= max(uStretch.x, 0.55);
  lp.y /= max(uStretch.y, 0.55);
  lp.z *= uStretch.x * uStretch.y;
  lp.yz *= rot(uDeform.y);
  lp.xz *= rot(uDeform.z);

  float d = coreShape(lp, max(mainB.w, 0.05));

  for (int i = 1; i < ${MAX_BODIES}; i++) {
    vec4 b = uBodies[i];
    if (b.w > 0.01) {
      float nd = length(p - b.xyz) - b.w;
      d = smin(d, nd, uGoo * (1.0 - uSplit * 0.22));
      if (uSplit > 0.12) {
        float rod = sdRod(p, mainB.xyz, b.xyz, b.w * 0.24 * (1.0 - uSplit * 0.35));
        d = smin(d, rod, uGoo * 0.65);
      }
    }
  }

  if (uPointer.w > 0.01) {
    float pd = length(p.xy - uPointer.xy);
    d += uPointer.z * exp(-pd * 2.4) * 0.18;
  }

  if (abs(uDeform.w) > 0.001) {
    d += uDeform.w * sin(length(lp) * 10.0 - uTime * 14.0) * 0.024;
  }
  return d;
}

vec3 calcNormal(vec3 p) {
  const float e = 0.0022;
  return normalize(vec3(
    map(p + vec3(e, 0.0, 0.0)) - map(p - vec3(e, 0.0, 0.0)),
    map(p + vec3(0.0, e, 0.0)) - map(p - vec3(0.0, e, 0.0)),
    map(p + vec3(0.0, 0.0, e)) - map(p - vec3(0.0, 0.0, e))
  ));
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 ndc = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.0, 0.0, 5.2);
  vec3 rd = normalize(vec3(ndc * 0.56, -1.0));
  float wallZ = -2.2;

  vec3 col = vec3(0.0);
  vec3 thr = vec3(1.0);
  float way = 1.0;

  for (int leg = 0; leg < 4; leg++) {
    float t = way < 0.0 ? 0.02 : 0.5;
    float end = way < 0.0 ? 5.0 : 8.5;
    bool hit = false;

    for (int k = 0; k < 64; k++) {
      float d = way * map(ro + rd * t);
      if (d < (way < 0.0 ? 0.003 : 0.0018)) {
        hit = true;
        break;
      }
      t += d * 0.88 + (way < 0.0 ? 0.0015 : 0.0);
      if (t > end) break;
    }

    if (!hit) {
      float wt = (wallZ - ro.z) / min(rd.z, -0.15);
      vec2 wallP = (ro + rd * wt).xy;
      // Magnify/boost word contrast slightly when seen through the jelly!
      col += thr * sampleWall(wallP, leg == 0 ? 1.0 : 2.1);
      break;
    }

    vec3 P = ro + rd * t;
    vec3 N = calcNormal(P) * way;

    if (way > 0.0) {
      // Entering jelly: crisp Fresnel specular + studio reflection
      float cosI = clamp(-dot(rd, N), 0.0, 1.0);
      float F = 0.03 + 0.97 * pow(1.0 - cosI, 4.2);
      vec3 refl = reflect(rd, N);
      col += thr * F * studio(refl, 0.0);
      thr *= (1.0 - F);

      vec3 refr = refract(rd, N, 1.0 / 1.36);
      if (dot(refr, refr) < 0.001) {
        rd = refl;
      } else {
        ro = P - N * 0.008;
        rd = refr;
        way = -1.0;
      }
    } else {
      // Inside jelly: Beer-Lambert absorption + subsurface glow
      vec3 absorption = exp(-uAbsorb * t * 1.45);
      vec3 scatter = uGlow * (1.0 - absorption) * 0.72;
      col += thr * scatter;
      thr *= absorption;

      vec3 refr = refract(rd, N, 1.36);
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

  fragColor = vec4(col, 1.0);
}
`;
