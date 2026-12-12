"use client";
import { SeatCount } from "../components/EventParts";
import { useTranslations } from "next-intl";
import { AccessForm } from "../components/AccessForm";
import { api, ErrorMessage, useAccount } from "../components/Session";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EventInfo } from "../events";
import OrbitTicket from "./OrbitTicket";

type Pass = {
  status: "REGISTERED" | "WAITLISTED" | "CANCELLED" | "CHECKED_IN";
  orbit: string | null;
};
export default function Registration({ event: e }: { event: EventInfo }) {
  const router = useRouter();
  const user = useAccount();
  const path = "events/" + e.id + "/registrations";
  const [pass, setPass] = useState<Pass | null>();
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Guests see a single button first; the sign-in form opens when they press it.
  const [joining, setJoining] = useState(false);
  const accessForm = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (joining) accessForm.current?.querySelector("input")?.focus();
  }, [joining]);
  const inFlight = useRef(false);
  const ticketOpen = useRef(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    let timer: number | undefined;
    // Same as the account: a failed load tries again by itself instead of staying empty.
    const retry = (code: string) => {
      setError(code);
      timer = window.setTimeout(() => setReload(n => n + 1), 2000);
    };
    api(path).then(result => {
      if (!active || ticketOpen.current || inFlight.current) return;
      if (result?.error) {
        if (["connectionError", "unavailable", "requestFailed"].includes(result.error)) retry(result.error);
        else setError(result.error);
      }
      else { setPass(result); setError(""); }
    }).catch(() => { if (active) retry("connectionError"); });
    return () => { active = false; window.clearTimeout(timer); };
  }, [path, user, reload]);

  const t = useTranslations();
  const full = e.taken >= e.capacity;
  const active = pass && pass.status !== "CANCELLED";
  const waiting = pass?.status === "WAITLISTED";

  function showPass({ status, orbit }: Pass) {
    setPass({ status, orbit });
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
        if (result.error === "duplicate" || result.error === "checkedIn") setReload(n => n + 1);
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
  if (pass?.status === "CHECKED_IN") {
    return <div className="register-card" role="status">{t("attendanceConfirmed")}</div>;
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
      <div className="capacity-block">
        <div className="capacity-row"><SeatCount event={e} /></div>
      </div>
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
                : pass.orbit
                  ? t("admissionInstructions")
                  : t("ticketExpired")}
            </p>
          </div>
          <div className="register-actions">
            {pass.orbit && (
              <OrbitTicket code={pass.orbit} path={path} onOpenChange={open => {
                ticketOpen.current = open;
                if (!open) setReload(n => n + 1);
              }} />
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
            joining ? (
              <div ref={accessForm}>
                <AccessForm path={path} onSuccess={showPass} waitlist={full}
                  submitLabel={full ? t("joinWaitlist") : t("register")} />
              </div>
            ) : (
              <button
                className={"btn btn--full " + (full ? "btn--waitlist" : "btn--primary")}
                onClick={() => setJoining(true)}
              >
                {t("participate")}
              </button>
            )
          ))}
        </>
      )}
      <ErrorMessage code={error} />
    </div>
  );
}
