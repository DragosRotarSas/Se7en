"use client";

import { CircleUserRound, CalendarDays, LogOut, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { api, clearSession, ErrorMessage, useAccount } from "./Session";

import { AccessForm } from "./AccessForm";

export function AccountButton() {
  const user = useAccount();
  const t = useTranslations();
  const locale = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    try {
      const result = await api("account", "POST", { mode: "logout" });
      if (result.error) setError(result.error);
      else clearSession();
    } catch {
      setError("connectionError");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="nav-link account-trigger" disabled={user === undefined} aria-haspopup="dialog"
        aria-label={t(user ? "profile" : "login")} onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
        {user ? <CircleUserRound size={25} aria-hidden /> : t("login")}
      </button>
      <dialog ref={dialog} aria-labelledby="account-title" onClose={() => {
        setError("");
        setOpen(false);
      }}>
        <div className="register-form account-panel">
          <div className="account-heading">
            <h2 id="account-title">{user ? user.name : t("accountAccess")}</h2>
            <button type="button" className="nav-link" aria-label={t("close")}
              onClick={() => dialog.current?.close()}><X size={18} /></button>
          </div>
          {user ? (
            <>
              <div className="points-highlight-row">
                <span className="points-highlight-label">{t("totalPoints")}</span>
                <strong className="points-highlight-value">{user.points}</strong>
              </div>
              <a className="btn btn--primary" target="_blank" rel="noopener"
                href={locale === "en" ? "/my-events?lang=en" : "/my-events"}>
                <CalendarDays size={18} /> {t("myEvents")}
              </a>
              <ErrorMessage code={error} />
              <button className="btn btn--ghost" disabled={busy} onClick={logout}>
                <LogOut size={17} /> {t("logout")}
              </button>
            </>
          ) : open && (
            <AccessForm onSuccess={() => dialog.current?.close()} />
          )}
        </div>
      </dialog>
    </>
  );
}
