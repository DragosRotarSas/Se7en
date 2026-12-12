"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { Profile } from "../../lib/accounts";

const storageKey = "rospin.session";
const Session = createContext<Profile | null | undefined>(undefined);
export const useAccount = () => useContext(Session);

export function ErrorMessage({ code }: { code: string }) {
  const t = useTranslations("errors");
  if (!code) return null;
  return <div role="alert">{t(t.has(code) ? code : "requestFailed")}</div>;
}

export async function api(path: string, method = "GET", data?: object, signal?: AbortSignal) {
  const token = localStorage.getItem(storageKey);
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  const multipart = data instanceof FormData;
  if (data && !multipart) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/" + path, {
    method, headers, signal, credentials: "omit", cache: "no-store",
    body: multipart ? data : data ? JSON.stringify(data) : undefined,
  });
  // Files (like the attendance CSV) come back as a Blob; everything else, errors included, is JSON.
  const type = response.headers.get("content-type") ?? "";
  if (response.ok && !type.includes("application/json")) return response.blob();
  const result = await response.json();
  if (!response.ok && typeof result?.error !== "string") return { error: "requestFailed" };
  if (result?.error === "sessionExpired" && token === localStorage.getItem(storageKey)) {
    if (token) clearSession();
  }
  if (response.ok && result?.sessionToken) {
    localStorage.setItem(storageKey, result.sessionToken);
    refreshAccount();
  }
  return result;
}

export function refreshAccount() {
  window.dispatchEvent(new Event("rospin-refresh"));
}

export function clearSession() {
  localStorage.removeItem(storageKey);
  window.location.reload();
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>();
  const [error, setError] = useState("");

  useEffect(() => {
    let revision = 0;
    let attempt = 0;
    let timer: number | undefined;
    function refresh() {
      window.clearTimeout(timer);
      const current = ++revision;
      if (!localStorage.getItem(storageKey)) {
        attempt = 0;
        setError("");
        return setUser(null);
      }
      api("account").then(result => {
        if (current !== revision) return;
        if (result.error) return retry(current, result.error);
        attempt = 0;
        setError("");
        setUser(result);
      }).catch(() => {
        if (current === revision) retry(current, "connectionError");
      });
    }
    // If the first load fails (the server is still starting, a dev reload cut the request,
    // a database hiccup), the account used to stay "loading" until the window was focused
    // again. Try again by itself instead: quickly at first, then up to every 8 s.
    function retry(current: number, code: string) {
      attempt++;
      if (attempt >= 3) setError(code);
      timer = window.setTimeout(() => {
        if (current === revision) refresh();
      }, Math.min(500 * 2 ** (attempt - 1), 8000));
    }
    function sync(event: StorageEvent) {
      if (!event.key || event.key === storageKey) window.location.reload();
    }
    refresh();
    window.addEventListener("rospin-refresh", refresh);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      revision++;
      window.clearTimeout(timer);
      window.removeEventListener("rospin-refresh", refresh);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, []);

  return (
    <Session.Provider value={user}>
      <ErrorMessage code={error} />
      {children}
    </Session.Provider>
  );
}
