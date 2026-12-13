"use client";

import { FileDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { StaffEvent } from "../../../lib/staff";
import { api, ErrorMessage } from "../../components/Session";
import { StaffEventStage } from "../../components/StaffEventStage";

function DownloadAttendance({ event }: { event: StaffEvent }) {
  const t = useTranslations();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const file = await api(`events/${event.id}/attendance?lang=${locale}`);
      if (!(file instanceof Blob)) return setError(file.error || "requestFailed");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = `rospin-${event.id}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      setError("connectionError");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{event.title}</h1>
      <p className="status-box-desc">{t("csv.description")}</p>
      <button className="btn btn--primary" disabled={busy} onClick={download}>
        <FileDown size={18} aria-hidden /> {t(busy ? "csv.preparing" : "csv.download")}
      </button>
      <ErrorMessage code={error} />
    </>
  );
}

export default function ExportPage() {
  const t = useTranslations();
  return <StaffEventStage coordinatorOnly title={t("exportEvent")} action={DownloadAttendance} />;
}
