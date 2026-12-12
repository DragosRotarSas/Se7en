"use client";
import { rememberCover } from "./coverTransition";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, MapPin, Settings, Users } from "lucide-react";
import { Cover, DateTile, EventPoints, SeatCount } from "./EventParts";
import { eventZone } from "../../lib/event-options";
import type { CardEvent } from "../events";

export function EventGrid({ events, managing = false }: { events: CardEvent[]; managing?: boolean }) {
  const ro = useLocale() === "ro";
  return (
    <div className="events-grid">
      {events.map(event => <EventCard key={event.id} event={event} ro={ro} managing={managing} />)}
    </div>
  );
}

function EventCard({ event: e, ro, managing }: { event: CardEvent; ro: boolean; managing: boolean }) {
  const t = useTranslations();
  const date = new Date(e.startsAt);
  const format = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(ro ? "ro-RO" : "en-GB", {
      ...opts,
      timeZone: eventZone,
    }).format(date);
  return (
    <Link
      className={"event-card" + (e.past ? " event-card--past" : "")}
      onNavigate={managing ? undefined : () => rememberCover(e.id)}
      href={managing ? "/staff/manage?edit=" + e.id + (ro ? "" : "&lang=en")
        : "/event/" + e.id + (ro ? "" : "?lang=en")}
      aria-label={managing ? t("editor.open", { title: e.title }) : e.title}
    >
      <div id={`card-cover-${e.id}`} className="event-card-media">
        <Cover key={e.thumbnail} src={e.thumbnail} compact />
        <div className="event-card-media-overlay" />
        {managing && <span className="date-tile edit-tile"><Settings size={23} aria-hidden /></span>}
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
              {/* Spots under the date and place; points at the end of this last line.
                  Past events (2 days after they end) show neither. */}
              {!e.past && (
                <div className="event-card-meta-row">
                  <Users size={14} aria-hidden />
                  <SeatCount event={e} />
                  <EventPoints points={e.points} />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}