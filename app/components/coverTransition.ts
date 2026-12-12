"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

let origin:
  | {
      id: number;
      rect: DOMRect;
      image: HTMLImageElement;
      filter: string;
      time: number;
    }
  | undefined;

// The first route rendered in this document, and whether the app has moved off it since.
let firstPath: string | undefined;
let navigated = false;

/**
 * True when this page was reached by client-side navigation, false when it is the page the
 * document loaded with (hydration or a client-rendered first paint). Decided once, at mount,
 * so the value never flips afterwards and never restarts an animation.
 */
export function usePageEnter() {
  const path = usePathname();
  const [entering] = useState(() => {
    if (typeof window === "undefined") return false;
    firstPath ??= path;
    if (path !== firstPath) navigated = true;
    return navigated;
  });
  return entering;
}

export function rememberCover(id: number) {
  navigated = true;
  origin = undefined;
  const card = document.getElementById("card-cover-" + id);
  const image = card?.querySelector("img");
  if (
    !card ||
    !image?.naturalWidth ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;

  // Capture the visible crop, excluding the card border and any hover zoom.
  const copy = image.cloneNode(false) as HTMLImageElement;
  copy.loading = "eager";
  origin = {
    id,
    rect: card.getBoundingClientRect(),
    image: copy,
    // The card's own filter (black and white for past events) stays with the photo in flight.
    filter: getComputedStyle(card).filter,
    time: performance.now(),
  };
}

export function useCoverTransition(id: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [start] = useState(() => {
    if (origin?.id === id && performance.now() - origin.time < 5000)
      return origin;
  });

  useLayoutEffect(() => {
    const cover = ref.current;
    const target = cover?.querySelector("img");
    if (!cover || !target || !start || !start.image.animate) return;
    if (origin === start) origin = undefined;

    const { image, rect: from, filter } = start;
    let animation: Animation | undefined;
    let timeout: number | undefined;
    const finish = () => {
      window.clearTimeout(timeout);
      window.removeEventListener("resize", finish);
      window.removeEventListener("scroll", finish);
      animation?.cancel();
      image.remove();
      cover.style.visibility = "";
    };

    // Keep the real cover in the grid so it continues to reserve its space.
    cover.style.visibility = "hidden";
    const frame = requestAnimationFrame(() => {
      const to = target.getBoundingClientRect();
      if (!from.width || !from.height || !to.width || !to.height)
        return finish();

      image.setAttribute("aria-hidden", "true");
      image.className = "cover-flight";
      Object.assign(image.style, {
        position: "fixed",
        left: to.left + "px",
        top: to.top + "px",
        width: to.width + "px",
        height: to.height + "px",
        maxWidth: "none",
        objectFit: "cover",
        pointerEvents: "none",
        zIndex: "59",
        transformOrigin: "top left",
        filter: filter === "none" ? "" : filter,
      });
      document.body.appendChild(image);
      const radius = getComputedStyle(cover).borderRadius;
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      animation = image.animate(
        [
          {
            transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`,
            borderRadius: `${radius} ${radius} 0 0`,
          },
          {
            transform: "translate(0px, 0px) scale(1, 1)",
            borderRadius: radius,
          },
        ],
        { duration: 460, easing: "cubic-bezier(.22,.8,.24,1)", fill: "both" },
      );
      window.addEventListener("resize", finish);
      window.addEventListener("scroll", finish);
      animation.onfinish = () => {
        if (target.complete) return finish();
        timeout = window.setTimeout(finish, 1000);
        target.decode().then(finish, finish);
      };
    });

    return () => {
      cancelAnimationFrame(frame);
      finish();
    };
  }, [start]);

  return { ref, flying: !!start };
}
