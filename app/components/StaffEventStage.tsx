"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { eventZone } from "../../lib/event-options";
import type { StaffEvent } from "../../lib/staff";
import { api, ErrorMessage, useAccount } from "./Session";

export function StaffEventStage({ title, action: Action }: {
  title: string;
  action: ComponentType<{ event: StaffEvent }>;
}) {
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
    api("staff/events").then(result => {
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
        !events ? <p>{t("loadingEvents")}</p> :
        !events.length ? <p>{t("noStaffEvents")}</p> : (
          <>
            {!event && <h1>{title}</h1>}
            {(events.length > 1 || !event) && (
              <select className="form-input event-picker" aria-label={t("selectEvent")}
                value={event?.id ?? ""} onChange={e => setSelected(e.target.value)}>
                <option value="" disabled>{t("selectEvent")}</option>
                {events.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {item.venue} · {new Date(item.startsAt).toLocaleString(locale,
                      { dateStyle: "medium", timeStyle: "short", timeZone: eventZone })}
                  </option>
                ))}
              </select>
            )}
            {event && <Action key={event.id} event={event} />}
          </>
        )}
    </section>
  );
}
