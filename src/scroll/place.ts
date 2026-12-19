import gsap from 'gsap';
import type { Spot } from '../engine/body';
import type { Stage } from '../engine/stage';

const glide = gsap.parseEase('sine.inOut');
const clamp = gsap.utils.clamp;

function spotOf(el: Element | null): Spot | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return {
    x: r.left + r.width / 2,
    y: r.top + r.height / 2,
    wide: Math.min(r.width, r.height),
  };
}

export interface ScrollState {
  scene: string;
  workflowStep: number;
}

export function placeStage(stage: Stage): ScrollState {
  const H = innerHeight;
  const stops = [...document.querySelectorAll<HTMLElement>('[data-stop]')];
  if (stops.length < 2) {
    const s = spotOf(stops[0]?.querySelector('.spot') ?? null);
    if (s) stage.place(s);
    return { scene: stops[0]?.dataset.stop ?? 'hero', workflowStep: 0 };
  }

  const at = stops
    .slice(1)
    .reduce((sum, s) => sum + clamp(0, 1, (H * 0.92 - s.getBoundingClientRect().top) / (H * 0.85)), 0);

  const from = Math.min(Math.floor(at), stops.length - 2);
  const k = glide(at - from);
  const a = spotOf(stops[from].querySelector('.spot'));
  const b = spotOf(stops[from + 1].querySelector('.spot'));

  if (a && b) {
    stage.place({
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      wide: a.wide + (b.wide - a.wide) * k,
    });
  }

  const workflowEl = document.querySelector<HTMLElement>('.workflow');
  let workflowStep = 0;
  if (workflowEl) {
    const wr = workflowEl.getBoundingClientRect();
    const progress = -wr.top / Math.max(1, wr.height - H);
    workflowStep = progress < 0.3 ? 0 : progress < 0.68 ? 1 : 2;
  }

  const scene = stops[Math.round(at)]?.dataset.stop ?? 'hero';

  if (scene === 'hero') stage.setMode(0, 0, false);
  else if (scene === 'workflow') {
    const split = workflowStep === 0 ? 0.95 : workflowStep === 1 ? 0.48 : 0.08;
    stage.setMode(1, split, false);
  } else if (scene === 'solutions') stage.setMode(2, 0, true);
  else if (scene === 'aeo') stage.setMode(3, 0, false);
  else if (scene === 'process') stage.setMode(2, 0.22, false);
  else stage.setMode(0, 0, false);

  return { scene, workflowStep };
}
