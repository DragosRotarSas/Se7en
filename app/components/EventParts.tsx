"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Orbit } from "lucide-react";
import type { CardEvent } from "../events";
import { eventZone as timeZone } from "../../lib/event-options";
export { branches } from "../../lib/event-options";

export function Cover({
  src,
  compact = false,
}: {
  src: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed)
    return (
      <div className="cover-fallback">
        <Orbit size={compact ? 64 : 100} aria-hidden />
        ROSPIN
      </div>
    );
  return (
    <img
      src={src}
      className="event-cover"
      alt=""
      loading={compact ? "lazy" : "eager"}
      ref={(el) => {
        if (el?.complete && !el.naturalWidth) setFailed(true);
      }}
      onError={() => setFailed(true)}
    />
  );
}
export function DateTile({ startsAt }: { startsAt: string }) {
  const date = new Date(startsAt);
  const locale = useLocale() === "ro" ? "ro-RO" : "en-GB";
  return (
    <div className="date-tile" aria-hidden="true">
      <span className="date-tile-month">
        {date.toLocaleDateString(locale, { timeZone, month: "short" })}
      </span>
      <span className="date-tile-day">
        {date.toLocaleDateString(locale, { timeZone, day: "numeric" })}
      </span>
    </div>
  );
}
export function EventPoints({ points, compact = false }: {
  points: CardEvent["points"];
  compact?: boolean;
}) {
  const t = useTranslations();
  if (typeof points !== "number") return null;
  return (
    <span className="pill pill--points" title={t("attendancePoints")}>
      {points} {t(compact ? "pointsShort" : "points")}
    </span>
  );
}

export function SeatCount({ event }: { event: CardEvent }) {
  const t = useTranslations();
  const count = event.open ? Math.max(0, event.capacity - event.taken) : event.taken;
  return <span>{t(event.open ? "spotsLeft" : "spotsTaken", { count, total: event.capacity })}</span>;
}
