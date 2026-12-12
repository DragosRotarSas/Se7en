"use client";
import { Capacity } from "../components/EventParts";
import { useTranslations } from "next-intl";
import { AccessForm } from "../components/AccessForm";
import { api, ErrorMessage, useAccount } from "../components/Session";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EventInfo } from "../events";
import { QrCode, X } from "lucide-react";

type Pass = {
  status: "REGISTERED" | "WAITLISTED" | "CANCELLED";
  qr: string | null;
};
export default function Registration({ event: e }: { event: EventInfo }) {
  const router = useRouter();
  const user = useAccount();
  const path = "events/" + e.id + "/registrations";
  const [pass, setPass] = useState<Pass | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!user || pass !== undefined) return;
    let active = true;
    api(path).then(result => {
      if (!active) return;
      if (result?.error) setError(result.error);
      else setPass(result);
    }).catch(() => { if (active) setError("connectionError"); });
    return () => { active = false; };
  }, [path, user, pass]);

  const t = useTranslations();
  const full = e.taken >= e.capacity;
  const active = pass && pass.status !== "CANCELLED";
  const waiting = pass?.status === "WAITLISTED";

  const ticket = t("viewQrTicket");

  function showPass({ status, qr }: Pass) {
    setPass({ status, qr });
    setError("");
    router.refresh();
  }

  async function send(method: "POST" | "PATCH" | "DELETE") {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await api(path, method, {});
      if (result.error) {
        setError(result.error);
        if (result.error === "duplicate") setPass(undefined);
        return;
      }
      showPass(result);
    } catch {
      setError("connectionError");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  if (user === undefined || (user && pass === undefined)) {
    return <div className="register-card" aria-busy={!error}><ErrorMessage code={error} /></div>;
  }
  return (
    <div className="register-card" aria-busy={busy}>
      <div className="register-card-head">
        <h2>
          {active
            ? t("myReservation")
            : e.open
              ? t("registration")
              : t("registrationClosed")}
        </h2>
      </div>
      {typeof e.points === "number" && (
        <div className="points-highlight-row">
          <span className="points-highlight-label">
            {t("attendancePoints")}
          </span>
          <span className="points-highlight-value">
            +{e.points} {t("pointsShort")}
          </span>
        </div>
      )}
      <Capacity event={e} waiting={e.waiting} />
      {active ? (
        <>
          <div
            role="status"
            className={"status-box status-box--" + pass.status.toLowerCase()}
          >
            <div className="status-box-title">
              {waiting ? t("waiting") : t("confirmed")}
            </div>
            <p className="status-box-desc">
              {waiting
                ? t("waitlistInstructions")
                : pass.qr
                  ? t("admissionInstructions")
                  : t("ticketExpired")}
            </p>
          </div>
          <div className="register-actions">
            {pass.qr && (
              <>
                <button
                  className="btn btn--primary"
                  onClick={() => preview.current?.showModal()}
                >
                  <QrCode aria-hidden="true" size={17} />
                  {ticket}
                </button>
                <dialog ref={preview} aria-label={ticket}>
                  <div className="directory pass">
                    <button
                      className="nav-link"
                      onClick={() => preview.current?.close()}
                    >
                      {t("close")} <X aria-hidden="true" size={17} />
                    </button>
                    <strong>{e.title}</strong>
                    <img className="qr-white-frame" src={pass.qr} alt="QR" />
                    <a
                      className="btn btn--primary"
                      download={"rospin-" + e.id + ".png"}
                      href={pass.qr}
                    >
                      {t("downloadTicket")}
                    </a>
                  </div>
                </dialog>
              </>
            )}
            {waiting && (
              <button
                className="btn btn--primary"
                disabled={busy}
                onClick={() => send("PATCH")}
              >
                {t("refreshStatus")}
              </button>
            )}
            {e.open && (
              <button
                className="btn btn--danger-ghost"
                disabled={busy}
                onClick={() => {
                  if (confirm(t("cancelThisReservation"))) void send("DELETE");
                }}
              >
                {waiting ? t("leaveWaitlist") : t("cancelRegistration")}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {pass?.status === "CANCELLED" && (
            <div role="status">{t("reservationCancelled")}</div>
          )}
          {e.open && (user ? (
            <div className="register-form">
              <p className="status-box-desc">{user.name} · {user.email}</p>
              <button
                className={"btn btn--full " + (full ? "btn--waitlist" : "btn--primary")}
                disabled={busy}
                onClick={() => send("POST")}
              >
                {full ? t("joinWaitlist") : t("register")}
              </button>
            </div>
          ) : (
            <AccessForm path={path} onSuccess={showPass} waitlist={full}
              submitLabel={full ? t("joinWaitlist") : t("register")} />
          ))}
        </>
      )}
      <ErrorMessage code={error} />
    </div>
  );
}
