export interface ThemePalette {
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  accentText: string;
  /** RGB 0..1 for WebGL absorption (darkness inside thick glass) */
  absorb: [number, number, number];
  /** RGB 0..1 for WebGL subsurface glow */
  glow: [number, number, number];
  /** RGB 0..1 for background tint inside shader */
  backdrop: [number, number, number];
}

export const THEMES: Record<string, ThemePalette> = {
  hero: {
    bg: '#f5f6fa',
    ink: '#0e1320',
    muted: '#4b5568',
    accent: '#2563eb',
    accentText: '#ffffff',
    absorb: [0.35, 0.14, 0.04],
    glow: [0.22, 0.52, 1.0],
    backdrop: [0.96, 0.965, 0.98],
  },
  workflow: {
    bg: '#f0f7f4',
    ink: '#0b221a',
    muted: '#3b5a4e',
    accent: '#059669',
    accentText: '#ffffff',
    absorb: [0.38, 0.06, 0.18],
    glow: [0.08, 0.82, 0.56],
    backdrop: [0.94, 0.97, 0.955],
  },
  solutions: {
    bg: '#f6f3ff',
    ink: '#1a1033',
    muted: '#534572',
    accent: '#6d28d9',
    accentText: '#ffffff',
    absorb: [0.16, 0.34, 0.04],
    glow: [0.56, 0.32, 1.0],
    backdrop: [0.965, 0.953, 1.0],
  },
  aeo: {
    bg: '#fff6f0',
    ink: '#241106',
    muted: '#6b4730',
    accent: '#ea580c',
    accentText: '#ffffff',
    absorb: [0.04, 0.24, 0.42],
    glow: [1.0, 0.44, 0.14],
    backdrop: [1.0, 0.965, 0.94],
  },
  process: {
    bg: '#f3f6fb',
    ink: '#0f172a',
    muted: '#475569',
    accent: '#0284c7',
    accentText: '#ffffff',
    absorb: [0.32, 0.12, 0.04],
    glow: [0.14, 0.68, 0.96],
    backdrop: [0.953, 0.965, 0.984],
  },
  contact: {
    bg: '#0b101d',
    ink: '#f8fafc',
    muted: '#94a3b8',
    accent: '#38bdf8',
    accentText: '#08101c',
    absorb: [0.28, 0.08, 0.02],
    glow: [0.24, 0.78, 1.0],
    backdrop: [0.043, 0.063, 0.114],
  },
};
