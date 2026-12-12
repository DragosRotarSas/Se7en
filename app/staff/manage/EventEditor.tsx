"use client";

import { ArrowLeft, Check, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { branches, eventZone, gallery, type BranchScope } from "../../../lib/event-options";
import { notifyEventChange } from "../../components/Site";
import { PanelDialog } from "../../components/PanelDialog";
import { api, ErrorMessage } from "../../components/Session";
import type { EventInfo } from "../../events";
import PhotoEditor, { type Photo } from "./PhotoEditor";

function Input({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="form-field">
      <span className="form-label">{label}</span>
      <input className="form-input" required {...props} />
    </label>
  );
}

function Details({ event }: { event?: EventInfo }) {
  const t = useTranslations();
  return (
    <section className="detail-section-card register-form">
      <h2 className="detail-section-title">{t("editor.details")}</h2>
      <Input name="title" label={t("editor.title")} defaultValue={event?.title} maxLength={200} />
      <label className="form-field">
        <span className="form-label">{t("editor.description")}</span>
        <textarea className="form-input" name="description" rows={6} required maxLength={20000}
          defaultValue={event?.description} />
      </label>
      <Input name="organizer" label={t("organizer")} defaultValue={event?.organizer ?? ""}
        required={false} maxLength={200} />
      <label className="form-field">
        <span className="form-label">{t("agenda")}</span>
        <textarea className="form-input" name="agenda" rows={4} maxLength={10000}
          placeholder={t("editor.agendaHint")} defaultValue={event?.agenda.join("\n")} />
      </label>
    </section>
  );
}

function localStart(instant: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: eventZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return { date: [year, month, day].join("-"), time: hour + ":" + minute };
}

function Schedule({ event, scope }: { event?: EventInfo; scope: BranchScope }) {
  const t = useTranslations("editor");
  const { date, time } = event ? localStart(event.startsAt) : { date: "", time: "" };
  return (
    <section className="detail-section-card register-form">
      <h2 className="detail-section-title">{t("schedule")}</h2>
      <label className="form-field">
        <span className="form-label">{t("branch")}</span>
        <select className="form-input" name="branch" required defaultValue={event ? event.branch ?? "ALL" : ""}>
          <option value="" disabled>{t("selectBranch")}</option>
          {Object.entries(branches).map(([id, name]) =>
            <option key={id} value={id}>{name}</option>)}
          {(scope.includes(null) || event?.branch === null) && <option value="ALL">{t("national")}</option>}
        </select>
      </label>
      <Input name="venue" label={t("venue")} defaultValue={event?.venue} maxLength={500} />
      <div className="editor-pair">
        <Input type="date" name="date" min="1000-01-01" max="9999-12-31" label={t("date")} defaultValue={date} />
        <Input type="time" name="time" label={t("time")} defaultValue={time} />
      </div>
      <Input type="number" step="0.1" min="0.1" max="999.9" name="duration"
        label={t("duration")} defaultValue={event?.duration} />
      <div className="editor-pair">
        <Input type="number" name="capacity" min={Math.max(1, event?.taken ?? 0)}
          label={t("capacity")} defaultValue={event?.capacity} />
        <Input type="number" name="points" min={1} label={t("points")} defaultValue={event?.points ?? ""} />
      </div>
      {event && <p className="status-box-desc">{t("bookings", { taken: event.taken, waiting: event.waiting })}</p>}
    </section>
  );
}

type Props = { event?: EventInfo; readOnly: boolean; scope: BranchScope; path: string; onExit: () => void };

export default function EventEditor({ event, scope, path, onExit, readOnly }: Props) {
  const t = useTranslations("editor");
  const [photos, setPhotos] = useState<Photo[]>(() => event ? gallery(event) : []);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(form?: FormData) {
    if (busy || readOnly) return;
    setBusy(true);
    setError("");
    try {
      const method = !form ? "DELETE" : event ? "PUT" : "POST";
      const result = await api(path, method, form ?? { revision: event?.revision });
      if (!result.error) {
        notifyEventChange(result.id);
        return onExit();
      }
      setError(result.error);
    } catch {
      setError("connectionError");
    }
    setConfirming(false);
    setBusy(false);
  }

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set("start", form.get("date") + "T" + form.get("time"));
    if (event) form.set("revision", String(event.revision));
    photos.forEach(photo => form.append("photos", photo));
    void submit(form);
  }

  return (
    <div className="scrolling-div event-editor">
      <button className="nav-link" onClick={onExit} disabled={busy}><ArrowLeft size={17} />{t("back")}</button>
      <h1 className="events-title">{t(event ? "edit" : "add")}</h1>
      {readOnly && <p role="status">{t("readOnly")}</p>}
      <form onSubmit={save} aria-busy={busy}>
        <fieldset className="editor-grid" disabled={readOnly || busy}>
          <Details event={event} />
          <Schedule event={event} scope={scope} />
          <PhotoEditor photos={photos} onChange={setPhotos} readOnly={readOnly} />
        </fieldset>
        <ErrorMessage code={error} />
        {!readOnly && (
          <div className="editor-actions">
            {event && <button className="btn btn--danger-ghost" type="button" disabled={busy}
              onClick={() => setConfirming(true)}><Trash2 size={16} />{t("delete")}</button>}
            <button type="submit" className="btn btn--primary" disabled={busy}>
              <Check size={18} />{t(busy ? "saving" : event ? "save" : "create")}
            </button>
          </div>
        )}
      </form>
      {event && confirming && (
        <PanelDialog title={t("delete")} onClose={() => setConfirming(false)}>
          <p>{t("confirm", { title: event.title })}</p>
          <button type="button" className="btn btn--ghost" disabled={busy}
            onClick={() => setConfirming(false)}>{t("cancel")}</button>
          <button type="button" className="btn btn--danger-ghost" disabled={busy}
            onClick={() => submit()}>{t("delete")}</button>
        </PanelDialog>
      )}
    </div>
  );
}
