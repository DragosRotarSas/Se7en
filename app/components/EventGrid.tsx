"use client";
import { rememberCover } from "./coverTransition";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, MapPin } from "lucide-react";
import { Cover, DateTile, Capacity } from "./EventParts";
import type { CardEvent } from "../events";

export function EventGrid({ events }: { events: CardEvent[] }) {
  const ro = useLocale() === "ro";
  return (
    <div className="events-grid">
      {events.map(event => <EventCard key={event.id} event={event} ro={ro} />)}
    </div>
  );
}

function EventCard({ event: e, ro }: { event: CardEvent; ro: boolean }) {
  const t = useTranslations();
  const date = new Date(e.startsAt);
  const format = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(ro ? "ro-RO" : "en-GB", {
      ...opts,
      timeZone: "Europe/Bucharest",
    }).format(date);
  return (
    <Link
      className="event-card"
      onNavigate={() => rememberCover(e.id)}
      href={"/event/" + e.id + (ro ? "" : "?lang=en")}
      aria-label={e.title}
    >
      <div id={`card-cover-${e.id}`} className="event-card-media">
        <Cover src={e.thumbnail} compact />
        <div className="event-card-media-overlay" />
        <div className="event-card-badges-top">
          {typeof e.points === "number" && (
            <span className="pill pill--points">
              +{e.points} {t("points")}
            </span>
          )}
        </div>
      </div>
      <div className="event-card-body">
        <div className="event-card-head">
          <DateTile startsAt={e.startsAt} />
          <div className="event-card-title-group">
            <h2 className="event-card-title">{e.title}</h2>
            <div className="event-card-meta">
              <time className="event-card-meta-row" dateTime={e.startsAt}>
                <CalendarDays size={14} aria-hidden />
                <span>
                  {format({ dateStyle: "medium", timeStyle: "short" })}
                </span>
              </time>
              <div className="event-card-meta-row">
                <MapPin size={14} aria-hidden />
                <span>{e.venue}</span>
              </div>
            </div>
          </div>
        </div>
        <Capacity event={e} />{" "}
      </div>
    </Link>
  );
}
