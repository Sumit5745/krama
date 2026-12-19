export interface ThemePalette {
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  accentText: string;
  /** RGB 0..1: how much light survives 1.25 units of jelly (jellico-style clear transmission) */
  clear: [number, number, number];
  /** RGB 0..1: internal subsurface glow */
  lit: [number, number, number];
  /** RGB 0..1: studio/wall milk backdrop */
  milk: [number, number, number];
}

export const soak = (c: number) => -Math.log(Math.max(c, 0.01)) / 1.25;

export const THEMES: Record<string, ThemePalette> = {
  hero: {
    bg: '#f1f8ff',
    ink: '#052a55',
    muted: '#3b5c85',
    accent: '#0b7df0',
    accentText: '#ffffff',
    clear: [0.08, 0.44, 0.90],
    lit: [0.10, 0.48, 1.0],
    milk: [0.88, 0.94, 1.0],
  },
  workflow: {
    bg: '#effffb',
    ink: '#00382f',
    muted: '#2a665a',
    accent: '#00b096',
    accentText: '#ffffff',
    clear: [0.04, 0.64, 0.50],
    lit: [0.04, 0.58, 0.45],
    milk: [0.84, 0.98, 0.94],
  },
  solutions: {
    bg: '#f8f2ff',
    ink: '#2f0c5e',
    muted: '#61418c',
    accent: '#8f35e6',
    accentText: '#ffffff',
    clear: [0.46, 0.14, 0.84],
    lit: [0.58, 0.20, 1.0],
    milk: [0.94, 0.88, 1.0],
  },
  aeo: {
    bg: '#fff5ea',
    ink: '#571d00',
    muted: '#874828',
    accent: '#f76a00',
    accentText: '#ffffff',
    clear: [0.88, 0.36, 0.04],
    lit: [1.0, 0.40, 0.05],
    milk: [1.0, 0.92, 0.82],
  },
  process: {
    bg: '#f8ffe6',
    ink: '#1d3d00',
    muted: '#4b6b28',
    accent: '#4fa800',
    accentText: '#ffffff',
    clear: [0.38, 0.82, 0.06],
    lit: [0.44, 0.92, 0.08],
    milk: [0.93, 0.99, 0.82],
  },
  contact: {
    bg: '#fff1f3',
    ink: '#57061f',
    muted: '#85364d',
    accent: '#ef1f52',
    accentText: '#ffffff',
    clear: [0.84, 0.09, 0.18],
    lit: [1.0, 0.12, 0.22],
    milk: [1.0, 0.86, 0.90],
  },
};
