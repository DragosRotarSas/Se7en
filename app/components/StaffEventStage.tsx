"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { eventZone } from "../../lib/event-options";
import type { StaffEvent } from "../../lib/staff";
import { api, ErrorMessage, useAccount } from "./Session";

export function StaffEventStage({ title, action: Action, coordinatorOnly = false }: {
  title: string;
  action: ComponentType<{ event: StaffEvent }>;
  coordinatorOnly?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const user = useAccount();
  const allowed = coordinatorOnly ? user?.isCoordinator : user?.isStaff;
  const denied = user !== undefined && !allowed;
  const path = coordinatorOnly ? "staff/events?for=export" : "staff/events";
  const requested = useSearchParams().get("event");
  const [events, setEvents] = useState<StaffEvent[]>();
  const [selected, setSelected] = useState(requested || "");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    api(path).then(result => {
      if (!active) return;
      if (result.error) setError(result.error);
      else setEvents(result);
    }).catch(() => { if (active) setError("connectionError"); });
    return () => { active = false; };
  }, [user?.id, allowed, path]);

  const event = events?.length === 1 && !requested
    ? events[0] : events?.find(item => String(item.id) === selected);
  const accessError = coordinatorOnly ? "coordinatorOnly" : "staffDenied";
  return (
    <section className="attendance-stage">
      {denied || error ? <ErrorMessage code={denied ? accessError : error} /> :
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
