"use client";

import { useTranslations } from "next-intl";
import type { CardEvent } from "../events";
import { EventGrid } from "../components/EventGrid";

export default function MyEvents({ events }: { events: CardEvent[] }) {
  const t = useTranslations();
  return (
    <div className="scrolling-div">
      <div className="events-hero-inner"><h1 className="events-title">{t("myEvents")}</h1></div>
      {(["upcoming", "past"] as const).map(period => {
        const items = events.filter(event => (event.open && !event.attended) === (period === "upcoming"));
        return (
          <section key={period} className="events-grid-section">
            <h2 className="detail-section-title">{t(period)}</h2>
            {items.length ? <EventGrid events={items} /> : <p>{t("noPersonalEvents")}</p>}
          </section>
        );
      })}
    </div>
  );
}
