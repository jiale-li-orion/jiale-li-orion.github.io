export function observeFrames(element, draw) {
  let dead = false,
    inView = false,
    raf = 0,
    last = null;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function frame(n) {
    if (dead || !inView || document.hidden) {
      raf = 0;
      return;
    }
    const slow = reducedMotion.matches,
      elapsed = last === null ? 0 : n - last;
    if (last === null || elapsed >= (slow ? 60 : 15.8)) {
      last = n;
      draw(Math.min(50, elapsed), slow);
    }
    raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (!raf && !dead) {
      last = null;
      raf = requestAnimationFrame(frame);
    }
  }
  const observer = new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    if (inView) wake();
  });
  observer.observe(element);
  document.addEventListener("visibilitychange", wake);
  return {
    wake,
    stop() {
      dead = true;
      observer.disconnect();
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", wake);
    },
  };
}
