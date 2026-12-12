"use client";

import { useTranslations } from "next-intl";
import type { CardEvent } from "../events";
import { EventGrid } from "./EventGrid";
import type { ReactNode } from "react";

export default function EventSections({ events, addEvent }: { events: CardEvent[]; addEvent?: ReactNode }) {
  const t = useTranslations();
  const managing = Boolean(addEvent);
  return (
    <div className="scrolling-div">
      <div className="event-section-heading">
        <h1 className="events-title">{t(managing ? "events" : "myEvents")}</h1>
        {addEvent}
      </div>
      {(["upcoming", "past"] as const).map(period => {
        const items = events.filter(event => (event.open && !event.attended) === (period === "upcoming"));
        return (
          <section key={period} className="events-grid-section">
            <h2 className="detail-section-title">{t(period)}</h2>
            {items.length ? <EventGrid events={items} managing={managing} /> : <p>{t(managing ? "editor.empty" : "noPersonalEvents")}</p>}
          </section>
        );
      })}
    </div>
  );
}
