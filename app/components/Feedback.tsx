"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { PanelDialog } from "./PanelDialog";
import { api, ErrorMessage, useAccount } from "./Session";

type Answer = { rating: number | null; comment: string };

/** Five stars and an optional comment. Calls onSaved once the answer is stored. */
function FeedbackForm({ eventId, initial, onSaved, children }: {
  eventId: number;
  initial?: Answer;
  onSaved: (answer: Answer) => void;
  children?: ReactNode;
}) {
  const t = useTranslations();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const answered = !!initial?.rating;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!rating || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api("feedback", "POST", { eventId, rating, comment });
      if (result?.error) return setError(result.error);
      onSaved({ rating, comment: comment.trim() });
    } catch {
      setError("connectionError");
    } finally {
      setBusy(false);
    }
  }

  const shown = hover || rating;
  return (
    <form className="register-form feedback-form" onSubmit={submit}>
      <div className="feedback-stars" role="radiogroup" aria-label={t("feedbackRating")}
        onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((value) => (
          <button key={value} type="button" role="radio" aria-checked={rating === value}
            aria-label={t("feedbackStars", { count: value })}
            className={"feedback-star" + (value <= shown ? " feedback-star--on" : "")}
            onMouseEnter={() => setHover(value)} onClick={() => setRating(value)}>
            <Star size={30} aria-hidden fill={value <= shown ? "currentColor" : "none"} />
          </button>
        ))}
      </div>
      <label className="form-field">
        <span className="form-label">{t("feedbackComment")}</span>
        <textarea className="form-input feedback-comment" rows={3} maxLength={1000}
          placeholder={t("feedbackPlaceholder")} value={comment}
          onChange={(event) => setComment(event.target.value)} />
      </label>
      <ErrorMessage code={error} />
      <button className="btn btn--primary" disabled={!rating || busy}>
        {t(answered ? "feedbackUpdate" : "feedbackSend")}
      </button>
      {children}
    </form>
  );
}

/**
 * Site-wide prompt for attended events that have ended (or are about to). Shows the most
 * recent one; once it is answered or closed, the next one (if any) follows right away.
 * Closing without answering is remembered, so that event isn't asked about again.
 */
export function FeedbackPrompt() {
  const t = useTranslations();
  const user = useAccount();
  const path = usePathname();
  const [pending, setPending] = useState<{ eventId: number; title: string } | null>(null);
  const [sent, setSent] = useState(false);
  const check = useRef<() => void>(() => {});

  useEffect(() => {
    if (!user) return setPending(null);
    let cancelled = false;
    let asking = false;
    check.current = () => {
      if (cancelled || asking || document.visibilityState !== "visible") return;
      asking = true;
      api("feedback").then((result) => {
        if (!cancelled) setPending((current) => current ?? result?.pending ?? null);
      }, () => {}).finally(() => {
        asking = false;
      });
    };
    const onVisible = () => check.current();
    check.current();
    // Also ask when someone comes back to a tab left open during the event.
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user]);

  // On the event's own page the card there asks instead.
  const ownPage = !!pending && path === "/event/" + pending.eventId;
  useEffect(() => {
    if (ownPage) setPending(null);
  }, [ownPage]);

  // Not over the scanner or check-in flow.
  if (!pending || ownPage || path.startsWith("/staff") || path.startsWith("/check-in")) return null;

  async function close() {
    const event = pending;
    setPending(null);
    setSent(false);
    if (!sent && event) await api("feedback", "POST", { eventId: event.eventId, skip: true }).catch(() => {});
    // Then the next event waiting for feedback, if there is one.
    check.current();
  }

  return (
    <PanelDialog key={pending.eventId}
      title={sent ? t("feedbackThanks") : t("feedbackTitle", { title: pending.title })}
      onClose={close}>
      {sent ? (
        <p className="feedback-note">{t("feedbackThanksText")}</p>
      ) : (
        <>
          <p className="feedback-note">{t("feedbackIntro")}</p>
          <FeedbackForm eventId={pending.eventId} onSaved={() => setSent(true)}>
            <button type="button" className="btn btn--ghost"
              onClick={(event) => event.currentTarget.closest("dialog")?.close()}>
              {t("feedbackLater")}
            </button>
          </FeedbackForm>
        </>
      )}
    </PanelDialog>
  );
}

/** On the event page: rate the event, or change the rating, while feedback is open. */
export function FeedbackCard({ eventId }: { eventId: number }) {
  const t = useTranslations();
  const user = useAccount();
  const [state, setState] = useState<(Answer & { open: boolean }) | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return setState(null);
    let cancelled = false;
    api("feedback?event=" + eventId).then((result) => {
      if (!cancelled && !result?.error) setState(result);
    }, () => {});
    return () => {
      cancelled = true;
    };
  }, [user, eventId]);

  if (!state?.open) return null;
  return (
    <div className="register-card feedback-card">
      <div className="register-card-head">
        <h2>{t("feedbackCardTitle")}</h2>
        <p>{saved ? t("feedbackThanks") : t("feedbackIntro")}</p>
      </div>
      <FeedbackForm key={String(saved)} eventId={eventId} initial={state}
        onSaved={(answer) => {
          setState({ ...state, ...answer });
          setSaved(true);
        }} />
    </div>
  );
}
