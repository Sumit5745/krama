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
uniform float uShape;      // 0 = orb, 1 = workflow nodes, 2 = architecture prism, 3 = AEO beacon
uniform float uGoo;        // smooth-min blend radius
uniform float uSplit;      // 0..1 how far satellite nodes separate
uniform vec3 uAbsorb;
uniform vec3 uGlow;
uniform vec3 uBackdrop;
uniform vec4 uPointer;     // xy = world pos, z = press, w = hover
uniform vec4 uBodies[${MAX_BODIES}]; // xyz = pos, w = radius
uniform vec4 uStretch;     // x = sx, y = sy, z = shearX, w = shearY
uniform vec4 uDeform;      // x = bendX, y = tiltX, z = tiltY, w = ripple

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

// Subtle architectural grid & soft cast shadow on the virtual wall behind the core
// so optical refraction through the translucent liquid-glass is immediately visible.
vec3 sampleWall(vec2 p) {
  vec3 base = uBackdrop;
  vec2 grid = abs(fract(p * 1.15 - 0.5) - 0.5) / fwidth(p * 1.15);
  float line = 1.0 - min(min(grid.x, grid.y), 1.0);
  vec3 gridCol = mix(base, uGlow, 0.16);
  vec3 col = mix(base, gridCol, line * 0.38);

  // Soft cast shadow from the main core onto the wall
  float distToShadow = length(p - (uBodies[0].xy + vec2(0.18, -0.22)));
  float shadow = exp(-distToShadow * distToShadow / max(uBodies[0].w * uBodies[0].w * 1.35, 0.15));
  col = mix(col, mix(uBackdrop * 0.80, uGlow * 0.42, 0.28), shadow * 0.42);
  return col;
}

float coreShape(vec3 p, float r) {
  float wave = 0.026 * sin(3.2 * p.x + uTime * 2.2)
             + 0.021 * sin(3.6 * p.y - uTime * 1.8)
             + 0.015 * sin(2.6 * p.z + uTime * 1.4);

  // Soft pillowy super-ellipsoid slab (jellico-like tactile volume)
  vec3 sp = p / max(r, 0.05);
  sp.z *= 1.28;
  float dOrb = (length(sp) - 1.0) * r * 0.78 + wave;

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

  if (uShape < 1.0) {
    return dOrb;
  } else if (uShape < 2.0) {
    return mix(dOrb, dBox, uShape - 1.0);
  } else {
    return mix(dBox, dBeacon, clamp(uShape - 2.0, 0.0, 1.0));
  }
}

float map(vec3 p) {
  vec4 mainB = uBodies[0];
  vec3 lp = p - mainB.xyz;

  // Apply spring stretch, shear & tilt in body space with volume preservation
  lp.x -= lp.y * uStretch.z;
  lp.y -= lp.x * uStretch.w;
  lp.x /= max(uStretch.x, 0.55);
  lp.y /= max(uStretch.y, 0.55);
  lp.z *= uStretch.x * uStretch.y;
  lp.yz *= rot(uDeform.y);
  lp.xz *= rot(uDeform.z);

  float d = coreShape(lp, max(mainB.w, 0.05));

  // Satellite workflow nodes + gooey connecting rods
  for (int i = 1; i < ${MAX_BODIES}; i++) {
    vec4 b = uBodies[i];
    if (b.w > 0.01) {
      float nd = length(p - b.xyz) - b.w;
      d = smin(d, nd, uGoo * (1.0 - uSplit * 0.25));
      if (uSplit > 0.15) {
        float rod = sdRod(p, mainB.xyz, b.xyz, b.w * 0.22 * (1.0 - uSplit * 0.4));
        d = smin(d, rod, uGoo * 0.65);
      }
    }
  }

  // Interactive pointer dent / pull
  if (uPointer.w > 0.01) {
    float pd = length(p.xy - uPointer.xy);
    d += uPointer.z * exp(-pd * 2.4) * 0.18;
  }

  // Ripple
  if (abs(uDeform.w) > 0.001) {
    d += uDeform.w * sin(length(lp) * 10.0 - uTime * 14.0) * 0.022;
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

float calcThickness(vec3 p, vec3 rd) {
  float t = 0.06;
  float sum = 0.0;
  for (int i = 0; i < 6; i++) {
    float d = map(p + rd * t);
    sum += max(-d, 0.0);
    t += 0.13;
  }
  return sum;
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 ndc = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.0, 0.0, 5.2);
  vec3 rd = normalize(vec3(ndc * 0.56, -1.0));
  vec2 wallUv = ndc * 2.912;

  float t = 0.0;
  float d = 0.0;
  bool hit = false;

  for (int i = 0; i < 68; i++) {
    vec3 p = ro + rd * t;
    d = map(p);
    if (d < 0.0018) {
      hit = true;
      break;
    }
    if (t > 10.0) break;
    t += d * 0.82;
  }

  if (!hit) {
    fragColor = vec4(sampleWall(wallUv), 1.0);
    return;
  }

  vec3 p = ro + rd * t;
  vec3 n = calcNormal(p);
  vec3 lightDir = normalize(vec3(-0.52, 0.78, 0.48));
  vec3 viewDir = -rd;
  vec3 halfDir = normalize(lightDir + viewDir);

  float diff = max(dot(n, lightDir), 0.0);
  float spec = pow(max(dot(n, halfDir), 0.0), 88.0);
  float spec2 = pow(max(dot(n, normalize(vec3(0.6, -0.4, 0.7) + viewDir)), 0.0), 28.0);
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);

  // Optical refraction through the liquid-glass onto the virtual wall behind it
  vec3 refrDir = refract(rd, n, 1.0 / 1.38);
  float wallDist = (-1.6 - p.z) / min(refrDir.z, -0.2);
  vec2 refrUv = p.xy + refrDir.xy * wallDist;
  vec3 behind = sampleWall(refrUv);

  // Beer-Lambert absorption + subsurface scattering
  float thick = calcThickness(p, rd);
  vec3 transmission = exp(-thick * (1.1 + uAbsorb * 2.6));

  vec3 bodyColor = behind * transmission;
  bodyColor += uGlow * (1.0 - transmission) * (0.45 + 0.55 * diff);
  bodyColor = mix(bodyColor, mix(uGlow, vec3(1.0), 0.58), fresnel * 0.68);
  bodyColor += vec3(1.0) * spec * 1.15;
  bodyColor += uGlow * spec2 * 0.25;

  float edge = smoothstep(0.0, 0.035, max(dot(n, viewDir), 0.0));
  vec3 wallCol = sampleWall(wallUv);
  vec3 finalCol = mix(wallCol, bodyColor, clamp(edge * 0.96 + 0.1, 0.0, 1.0));

  fragColor = vec4(finalCol, 1.0);
}
`;
