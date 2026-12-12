"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Replace, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { maxPhotos, maxUploadBytes, maxUploadMB, photoTypes } from "../../../lib/event-options";
import { ErrorMessage } from "../../components/Session";

export type Photo = string | File;

function Preview({ photo }: { photo: Photo }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (typeof photo === "string") return;
    const src = URL.createObjectURL(photo);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  return <img src={typeof photo === "string" ? photo : url || undefined} alt="" />;
}

export default function PhotoEditor({ photos, onChange, readOnly }: {
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
  readOnly: boolean;
}) {
  const t = useTranslations("editor");
  const input = useRef<HTMLInputElement>(null);
  const replaceAt = useRef<number | null>(null);
  const [error, setError] = useState("");

  function change(next: Photo[]) {
    const files = next.filter((p): p is File => typeof p !== "string");
    if (files.some(f => !photoTypes.includes(f.type))) return setError("invalidPhoto");
    if (next.length > maxPhotos || files.reduce((total, f) => total + f.size, 0) > maxUploadBytes)
      return setError("photoLimit");
    setError("");
    onChange(next);
  }
  function choose(index: number | null) {
    if (!input.current) return;
    replaceAt.current = index;
    input.current.multiple = index === null;
    input.current.click();
  }

  function move(index: number, offset: number) {
    const next = photos.slice();
    next.splice(index + offset, 0, ...next.splice(index, 1));
    change(next);
  }
  return (
    <section className="detail-section-card register-form editor-photos">
      <h2 className="detail-section-title">{t("photos")}</h2>
      {!readOnly && <p className="status-box-desc">{t("photoHint", { count: maxPhotos, mb: maxUploadMB })}</p>}
      <div className="photo-grid">
        {photos.map((photo, i) => (
          <div className="photo-item" key={i}>
            <Preview photo={photo} />
            {!i && <span className="pill pill--neutral">{t("cover")}</span>}
            {!readOnly && (
              <div className="photo-tools">
                <button type="button" disabled={!i} aria-label={t("earlier", { n: i + 1 })} onClick={() => move(i, -1)}><ArrowLeft size={17} /></button>
                <button type="button" disabled={i === photos.length - 1} aria-label={t("later", { n: i + 1 })} onClick={() => move(i, 1)}><ArrowRight size={17} /></button>
                <button type="button" aria-label={t("replace", { n: i + 1 })} title={t("replace", { n: i + 1 })}
                  onClick={() => choose(i)}><Replace size={16} /></button>
                <button type="button" aria-label={t("remove", { n: i + 1 })} onClick={() => change(photos.filter((_, n) => n !== i))}><Trash2 size={16} /></button>
              </div>
            )}
          </div>
        ))}
      </div>
      {!readOnly && (
        <>
          <input type="file" hidden ref={input} accept={photoTypes.join(",")} multiple
            onChange={e => {
              const files = Array.from(e.target.files ?? []);
              if (!files.length) return;
              const next = photos.slice();
              if (replaceAt.current === null) next.push(...files);
              else next[replaceAt.current] = files[0];
              change(next);
              e.target.value = "";
            }} />
          <button type="button" className="btn btn--ghost photo-add" onClick={() => choose(null)} disabled={photos.length >= maxPhotos}>
            <ImagePlus size={18} />{t("addPhotos")}
          </button>
          <ErrorMessage code={error} />
        </>
      )}
    </section>
  );
}
