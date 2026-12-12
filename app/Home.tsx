"use client";
import { rememberCover, usePageEnter } from "./components/coverTransition";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { CalendarDays, MapPin } from "lucide-react";
import { home, SearchBox, updateFilter, useLanguage } from "./components/Site";
import { branches, Cover, DateTile, Capacity } from "./components/EventParts";
import type { CardEvent } from "./events";
function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[-_]/g, " ")
    .trim();
}

export default function Home({ events }: { events: CardEvent[] }) {
  const { ro } = useLanguage();
  const t = useTranslations();
  const params = useSearchParams();
  const query = params.get("q") || "";
  const branch = params.get("branch") || "";
  const selected = Object.hasOwn(branches, branch) ? branch : "";
  const needle = normalize(query);
  const entering = usePageEnter();
  const matches = events.filter(
    (e) =>
      (!selected || e.branch === selected) &&
      normalize(
        [e.title, e.venue, branches[e.branch || ""]].join(" "),
      ).includes(needle),
  );

  return (
    <div className={"scrolling-div" + (entering ? " page-enter" : "")}>
      <div className="events-hero-inner">
        <h1 className="events-title">{t("eventsTitle")}</h1>
        <SearchBox mobile />
      </div>
      <div className="container">
        <div className="branch-chips">
          {Object.entries({ "": t("all"), ...branches }).map(([id, name]) => (
            <button
              type="button"
              className={
                "branch-chip" + (selected === id ? " branch-chip--active" : "")
              }
              aria-pressed={selected === id}
              key={id}
              onClick={() => updateFilter("branch", id)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="events-grid-section">
          {matches.length ? (
            <div className="events-grid">
              {matches.map((e) => (
                <EventCard key={e.id} event={e} ro={ro} />
              ))}
            </div>
          ) : (
            <div className="detail-section-card">
              <h2 className="detail-section-title">
                {events.length ? t("noMatches") : t("empty")}
              </h2>
              {events.length > 0 && (
                <Link className="btn btn--ghost" href={home(ro)}>
                  {t("clearFilters")}
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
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
