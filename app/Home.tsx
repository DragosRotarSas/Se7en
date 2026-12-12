"use client";
import { usePageEnter } from "./components/coverTransition";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { EventGrid } from "./components/EventGrid";
import { home, SearchBox, updateFilter, useLanguage } from "./components/Site";
import { branches } from "./components/EventParts";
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
            <EventGrid events={matches} />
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
