"use client";
import { useEffect, useRef, useState } from "react";
import { Orbit, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { startOrbit } from "./orbit";
import { api, refreshAccount } from "../components/Session";

export default function OrbitTicket({
  code,
  path,
  onOpenChange,
}: {
  code: string;
  path: string;
  onOpenChange: (open: boolean) => void;
}) {
  const [scanned, setScanned] = useState(false);
  const t = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const element = dialog.current!;
    const deadline = Date.now() + 120000;
    let animation: ReturnType<typeof startOrbit> | undefined;
    let done = false;
    let pending = false;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        if (!canvas.current || !element.open) return;
        animation = startOrbit(canvas.current, code);
        if (done) animation.confirm();
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320,
    );

    async function heartbeat() {
      if (done || !element.open || controller.signal.aborted) return;
      if (Date.now() >= deadline) {
        element.close();
        return;
      }
      if (pending) return;
      pending = true;
      try {
        // Ask as the signed-in user, like the rest of the registration card.
        const data = await api(path, "GET", undefined, controller.signal);
        if (controller.signal.aborted || !element.open) return;
        if (data === null) {
          element.close(); // the registration no longer exists
          return;
        }
        if (data?.status !== "CHECKED_IN") return;
        done = true;
        clearInterval(interval);
        clearTimeout(timeout);
        setScanned(true);
        refreshAccount();
        animation?.confirm();
      } catch {
        /* Retry on the next heartbeat after temporary network failures. */
      } finally {
        pending = false;
      }
    }
    const interval = window.setInterval(heartbeat, 5000);
    const timeout = window.setTimeout(() => {
      if (!done) element.close();
    }, 120000);
    const resume = () => {
      if (!document.hidden) void heartbeat();
    };
    document.addEventListener("visibilitychange", resume);
    void heartbeat();
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(timeout);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", resume);
      animation?.stop();
    };
  }, [open, code, path]);

  return (
    <>
      <button
        className="btn btn--primary"
        aria-haspopup="dialog"
        onClick={() => {
          setScanned(false);
          dialog.current?.showModal();
          onOpenChange(true);
          setOpen(true);
        }}
      >
        <Orbit size={17} aria-hidden />
        {t("viewOrbit")}
      </button>
      <dialog
        ref={dialog}
        className="orbit-ticket"
        aria-labelledby="orbit-title"
        onClose={() => { setOpen(false); onOpenChange(false); }}
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) dialog.current?.close();
        }}
      >
        <div className="orbit-screen">
          <h2 id="orbit-title" aria-live="polite">
            {t(scanned ? "scanComplete" : "readyToScan")}
          </h2>
          <div className="orbit-field">
            <canvas ref={canvas} role="img" aria-label="Orbit" />
          </div>
          <button
            className="orbit-close"
            onClick={() => dialog.current?.close()}
          >
            <X size={15} aria-hidden />
            {t("close")}
          </button>
        </div>
      </dialog>
    </>
  );
}
