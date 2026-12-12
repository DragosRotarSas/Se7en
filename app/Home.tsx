"use client";
import { usePageEnter } from "./components/coverTransition";
import Link from "next/link";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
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
  // The language button only rewrites the URL, so the server title (app/page.tsx)
  // can't follow it; keep the tab title in step from here.
  useEffect(() => {
    document.title = ro ? "Evenimente | ROSPIN" : "Events | ROSPIN";
  }, [ro]);
  const query = params.get("q") || "";
  const branch = params.get("branch") || "";
  const selected = Object.hasOwn(branches, branch) ? branch : "";
  const needle = normalize(query);
  const entering = usePageEnter();
  // All events by default; only upcoming ones, or only past ones (2 days
  // after they end), from the menu.
  const when = ["upcoming", "past"].includes(params.get("when") ?? "")
    ? params.get("when")!
    : "";
  const matches = events.filter(
    (e) =>
      (!when || e.past === (when === "past")) &&
      (!selected || e.branch === selected) &&
      normalize(
        [e.title, e.venue, branches[e.branch || ""]].join(" "),
      ).includes(needle),
  );

  return (
    <div className={"scrolling-div" + (entering ? " page-enter" : "")}>
      <div className="events-hero-inner">
        <h1 className="events-title">{t("eventsTitle")}</h1>
        <SearchBox />
      </div>
      <div className="container">
        {/* Branch chips on the left, which events to show on the right. */}
        <div className="events-toolbar">
          <div className="branch-chips">
            {Object.entries({ "": t("all"), ...branches }).map(([id, name]) => (
              <button
                type="button"
                className={
                  "branch-chip" +
                  (selected === id ? " branch-chip--active" : "")
                }
                aria-pressed={selected === id}
                key={id}
                onClick={() => updateFilter("branch", id)}
              >
                {name}
              </button>
            ))}
          </div>
          <label className="when-select">
            <span className="sr-only">{t("eventsTitle")}</span>
            <select
              value={when}
              onChange={(event) => updateFilter("when", event.target.value)}
            >
              <option value="">{t("allEvents")}</option>
              <option value="upcoming">{t("upcoming")}</option>
              <option value="past">{t("past")}</option>
            </select>
            <ChevronDown size={16} aria-hidden />
          </label>
        </div>
        <div className="events-grid-section">
          {matches.length ? (
            <EventGrid events={matches} />
          ) : (
            <div className="detail-section-card events-empty">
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
