"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { api, ErrorMessage } from "./Session";

function ContactFields({ includeName = true, busy, onEmailEdit }: {
  includeName?: boolean;
  busy: boolean;
  onEmailEdit: (email: string) => void;
}) {
  const t = useTranslations();
  return (
    <>
      {/* The email stays first; the name appears under it when creating an account. */}
      <label className="form-field">
        <span className="form-label">{t("email")}</span>
        <input className="form-input" name="email" type="email" autoComplete="email" readOnly={busy}
          placeholder={t("emailPlaceholder")} required maxLength={254}
          onChange={(event) => onEmailEdit(event.target.value)} />
      </label>
      {includeName && (
        <label className="form-field">
          <span className="form-label">{t("fullName")}</span>
          <input className="form-input" autoComplete="name" name="name" autoFocus
            required maxLength={120} placeholder={t("namePlaceholder")} />
        </label>
      )}
    </>
  );
}

function PasswordField({ creating = false }: { creating?: boolean }) {
  const t = useTranslations();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={id}>{t("password")}</label>
      <div className="password-field">
        <input id={id} className="form-input" name="password" required
          type={visible ? "text" : "password"} autoFocus={!creating}
          autoCapitalize="none" spellCheck={false} minLength={creating ? 8 : undefined}
          autoComplete={creating ? "new-password" : "current-password"} />
        <button type="button" className="password-toggle" aria-controls={id}
          aria-label={t(visible ? "hidePassword" : "showPassword")}
          onMouseDown={event => event.preventDefault()}
          onClick={() => setVisible(value => !value)}>
          <Icon size={18} aria-hidden />
        </button>
      </div>
      {creating && <small>{t("errors.passwordLength")}</small>}
    </div>
  );
}

type Props<T> = {
  path?: string;
  onSuccess: (result: T) => void;
  submitLabel?: string;
  waitlist?: boolean;
};

export function AccessForm<T>({ path = "account", onSuccess, submitLabel, waitlist }: Props<T>) {
  const t = useTranslations();
  const [step, setStep] = useState<"email" | "login" | "signup">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const first = step === "email";
  const creating = step === "signup";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const result = await api(first ? "account" : path, "POST", { ...fields, mode: step });
      if (result.error) {
        if (result.error === "emailTaken") {
          setEmail(String(fields.email ?? "").trim());
          setStep("login");
        }
        setError(result.error);
      } else if (first) {
        setEmail(String(fields.email ?? "").trim());
        setStep(result.next);
      } else {
        onSuccess(result);
      }
    } catch {
      setError("connectionError");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="register-form" onSubmit={submit} aria-busy={busy}>
      {submitLabel && first && (
        <p className="status-box-desc">{t("instructions")}</p>
      )}
      {/* Editing the email after continuing goes back to the first step. */}
      <ContactFields includeName={creating} busy={busy} onEmailEdit={(value) => {
        if (!first && value.trim() !== email) {
          setStep("email");
          setError("");
        }
      }} />
      {!first && <PasswordField key={step} creating={creating} />}
      <ErrorMessage code={error} />
      <button className={"btn btn--full " + (!first && waitlist ? "btn--waitlist" : "btn--primary")}
        disabled={busy}>
        {first ? t("continue") : submitLabel ?? t(step)}
      </button>
    </form>
  );
}