"use client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { EventInfo } from "../events";
import {
  Calendar,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Mail,
} from "lucide-react";

const stamp = (date: string) =>
  date.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
const escapeText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
function fold(line: string) {
  let out = "",
    bytes = 0;
  const encoder = new TextEncoder();
  for (const char of line) {
    const len = encoder.encode(char).length;
    if (bytes + len > 75) {
      out += "\r\n ";
      bytes = 1;
    }
    out += char;
    bytes += len;
  }
  return out;
}

export function AddToCalendar({ event }: { event: EventInfo }) {
  const t = useTranslations();
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const { title, startsAt, venue, description } = event;
  // The current Event schema stores only the start. Calendar entries reserve one hour.
  const end = new Date(Date.parse(startsAt) + 3600000).toISOString();
  const google = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: stamp(startsAt) + "/" + stamp(end),
    details: description,
    location: venue,
  });
  const outlook = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    startdt: startsAt,
    enddt: end,
    location: venue,
    body: description,
  });
  function download() {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ROSPIN//Events//EN",
      "BEGIN:VEVENT",
      "UID:event-" + event.id + "@" + location.hostname,
      "DTSTAMP:" + stamp(new Date().toISOString()),
      "DTSTART:" + stamp(startsAt),
      "DTEND:" + stamp(end),
      "SUMMARY:" + escapeText(title),
      "LOCATION:" + escapeText(venue),
      "DESCRIPTION:" + escapeText(description),
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ];
    const url = URL.createObjectURL(
      new Blob([lines.map(fold).join("\r\n")], {
        type: "text/calendar;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "rospin-" + event.id + ".ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={wrap} className="calendar-dropdown-wrap">
      <button
        className="calendar-trigger"
        ref={trigger}
        aria-expanded={open}
        onClick={() => {
          const rect = wrap.current!.getBoundingClientRect();
          setUp(innerHeight - rect.bottom < 210 && rect.top > 210);
          setOpen(!open);
        }}
      >
        <CalendarPlus aria-hidden="true" size={17} />
        {t("addToCalendar")}
        <ChevronDown
          aria-hidden="true"
          size={14}
          className={open ? "calendar-chevron--open" : ""}
        />
      </button>
      {open && (
        <div className={"calendar-menu" + (up ? " calendar-menu--up" : "")}>
          <button onClick={download} className="calendar-menu-item">
            <Calendar aria-hidden="true" size={17} />
            {t("appleCalendar")}
          </button>
          <a
            href={"https://calendar.google.com/calendar/render?" + google}
            target="_blank"
            rel="noopener noreferrer"
            className="calendar-menu-item"
            onClick={() => setOpen(false)}
          >
            <CalendarDays aria-hidden="true" size={17} />
            {t("googleCalendar")}
          </a>
          <a
            href={
              "https://outlook.live.com/calendar/0/deeplink/compose?" + outlook
            }
            target="_blank"
            rel="noopener noreferrer"
            className="calendar-menu-item"
            onClick={() => setOpen(false)}
          >
            <Mail aria-hidden="true" size={17} />
            {t("outlook")}
          </a>
          <div className="waitlist-hint">{t("calendarDuration")}</div>
        </div>
      )}
    </div>
  );
}
