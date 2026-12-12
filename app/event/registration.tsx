"use client";
import { Capacity } from "../components/EventParts";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EventInfo } from "../events";
import { QrCode, X } from "lucide-react";

// Map the existing API responses to stable message keys without changing its contract.
const errorKeys = new Map<string, string>([
  ["Registration has closed.", "registrationClosedError"],
  ["Enter a name and a valid email address.", "invalidContact"],
  ["This email already has a place or a waitlist entry.", "duplicate"],
  ["Reservation not found.", "notFound"],
  ["Cancellation is closed.", "cannotCancel"],
  ["Already checked in.", "checkedIn"],
  ["Event not found.", "notFound"],
  ["Event service unavailable.", "unavailable"],
  ["Configure the local event keys.", "missingKeys"],
  ["Invalid request.", "invalidRequest"],
]);
export type Pass = {
  status: "REGISTERED" | "WAITLISTED" | "CANCELLED";
  qr: string | null;
};
export default function Registration({
  event: e,
  initialPass,
}: {
  event: EventInfo;
  initialPass: Pass | null;
}) {
  const router = useRouter();
  const [pass, setPass] = useState(initialPass);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);

  const t = useTranslations();
  const full = e.taken >= e.capacity;
  const active = pass && pass.status !== "CANCELLED";
  const waiting = pass?.status === "WAITLISTED";

  const ticket = t("viewQrTicket");

  async function send(method: "POST" | "PATCH" | "DELETE", data: object = {}) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/events/" + e.id + "/registrations", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(errorKeys.get(result.error) ?? "requestFailed");
        if (response.status === 409) router.refresh();
        return;
      }
      setPass({ status: result.status, qr: result.qr });
      router.refresh();
    } catch {
      setError("connectionError");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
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
        {!active && e.open && <p>{t("instructions")}</p>}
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
          {e.open && (
            <form
              className="register-form"
              onSubmit={(ev) => {
                ev.preventDefault();
                void send(
                  "POST",
                  Object.fromEntries(new FormData(ev.currentTarget)),
                );
              }}
            >
              <label className="form-field">
                <span className="form-label">{t("fullName")}</span>
                <input
                  className="form-input"
                  autoComplete="name"
                  name="name"
                  required
                  maxLength={120}
                  placeholder={t("namePlaceholder")}
                />
              </label>
              <label className="form-field">
                <span className="form-label">{t("email")}</span>
                <input
                  className="form-input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={t("emailPlaceholder")}
                  required
                  maxLength={254}
                />
              </label>
              <button
                className={
                  "btn btn--full " + (full ? "btn--waitlist" : "btn--primary")
                }
                disabled={busy}
              >
                {busy ? "…" : full ? t("joinWaitlist") : t("register")}
              </button>
            </form>
          )}
        </>
      )}
      {error && <div role="alert">{t(error)}</div>}
    </div>
  );
}
