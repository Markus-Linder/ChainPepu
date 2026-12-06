import { useEffect } from "react";

/** Adds the class "in" to every .reveal element once it scrolls into view. */
export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.12 },
    );
    document.querySelectorAll<HTMLElement>(".reveal:not(.in)").forEach((el, i) => {
      el.style.transitionDelay = `${(i % 3) * 0.08}s`;
      io.observe(el);
    });
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
