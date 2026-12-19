export function observeFrames(element, draw, interval = () => 1000 / 60) {
  let dead = false,
    inView = false,
    raf = 0,
    last = null,
    due = 0;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function frame(n) {
    if (dead || !inView || document.hidden) {
      raf = 0;
      return;
    }
    const slow = reducedMotion.matches,
      elapsed = last === null ? 0 : n - last;
    const step = slow ? Math.max(60, interval()) : interval();
    // Carry sub-frame overshoot. Restarting the interval on every draw
    // would quantize a 60 Hz target to 48 Hz on a 144 Hz panel.
    if (last === null || n + 0.5 >= due) {
      due = (last === null || n - due >= step ? n : due) + step;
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
