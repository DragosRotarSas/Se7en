"use client";
import { eventZone } from "../../lib/event-options";
import { StaffMenu } from "./StaffMenu";
import { AccountButton } from "./Account";
import { SessionProvider } from "./Session";
import { FeedbackPrompt } from "./Feedback";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import en from "../../messages/en.json";
import ro from "../../messages/ro.json";
const messages = { ro, en };

export function home(ro: boolean) {
  const params = new URLSearchParams();
  if (!ro) params.set("lang", "en");
  return params.size ? "/?" + params.toString() : "/";
}
export function useLanguage() {
  const ro = useLocale() === "ro";
  function toggle() {
    const url = new URL(location.href);
    if (ro) url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    history.replaceState(null, "", url);
  }
  return { ro, toggle };
}
function Logo({ ro }: { ro: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <Link href={home(ro)} className="navbar-logo">
      {failed ? (
        <strong>ROSPIN</strong>
      ) : (
        <img
          src="/images/logo.png"
          height={30}
          alt="ROSPIN"
          ref={(el) => {
            if (el?.complete && !el.naturalWidth) setFailed(true);
          }}
          onError={() => setFailed(true)}
        />
      )}
    </Link>
  );
}

export function updateFilter(name: "q" | "branch" | "when", value: string) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  history.replaceState(null, "", url);
}

export function SearchBox() {
  const params = useSearchParams();
  const { ro } = useLanguage();
  const onIndex = usePathname() === "/";
  const router = useRouter();
  const t = useTranslations();
  const [draft, setDraft] = useState("");
  const q = params.get("q") || "";
  function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (onIndex) return;
    const url = new URL(home(ro), location.origin);
    if (draft.trim()) url.searchParams.set("q", draft.trim());
    router.push(url.pathname + url.search);
    setDraft("");
  }
  return (
    <form
      role="search"
      className="page-search"
      onSubmit={search}
    >
      <Search size={17} aria-hidden className="search-icon" />
      <input
        type="search"
        className="search-input"
        aria-label={t("searchEvents")}
        placeholder={t("searchEvents")}
        value={onIndex ? q : draft}
        onChange={(ev) =>
          onIndex
            ? updateFilter("q", ev.target.value)
            : setDraft(ev.target.value)
        }
      />
    </form>
  );
}

function Navbar() {
  const { ro, toggle } = useLanguage();
  const t = useTranslations();
  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-left">
          <Logo ro={ro} />
        </div>
        <nav className="navbar-actions">
          <button
            className="nav-lang-btn"
            aria-label={t("switchLanguage")}
            onClick={toggle}
          >
            {t("switchCode")}
          </button>
          <StaffMenu />
          <AccountButton />
        </nav>
      </div>
    </header>
  );
}

const profiles = [
  ["LinkedIn", "https://www.linkedin.com/company/rospin/"],
  ["Instagram", "https://www.instagram.com/rospin.ngo/"],
  ["Facebook", "https://www.facebook.com/rospin.org"],
  ["TikTok", "https://www.tiktok.com/@rospin5"],
  ["YouTube", "https://www.youtube.com/@romanianspaceinitiativeros5320"],
];

function Footer({ ro }: { ro: boolean }) {
  const t = useTranslations();
  return (
    <footer className="site-footer">
      <div className="site-wrap">
        <div className="site-top">
          <div className="site-brand">
            <Link href={home(ro)}>
              <img
                className="site-logo"
                src="/images/footer/rospin.png"
                width={300}
                height={90}
                alt="Romanian Space Initiative"
              />
            </Link>
            <p>{t("footerTagline")}</p>
            <div className="site-social">
              {profiles.map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                >
                  <img
                    width={16}
                    height={16}
                    src={"/images/footer/" + label.toLowerCase() + ".svg"}
                    alt=""
                  />
                </a>
              ))}
            </div>
          </div>
          <div className="site-column">
            <h3>{t("contact")}</h3>
            <a href="mailto:contact@rospin.org">contact@rospin.org</a>
            <a
              href="https://maps.app.goo.gl/w8ww9brPMv9MExcX7"
              target="_blank"
              rel="noreferrer"
            >
              {t("address")}
            </a>
            <span>{t("officeHours")}</span>
          </div>
          <div className="site-column">
            <h3>{t("platforms")}</h3>
            <a href="https://spacedin.getlearnworlds.com/">
              {t("spacedInCourses")}
            </a>
            <a href="https://www.rospin.org/spacedin">{t("aboutSpacedIn")}</a>
            <a href="https://platform.rospin.org/">{t("rospinPlatform")}</a>
          </div>
          <div className="site-column">
            <h3>{t("legal")}</h3>
            <a href="https://drive.google.com/file/d/1YW608y8iRJ2E8jg6JlQhFJNA5cgPHAAs/view?usp=drivesdk">
              {t("gdprRo")}
            </a>
            <a href="https://drive.google.com/file/d/1SJ8EIcOo02FELEis-RAs-Jzx04_MSiQU/view?usp=drivesdk">
              {t("gdprEn")}
            </a>
            <a href="https://drive.google.com/file/d/1v6QQIMKq_Wki9b66QlD6Y-874TYodomT/view?usp=drive_link">
              {t("annualReport")}
            </a>
            <a href="https://anpc.ro/">ANPC</a>
          </div>
          <div className="site-column">
            <h3>{t("donate")}</h3>
            <a className="site-sms" href="sms:8864?body=SATELIT">
              SMS &quot;SATELIT&quot; →<br />
              8864
            </a>
            <a href="https://www.rospin.org/doneaza/">{t("donateOnline")}</a>
            <a href="https://formular230.ro/rospin">{t("form230")}</a>
          </div>
        </div>
        <div className="site-bottom">
          <span>
            © {new Date().getUTCFullYear()} Romanian Space Initiative (ROSPIN).{" "}
            {t("rightsReserved")}
          </span>
          <span>CIF: 45667935 • RO45RNCB0074172256040001</span>
        </div>
      </div>
    </footer>
  );
}

const eventChannel = "rospin.events";

export function notifyEventChange(id: number) {
  if (!("BroadcastChannel" in window)) return;
  const channel = new BroadcastChannel(eventChannel);
  channel.postMessage(id);
  channel.close();
}

export function Site({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const scanner = path === "/staff/scan";
  // The coordinator edits in another tab. Refresh only affected public pages.
  useEffect(() => {
    if (!("BroadcastChannel" in window) || (path !== "/" && !path.startsWith("/event/"))) return;
    const channel = new BroadcastChannel(eventChannel);
    channel.onmessage = ({ data }) => {
      if (path === "/" || path === "/event/" + data) router.refresh();
    };
    return () => channel.close();
  }, [path, router]);
  const locale = useSearchParams().get("lang") === "en" ? "en" : "ro";
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = locale;
    return () => {
      root.lang = previous;
    };
  }, [locale]);
  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone={eventZone}
      messages={messages[locale]}
    >
      <SessionProvider>
        {scanner ? children : (
          <div className="app-shell" lang={locale}>
            <Navbar />
            <main className="app-main">{children}</main>
            <Footer ro={locale === "ro"} />
            <FeedbackPrompt />
          </div>
        )}
      </SessionProvider>
    </NextIntlClientProvider>
  );
}
