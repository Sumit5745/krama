import gsap from 'gsap';

export function smoothWheel() {
  let to = 0;
  let at = 0;
  let set = 0;
  let going = false;
  let lag = 90;

  const stop = () => {
    going = false;
    gsap.ticker.remove(step);
  };

  const step = (_t: number, ms: number) => {
    if (Math.abs(scrollY - set) > 2) return stop();
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    to = Math.max(0, Math.min(maxScroll, to));
    at += (to - at) * (1 - Math.exp(-ms / lag));
    if (Math.abs(to - at) < 0.5) at = to;
    scrollTo({ top: at, behavior: 'instant' });
    set = scrollY;
    if (at === to) stop();
  };

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.shiftKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (!going) {
      to = at = set = scrollY;
      going = true;
      gsap.ticker.add(step, false, true);
    }
    const by = e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? innerHeight * 0.9 : 1);
    lag = Math.abs(by) > 48 ? 90 : 18;
    to += by;
  };

  addEventListener('wheel', onWheel, { passive: false });
  return () => {
    removeEventListener('wheel', onWheel);
    stop();
  };
}
