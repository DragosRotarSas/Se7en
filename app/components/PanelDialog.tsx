"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function PanelDialog({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={id} onClose={onClose}>
      <div className="register-form account-panel">
        <div className="account-heading">
          <h2 id={id}>{title}</h2>
          <button type="button" className="nav-link" aria-label={t("close")}
            onClick={() => dialog.current?.close()}><X size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
