import { useEffect, useId, useRef } from 'react';
import { Skin } from '../lib/skin';

export function Goo({ dark = false, most }: { dark?: boolean; most?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const id = useId();
  useEffect(() => {
    const s = new Skin(svg.current!, most);
    return () => s.destroy();
  }, [most]);

  return (
    <svg ref={svg} className={dark ? 'goo dark' : 'goo'} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="s0" />
          <stop offset=".55" className="s1" />
          <stop offset="1" className="s2" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path className="edge" />
        </clipPath>
      </defs>
      <path className="edge flesh" fill={`url(#${id}g)`} />
      <g clipPath={`url(#${id}c)`}>
        <path className="edge rim wide" />
        <path className="edge rim" />
      </g>
      <path className="glow" />
      <path className="glint" />
      <path className="glint" />
    </svg>
  );
}
