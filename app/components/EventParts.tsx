"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Orbit } from "lucide-react";
import type { CardEvent } from "../events";

export const branches: Record<string, string> = {
  BUCURESTI: "București",
  CLUJ_NAPOCA: "Cluj-Napoca",
  TIMISOARA: "Timișoara",
  PITESTI: "Pitești",
  BUZAU: "Buzău",
};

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
  const timeZone = "Europe/Bucharest";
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
      +{points} {t(compact ? "pointsShort" : "points")}
    </span>
  );
}

export function Capacity({
  event: e,
  waiting,
}: {
  event: CardEvent;
  waiting?: number;
}) {
  const t = useTranslations();
  const free = Math.max(0, e.capacity - e.taken);
  return (
    <div className="capacity-block">
      {/* One line: spots left while registration is open, spots taken after. */}
      <div className="capacity-row">
        <span>
          {e.open
            ? t("spotsLeft", { count: free, total: e.capacity })
            : t("spotsTaken", { count: e.taken, total: e.capacity })}
        </span>
      </div>

    </div>
  );
}
