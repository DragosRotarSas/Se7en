"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ExternalLink, MapPin, Share2 } from "lucide-react";
import { useLanguage } from "../components/Site";
import { branches, DateTile, EventPoints } from "../components/EventParts";
import { CoverGallery } from "./CoverGallery";
import type { EventInfo } from "../events";
import { eventZone, gallery } from "../../lib/event-options";
import Registration from "./registration";
import { FeedbackCard } from "../components/Feedback";
import { AddToCalendar } from "./add-to-calendar";
import {
  useCoverTransition,
  usePageEnter,
} from "../components/coverTransition";

export default function Event({ event: e }: { event: EventInfo }) {
  const { ref: cover, flying } = useCoverTransition(e.id);
  const entering = usePageEnter();
  const { ro } = useLanguage();

  const [copied, setCopied] = useState(false);
  // Two days after the event ends: show only its information.
  const past = e.past;
  const photos = gallery(e);

  const t = useTranslations();
  const date = new Date(e.startsAt);
  const locale = ro ? "ro-RO" : "en-GB";
  const zone = { timeZone: eventZone };
  const city = branches[e.branch || ""] || "ROSPIN";
  const map =
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(e.venue);
  async function share() {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title: e.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      if ((error as Error).name !== "AbortError")
        window.prompt(t("copyLink"), url);
    }
  }
  return (
    <div
      className={
        "detail-page" + (entering ? " page-enter" : "") + (past ? " detail-page--past" : "")
      }
    >
      <div className="detail-grid">
        {/* Invisible copy that sizes the first grid row, so the sidebar starts under the
            title while the real title rides along in the sticky left column. */}
        <div className="detail-title detail-title-spacer" aria-hidden="true">
          {e.title}
        </div>
        <div className="detail-left">
          <h1 className="detail-title">{e.title}</h1>
          <div className="detail-left-body">
            <div
              ref={cover}
              className={"detail-cover-stage" + (flying ? " cover-flying" : "")}
            >
              <CoverGallery key={e.revision} photos={photos.length ? photos : [""]} />
            </div>
            {/* Date and place, together under the cover. */}
            <article className="detail-section-card event-info-card">
              <div className="info-list">
                <div className="info-row">
                  <DateTile startsAt={e.startsAt} />
                  <time dateTime={e.startsAt}>
                    <span className="info-row-primary">
                      {date.toLocaleDateString(locale, {
                        ...zone,
                        dateStyle: "full",
                      })}
                    </span>
                    <br />
                    <span className="info-row-secondary">
                      {date.toLocaleTimeString(locale, {
                        ...zone,
                        timeStyle: "short",
                      })}{" "}
                      (RO) · {t("durationHours", { count: e.duration })}
                    </span>
                  </time>
                  {/* Points sit at the right end of the date row. */}
                  {!past && (
                    <span style={{ marginLeft: "auto", flexShrink: 0 }}>
                      <EventPoints points={e.points} compact />
                    </span>
                  )}
                </div>
                <a className="info-row" href={map} target="_blank" rel="noreferrer">
                  <span className="info-icon-box">
                    <MapPin aria-hidden="true" size={21} />
                  </span>
                  <div>
                    <div className="info-row-primary">
                      {e.branch ? city + ", " + t("romania") : e.venue}
                    </div>
                    {e.branch && (
                      <div className="info-row-secondary">{e.venue}</div>
                    )}
                  </div>
                </a>
              </div>
            </article>
            <article className="detail-section-card">
              <h2 className="detail-section-title">{t("aboutTheEvent")}</h2>
              <p className="detail-description-text">{e.description}</p>
              {e.organizer && <p className="info-row-secondary">{t("organizer")} · {e.organizer}</p>}
            </article>
            {e.agenda.length > 0 && (
              <article className="detail-section-card">
                <h2 className="detail-section-title">{t("agenda")}</h2>
                <ul className="detail-agenda-list">
                  {e.agenda.map((item, i) => (
                    <li className="detail-agenda-item" key={i}>
                      <span className="detail-agenda-dot" />
                      {item}
                    </li>
                  ))}
                </ul>
              </article>
            )}
          </div>
        </div>
        <aside className="detail-sidebar">
          {/* Past events: no spots, registration, status or ticket. */}
          {/* From 30 min before the end, people who checked in can rate the event. */}
          <FeedbackCard eventId={e.id} />
          {!past && <Registration event={e} />}
          <div className="map-card">
            <div className="map-card-head">
              <h3>{t("location")}</h3>
              <a
                className="map-directions-link"
                href={map}
                target="_blank"
                rel="noreferrer"
              >
                {t("openMap")}
                <ExternalLink aria-hidden="true" size={13} />
              </a>
            </div>
            <a
              href={map}
              className="map-preview-visual"
              target="_blank"
              rel="noreferrer"
            >
              <span className="map-pin-icon">
                <MapPin aria-hidden="true" size={17} />
              </span>
              <span className="map-address-caption">{e.venue}</span>
            </a>
          </div>
          <div className={"event-action-row" + (past ? " event-action-row--single" : "")}>
            {!past && <AddToCalendar event={e} />}
            <button className="btn btn--ghost" onClick={share}>
              <Share2 aria-hidden="true" size={17} />
              {copied ? t("linkCopied") : t("share")}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}