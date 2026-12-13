"use client";

import { CircleCheck, QrCode } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AccessForm } from "../components/AccessForm";
import { PanelDialog } from "../components/PanelDialog";
import { api, ErrorMessage, refreshAccount, useAccount } from "../components/Session";

type Scan = { claim: string; title: string };
type Attendance = { points: number; alreadyCheckedIn: boolean };

export default function CheckInPage() {
  const [code, setCode] = useState<string>();
  useEffect(() => {
    const readCode = () => setCode(location.hash.slice(1));
    readCode();
    window.addEventListener("hashchange", readCode);
    return () => window.removeEventListener("hashchange", readCode);
  }, []);
  return code === undefined ? null : <CheckIn key={code} code={code} />;
}

function CheckIn({ code }: { code: string }) {
  const user = useAccount();
  const t = useTranslations();
  const locale = useLocale();
  const [scan, setScan] = useState<Scan>();
  const [result, setResult] = useState<Attendance>();
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const started = useRef(false);
  const submitting = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api("attendance", "POST", { code }).then(response => {
      if (response.error) setError(response.error);
      else setScan(response);
    }).catch(() => setError("connectionError"));
  }, [code]);

  useEffect(() => {
    if (!user || !scan || result || error || submitting.current) return;
    submitting.current = true;
    api("attendance", "PATCH", { claim: scan.claim }).then(response => {
      if (response.error) setError(response.error);
      else {
        setResult(response);
        refreshAccount();
      }
    }).catch(() => setError("connectionError"))
      .finally(() => { submitting.current = false; });
  }, [user, scan, result, error]);

  const guest = scan && user === null && !error;
  return (
    <section className="attendance-stage">
      <div className="register-card attendance-result">
        {result ? <CircleCheck size={48} aria-hidden /> : <QrCode size={42} aria-hidden />}
        <h1>{scan?.title || t("eventCheckIn")}</h1>
        {error ? (
          <>
            <ErrorMessage code={error} />
            {(error === "connectionError" || error === "unavailable") && (
              <button className="btn btn--primary" onClick={() => scan ? setError("") : location.reload()}>
                {t("retry")}
              </button>
            )}
          </>
        ) : result ? (
          <>
            <p role="status">{t(result.alreadyCheckedIn ? "errors.checkedIn" : "attendanceConfirmed")}</p>
            {result.points > 0 && (
              <div className="points-highlight-row">
                <span>{t("attendancePoints")}</span>
                <strong className="points-highlight-value">+{t("points", { count: result.points })}</strong>
              </div>
            )}
            <Link href={locale === "en" ? "/my-events?lang=en" : "/my-events"} className="btn btn--primary">
              {t("myEvents")}
            </Link>
          </>
        ) : guest ? (
          <>
            <button className="btn btn--primary" onClick={() => setOpen(true)}>{t("accountAccess")}</button>
            {open && (
              <PanelDialog title={t("accountAccess")} onClose={() => setOpen(false)}>
                <p className="status-box-desc">{t("attendanceLogin", { title: scan.title })}</p>
                <AccessForm onSuccess={() => setOpen(false)} />
              </PanelDialog>
            )}
          </>
        ) : <p role="status">{t("checkingAttendance")}</p>}
      </div>
    </section>
  );
}
