"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ExternalLink,
  Mail,
  MapPin,
  QrCode,
  Share2,
} from "lucide-react";
import { home, useLanguage } from "../components/Site";
import { branches, Cover, DateTile } from "../components/EventParts";
import type { EventInfo } from "../events";
import Registration from "./registration";
import { AddToCalendar } from "./add-to-calendar";
export default function Event({ event: e }: { event: EventInfo }) {
  const { ro } = useLanguage();

  const [copied, setCopied] = useState(false);

  const [hasQr, setHasQr] = useState(false);
  const [lookup, setLookup] = useState(0);
  const t = useTranslations();
  const date = new Date(e.startsAt);
  const locale = ro ? "ro-RO" : "en-GB";
  const zone = { timeZone: "Europe/Bucharest" };
  const city = branches[e.branch || ""] || "ROSPIN";
  const map =
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(e.venue);
  const full = e.taken >= e.capacity;
  const status = !e.open
    ? t("registrationClosed")
    : full
      ? t("waitlist")
      : t("registrationOpen");
  function retrieve() {
    setLookup((n) => n + 1);
  }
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
    <div className="detail-page">
      <div className="detail-back-row">
        <Link className="back-link" href={home(ro)}>
          <ArrowLeft aria-hidden="true" size={17} />
          {t("allEvents")}
        </Link>
        <button className="btn btn--ghost btn--sm" onClick={retrieve}>
          <QrCode aria-hidden size={17} />
          {hasQr ? t("viewQrTicket") : t("myTicket")}
        </button>
      </div>
      <div className="detail-grid">
        <div className="detail-left">
          <div className="detail-cover-stage">
            <Cover src={e.thumbnail} />
            <div className="detail-cover-badges">
              <span className="pill pill--neutral">
                <span className="status-dot" />
                {city}
              </span>
              {typeof e.points === "number" ? (
                <span className="pill pill--points">
                  +{e.points} {t("points")}
                </span>
              ) : (
                <span
                  className={
                    "pill pill--" +
                    (!e.open ? "neutral" : full ? "waitlist" : "registered")
                  }
                >
                  {status}
                </span>
              )}
            </div>
          </div>
          <article className="detail-section-card">
            <h2 className="detail-section-title">{t("aboutTheEvent")}</h2>
            <p className="detail-description-text">{e.description}</p>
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
          <div className="detail-note-banner">{t("reservationNote")}</div>
        </div>
        <aside className="detail-sidebar">
          <h1 className="detail-title">{e.title}</h1>
          <div className="organizer-row">
            <div className="organizer-left">
              <span className="organizer-badge">RS</span>
              <div>
                <div className="organizer-name">
                  {e.organizer || "ROSPIN" + (e.branch ? " " + city : "")}
                </div>
                <div className="organizer-sub">{t("organizer")}</div>
              </div>
            </div>
            <a
              className="nav-link"
              aria-label={t("contact")}
              href="mailto:contact@rospin.org"
            >
              <Mail aria-hidden="true" size={17} />
            </a>
          </div>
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
                  · {t("bucharestTime")}
                </span>
              </time>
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
          <Registration event={e} lookup={lookup} onQr={setHasQr} />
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
          <div className="event-action-row">
            <AddToCalendar event={e} />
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
