"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { BranchScope } from "../../../lib/event-options";
import { api, ErrorMessage, useAccount } from "../../components/Session";
import EventSections from "../../components/EventSections";
import type { CardEvent, EventInfo } from "../../events";
import EventEditor from "./EventEditor";
import "./manage.css";

type View = { readOnly?: boolean; scope: BranchScope; events?: CardEvent[]; event?: EventInfo };

export default function ManagementPage() {
  const account = useAccount();
  const t = useTranslations();
  const edit = useSearchParams().get("edit");
  if (account === undefined) return <p>{t("loadingEvents")}</p>;
  if (!account?.isCoordinator) return <div className="attendance-stage"><ErrorMessage code="coordinatorOnly" /></div>;
  return <Workspace key={account.id + ":" + edit} edit={edit} />;
}

function Workspace({ edit }: { edit: string | null }) {
  const t = useTranslations();
  const en = useLocale() === "en";
  const router = useRouter();
  const [view, setView] = useState<View>();
  const [error, setError] = useState("");
  const path = "manage/events" + (edit && edit !== "new" ? "?id=" + encodeURIComponent(edit) : "");
  const back = "/staff/manage" + (en ? "?lang=en" : "");

  useEffect(() => {
    const controller = new AbortController();
    api(edit === "new" ? path + "?scope" : path, "GET", undefined, controller.signal).then(result => {
      if (result.error) setError(result.error);
      else setView(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError("connectionError");
    });
    return () => controller.abort();
  }, [edit, path]);

  if (error) return (
    <div className="attendance-stage">
      <ErrorMessage code={error} />
      <Link href={back} className="btn btn--ghost">{t("events")}</Link>
    </div>
  );
  if (!view) return <p role="status">{t("loadingEvents")}</p>;
  if (edit) return (
    <EventEditor event={view.event} readOnly={!!view.readOnly} scope={view.scope} path={path}
      onExit={() => router.replace(back)} />
  );
  return (
    <EventSections events={view.events ?? []} addEvent={
      <Link className="btn btn--primary" href={"/staff/manage?edit=new" + (en ? "&lang=en" : "")}>
        <Plus size={18} aria-hidden />{t("editor.add")}
      </Link>
    } />
  );
}
