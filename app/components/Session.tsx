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
  if (data) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/" + path, {
    method, headers, signal, credentials: "omit", cache: "no-store",
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.ok && response.headers.get("content-type")?.startsWith("text/csv")) return response.blob();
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
    function refresh() {
      const current = ++revision;
      if (!localStorage.getItem(storageKey)) return setUser(null);
      api("account").then(result => {
        if (current !== revision) return;
        setError(result.error || "");
        if (!result.error) setUser(result);
      }).catch(() => {
        if (current === revision) setError("connectionError");
      });
    }
    function sync(event: StorageEvent) {
      if (!event.key || event.key === storageKey) window.location.reload();
    }
    refresh();
    window.addEventListener("rospin-refresh", refresh);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", refresh);
    return () => {
      revision++;
      window.removeEventListener("rospin-refresh", refresh);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return (
    <Session.Provider value={user}>
      <ErrorMessage code={error} />
      {children}
    </Session.Provider>
  );
}
