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
      <div className="capacity-row">
        <span>
          {e.taken} / {e.capacity} {t("bookedSuffix")}
        </span>
        {e.open && <span>{t("availability", { count: free })}</span>}
      </div>
      <div
        role="progressbar"
        aria-label={t("booked")}
        aria-valuenow={Math.min(e.taken, e.capacity)}
        aria-valuemin={0}
        aria-valuemax={e.capacity}
        className="capacity-bar"
      >
        <div
          className={"capacity-fill" + (free ? "" : " capacity-fill--full")}
          style={{ width: Math.min(100, (e.taken * 100) / e.capacity) + "%" }}
        />
      </div>
      {waiting !== undefined && !free && (
        <div className="capacity-row capacity-row--muted">
          {t("waitlistLabel")}: {waiting}
        </div>
      )}
    </div>
  );
}
