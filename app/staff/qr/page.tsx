"use client";

import QRCode from "qrcode";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { StaffEvent } from "../../../lib/staff";
import { api, ErrorMessage, useAccount } from "../../components/Session";

const path = "staff/qr";

function LiveCode({ event }: { event: StaffEvent }) {
  const locale = useLocale();
  const t = useTranslations();
  const [image, setImage] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let expires = 0;
    let fetching = false;

    async function rotate() {
      fetching = true;
      setImage("");
      const start = Date.now();
      try {
        const code = await api(path, "POST", { eventId: event.id });
        if (stopped) return;
        if (code.error) {
          setError(code.error);
          if (code.error === "unavailable") {
            fetching = false;
            timer = setTimeout(rotate, 3000);
          }
          return;
        }
        const url = new URL("/check-in", code.origin || location.origin);
        if (locale === "en") url.searchParams.set("lang", locale);
        url.hash = code.token;
        const png = await QRCode.toDataURL(url.href, { width: 1024, margin: 4 });
        if (stopped) return;
        expires = start + code.seconds * 1000;
        setError("");
        if (expires > Date.now()) setImage(png);
        fetching = false;
        tick();
      } catch {
        if (stopped) return;
        setError("connectionError");
        fetching = false;
        timer = setTimeout(rotate, 3000);
      }
    }

    function tick() {
      if (fetching || stopped) return;
      clearTimeout(timer);
      const remaining = expires - Date.now();
      if (remaining <= 0) {
        void rotate();
        return;
      }
      setSeconds(Math.ceil(remaining / 1000));
      timer = setTimeout(tick, remaining % 1000 || 1000);
    }

    timer = setTimeout(tick, 0);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [event.id, locale]);

  return (
    <div className="live-code">
      <h1>{event.title}</h1>
      <p>{t("scanToAttend")}</p>
      <div className="display-qr">
        {image ? (
          <img src={image} alt={t("eventCode", { title: event.title })} />
        ) : error ? <ErrorMessage code={error} /> : <p role="status">{t("generatingQr")}</p>}
      </div>
      <div className="qr-countdown">{image && <><span />{t("refreshIn", { seconds })}</>}</div>
    </div>
  );
}

export default function QrPage() {
  const t = useTranslations();
  const locale = useLocale();
  const user = useAccount();
  const requested = useSearchParams().get("event");
  const [events, setEvents] = useState<StaffEvent[]>();
  const [selected, setSelected] = useState(requested || "");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.isStaff) return;
    let active = true;
    api(path).then(result => {
      if (!active) return;
      if (result.error) setError(result.error);
      else setEvents(result);
    }).catch(() => { if (active) setError("connectionError"); });
    return () => { active = false; };
  }, [user?.id, user?.isStaff]);

  const event = events?.length === 1 && !requested
    ? events[0] : events?.find(item => String(item.id) === selected);
  const denied = user !== undefined && !user?.isStaff;
  return (
    <section className="attendance-stage">
      {denied || error ? <ErrorMessage code={denied ? "staffDenied" : error} /> :
        !events ? <p>{t("generatingQr")}</p> :
        !events.length ? <p>{t("noStaffEvents")}</p> : (
          <>
            {!event && <h1>{t("generateQr")}</h1>}
            {(events.length > 1 || !event) && (
              <select className="form-input event-picker" aria-label={t("selectEvent")}
                value={event?.id ?? ""} onChange={e => setSelected(e.target.value)}>
                <option value="" disabled>{t("selectEvent")}</option>
                {events.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {item.venue} · {new Date(item.startsAt).toLocaleString(locale,
                      { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Bucharest" })}
                  </option>
                ))}
              </select>
            )}
            {event && <LiveCode key={event.id} event={event} />}
          </>
        )}
    </section>
  );
}
