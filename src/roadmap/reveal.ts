import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Lets each route on the map draw itself the first time it scrolls into view (the motion is in roadmap.css).
 * Classes are set straight on the elements, so scrolling never re-renders the map. `filter` is the chosen
 * category: changing it mounts different rows, which have to be watched too.
 */
export function useRouteReveal(filter: string) {
  const map = useRef<HTMLDivElement>(null);
  const still = typeof window === "undefined" || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useLayoutEffect(() => {
    if (!still) map.current?.classList.add("armed");
  }, [still]);

  useEffect(() => {
    if (still || !map.current) return;
    const seen = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .forEach((e, n) => {
            const row = e.target as HTMLElement;
            row.style.setProperty("--d", `${n * 140}ms`); // routes arriving together go one after another
            row.classList.add("in");
            seen.unobserve(row);
          });
      },
      { threshold: 0.4 },
    );
    map.current.querySelectorAll(".rm-row:not(.in)").forEach((row) => seen.observe(row));
    return () => seen.disconnect();
  }, [still, filter]);

  return map;
}
