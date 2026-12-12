"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorMessage, useAccount } from "../components/Session";
import type { CardEvent } from "../events";
import EventSections from "../components/EventSections";

export default function Page() {
  const user = useAccount();
  const router = useRouter();
  const [events, setEvents] = useState<CardEvent[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (user === null) return router.replace("/");
    if (!user) return;
    api("account?events").then(result => {
      if (result.error) setError(result.error);
      else setEvents(result);
    }).catch(() => setError("connectionError"));
  }, [router, user]);

  return events ? <EventSections events={events} /> : <ErrorMessage code={error} />;
}
