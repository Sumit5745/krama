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
uniform float uShape;      // 0 = orb, 1 = workflow nodes, 2 = architecture block, 3 = AEO beacon
uniform float uGoo;        // smooth-min blend radius
uniform float uSplit;      // 0..1 how far satellite nodes separate
uniform vec3 uAbsorb;
uniform vec3 uGlow;
uniform vec3 uBackdrop;
uniform vec4 uPointer;     // xy = world pos on z=0 plane, z = press strength, w = hover active
uniform vec4 uBodies[${MAX_BODIES}]; // xyz = pos, w = radius
uniform vec4 uDeform;      // x = squashY, y = tiltX, z = tiltY, w = ripple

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

float coreShape(vec3 p, float r) {
  // Subtle living organic wave
  float wave = 0.022 * sin(3.0 * p.x + uTime * 2.1)
             + 0.018 * sin(3.5 * p.y - uTime * 1.7)
             + 0.014 * sin(2.5 * p.z + uTime * 1.3);

  float dOrb = length(p) - r + wave;

  vec3 rp = p;
  rp.xz *= rot(uTime * 0.45);
  rp.xy *= rot(0.35);
  float dBox = mix(
    sdRoundBox(rp, vec3(r * 0.62), r * 0.22),
    sdOctahedron(rp, r * 1.15) - r * 0.08,
    0.35
  ) + wave * 0.4;

  vec3 tp = p;
  tp.xy *= rot(0.55);
  tp.yz *= rot(uTime * 0.5);
  float dBeacon = smin(
    length(p) - r * 0.52,
    sdTorus(tp, vec2(r * 0.88, r * 0.16)),
    r * 0.24
  ) + wave * 0.35;

  if (uShape < 1.0) {
    return mix(dOrb, dOrb * 0.96, uShape);
  } else if (uShape < 2.0) {
    return mix(dOrb, dBox, uShape - 1.0);
  } else {
    return mix(dBox, dBeacon, clamp(uShape - 2.0, 0.0, 1.0));
  }
}

float map(vec3 p) {
  vec4 mainB = uBodies[0];
  vec3 lp = p - mainB.xyz;

  // Apply spring squash/stretch & tilt
  float sq = clamp(uDeform.x, -0.35, 0.35);
  lp.y *= 1.0 + sq;
  lp.xz *= 1.0 - sq * 0.45;
  lp.yz *= rot(uDeform.y);
  lp.xz *= rot(uDeform.z);

  float d = coreShape(lp, max(mainB.w, 0.05));

  // Satellite workflow nodes that smoothly bridge via smin
  for (int i = 1; i < ${MAX_BODIES}; i++) {
    vec4 b = uBodies[i];
    if (b.w > 0.01) {
      float nd = length(p - b.xyz) - b.w;
      d = smin(d, nd, uGoo * (1.0 - uSplit * 0.35));
    }
  }

  // Interactive pointer dent / ripple
  if (uPointer.w > 0.01) {
    float pd = length(p.xy - uPointer.xy);
    float push = uPointer.z * exp(-pd * 2.2) * 0.16;
    d += push;
  }

  // Scroll shockwave ripple
  if (abs(uDeform.w) > 0.001) {
    d += uDeform.w * sin(length(lp) * 9.0 - uTime * 12.0) * 0.018;
  }

  return d;
}

vec3 calcNormal(vec3 p) {
  const float e = 0.0025;
  return normalize(vec3(
    map(p + vec3(e, 0.0, 0.0)) - map(p - vec3(e, 0.0, 0.0)),
    map(p + vec3(0.0, e, 0.0)) - map(p - vec3(0.0, e, 0.0)),
    map(p + vec3(0.0, 0.0, e)) - map(p - vec3(0.0, 0.0, e))
  ));
}

// Estimate internal thickness along view ray for Beer-Lambert subsurface glow
float calcThickness(vec3 p, vec3 rd) {
  float t = 0.08;
  float sum = 0.0;
  for (int i = 0; i < 6; i++) {
    float d = map(p + rd * t);
    sum += max(-d, 0.0);
    t += 0.14;
  }
  return sum;
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 ndc = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.0, 0.0, 5.2);
  vec3 rd = normalize(vec3(ndc * 0.56, -1.0));

  // Subtle ambient shadow/glow on backdrop
  vec3 bg = uBackdrop;
  float t = 0.0;
  float d = 0.0;
  bool hit = false;

  for (int i = 0; i < 64; i++) {
    vec3 p = ro + rd * t;
    d = map(p);
    if (d < 0.002) {
      hit = true;
      break;
    }
    if (t > 10.0) break;
    t += d * 0.85;
  }

  if (!hit) {
    // Soft halo near the core
    float distToCore = length(ndc * 2.6 - uBodies[0].xy);
    float halo = exp(-distToCore * 1.4) * 0.09;
    vec3 col = mix(bg, uGlow, halo);
    fragColor = vec4(col, 1.0);
    return;
  }

  vec3 p = ro + rd * t;
  vec3 n = calcNormal(p);
  vec3 lightDir = normalize(vec3(-0.55, 0.78, 0.45));
  vec3 viewDir = -rd;
  vec3 halfDir = normalize(lightDir + viewDir);

  float diff = max(dot(n, lightDir), 0.0);
  float spec = pow(max(dot(n, halfDir), 0.0), 72.0);
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.2);

  // Beer-Lambert absorption + subsurface scattering
  float thick = calcThickness(p, rd);
  vec3 transmission = exp(-thick * (1.2 + uAbsorb * 2.4));

  // Chromatic rim tint for liquid-glass feel
  vec3 rimColor = mix(uGlow, vec3(1.0), 0.45);
  vec3 bodyColor = mix(uGlow * 0.55, uGlow * 1.15, diff) * transmission;
  bodyColor += uGlow * 0.28 * (1.0 - transmission);
  bodyColor = mix(bodyColor, rimColor, fresnel * 0.72);
  bodyColor += vec3(1.0) * spec * 0.95;

  // Soft edge anti-aliasing
  float edge = smoothstep(0.0, 0.02, max(dot(n, viewDir), 0.0));
  vec3 finalCol = mix(bg, bodyColor, clamp(edge * 0.95 + 0.15, 0.0, 1.0));

  fragColor = vec4(finalCol, 1.0);
}
`;
