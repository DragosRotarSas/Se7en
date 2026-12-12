"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api, ErrorMessage, useAccount } from "../../components/Session";
import { X } from "lucide-react";
import { home, useLanguage } from "../../components/Site";
import { orbitReader } from "./decode";

type State =
  | "scannerReady"
  | "scanValid"
  | "scanInvalid"
  | "scanDuplicate"
  | "staffDenied"
  | "scanOffline"
  | "cameraBlocked"
  | "cameraHttps";
export default function Scan() {
  const user = useAccount();
  const t = useTranslations();
  const { ro } = useLanguage();
  const eventId = useSearchParams().get("event");
  if (user === undefined) return null;
  if (!user?.isStaff) return (
    <main className="attendance-stage">
      <ErrorMessage code="staffDenied" />
      <Link className="btn btn--ghost" href={home(ro)}>{t("back")}</Link>
    </main>
  );
  return <Scanner eventId={eventId} />;
}

function Scanner({ eventId }: { eventId: string | null }) {
  const t = useTranslations();
  const { ro } = useLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>("scannerReady");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const view = video.current!;
    const controller = new AbortController();
    const { signal } = controller;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let stream: MediaStream | undefined, timer: number, reset: number;
    const reader = orbitReader();
    let candidate = "",
      first = 0,
      last = 0,
      submitted = "";
    const schedule = () => {
      if (!signal.aborted) timer = window.setTimeout(frame, 105);
    };
    async function frame() {
      if (signal.aborted) return;
      const w = view.videoWidth,
        h = view.videoHeight,
        size = Math.min(w, h);
      if (!size || view.readyState < 2 || document.hidden) {
        schedule();
        return;
      }
      const side = Math.min(900, size);
      if (canvas.width !== side) canvas.width = canvas.height = side;
      ctx.drawImage(
        view,
        (w - size) / 2,
        (h - size) / 2,
        size,
        size,
        0,
        0,
        side,
        side,
      );
      const now = performance.now();
      const token = reader(ctx.getImageData(0, 0, side, side), now);
      if (!token) {
        if (now - last > 1400) {
          submitted = "";
          candidate = "";
        }
        schedule();
        return;
      }
      if (token !== candidate || now - last > 750) {
        first = now;
        candidate = token;
      }
      last = now;
      // Require a steady read. A code held in frame produces a single request.
      if (now - first < 950 || submitted === token) {
        schedule();
        return;
      }
      submitted = token;
      clearTimeout(reset);
      try {
        const result = await api("staff/scan", "POST", { token, eventId }, signal);
        if (signal.aborted) return;
        if (result.status === "CHECKED_IN") setState("scanValid");
        else if (result.error === "checkedIn") setState("scanDuplicate");
        else if (result.error === "staffDenied") setState("staffDenied");
        else if (result.error === "unavailable") setState("scanOffline");
        else setState("scanInvalid");
      } catch {
        if (signal.aborted) return;
        setState("scanOffline");
      }
      last = performance.now();
      reset = window.setTimeout(() => setState("scannerReady"), 2400);
      schedule();
    }
    async function start() {
      if (!window.isSecureContext) {
        setState("cameraHttps");
        return;
      }
      setState("scannerReady");
      try {
        const source = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (signal.aborted) {
          source.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = source;
        view.srcObject = source;
        await view.play();
        schedule();
      } catch {
        stream?.getTracks().forEach((track) => track.stop());
        if (!signal.aborted) setState("cameraBlocked");
      }
    }
    function stop() {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(reset);
      stream?.getTracks().forEach((track) => track.stop());
      view.srcObject = null;
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) setRetry((n) => n + 1);
    }
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", restore);
    void start();
    return () => {
      stop();
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", restore);
    };
  }, [retry, eventId]);

  return (
    <main className="orbit-screen scan-screen" data-result={state}>
      <h2 aria-live="polite">{t(state === "staffDenied" ? "errors.staffDenied" : state)}</h2>
      <div className="scan-window">
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          aria-label={t("scannerReady")}
        />
        {state === "cameraBlocked" && (
          <button
            className="orbit-close"
            onClick={() => setRetry((n) => n + 1)}
          >
            {t("retryCamera")}
          </button>
        )}
      </div>
      <Link href={home(ro)} className="orbit-close">
        <X size={15} aria-hidden />
        {t("scannerCancel")}
      </Link>
    </main>
  );
}
