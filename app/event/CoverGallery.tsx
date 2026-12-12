"use client";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Cover } from "../components/EventParts";

// The event's photos, one at a time. Arrows, dots and swiping only appear when
// there is more than one photo; with a single photo this is just the cover.
export function CoverGallery({ photos }: { photos: string[] }) {
  const t = useTranslations();
  const [index, setIndex] = useState(0);
  const swipeStart = useRef<number | null>(null);
  const many = photos.length > 1;
  const go = (step: number) =>
    setIndex((i) => (i + step + photos.length) % photos.length);

  return (
    <div
      className={"cover-gallery" + (many ? " cover-gallery--many" : "")}
      onPointerDown={(event) => {
        if (many && event.pointerType !== "mouse") swipeStart.current = event.clientX;
      }}
      onPointerUp={(event) => {
        if (swipeStart.current === null) return;
        const distance = event.clientX - swipeStart.current;
        swipeStart.current = null;
        if (Math.abs(distance) > 40) go(distance < 0 ? 1 : -1);
      }}
      onPointerCancel={() => (swipeStart.current = null)}
    >
      {photos.map((src, i) => (
        <div
          key={i}
          className={"cover-slide" + (i === index ? " is-active" : "")}
          aria-hidden={i !== index}
        >
          <Cover src={src} />
        </div>
      ))}
      {many && (
        <>
          <button
            type="button"
            className="cover-arrow cover-arrow--prev"
            aria-label={t("previousPhoto")}
            onClick={() => go(-1)}
          >
            <ChevronLeft size={20} aria-hidden />
          </button>
          <button
            type="button"
            className="cover-arrow cover-arrow--next"
            aria-label={t("nextPhoto")}
            onClick={() => go(1)}
          >
            <ChevronRight size={20} aria-hidden />
          </button>
          <div className="cover-dots">
            {photos.map((_, i) => (
              <button
                key={i}
                type="button"
                className={"cover-dot" + (i === index ? " is-active" : "")}
                aria-label={t("photoNumber", { number: i + 1, total: photos.length })}
                aria-current={i === index}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
