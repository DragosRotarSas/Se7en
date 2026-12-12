"use client";

import { ArrowUpRight, CalendarCog, FileDown, QrCode, ScanLine, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PanelDialog } from "./PanelDialog";
import { useAccount } from "./Session";

const staffActions = [
  { label: "scanQr", icon: ScanLine, href: "/staff/scan" },
  { label: "generateQr", icon: QrCode, href: "/staff/qr" },
  { label: "exportEvent", icon: FileDown, href: "/staff/export" },
];

const coordinatorActions = [
  ...staffActions,
  { label: "modifyEvents", icon: CalendarCog, href: null },
];

export function StaffMenu() {
  const user = useAccount();
  const t = useTranslations();
  const locale = useLocale();
  const { id } = useParams();
  const [open, setOpen] = useState(false);
  if (!user?.isStaff) return null;

  const title = t(user.isCoordinator ? "coordinatorMenu" : "staffMenu");
  const actions = user.isCoordinator ? coordinatorActions : staffActions;
  const params = new URLSearchParams();
  if (typeof id === "string") params.set("event", id);
  if (locale === "en") params.set("lang", locale);
  const suffix = params.size ? "?" + params : "";

  return (
    <>
      <button className="nav-link staff-trigger" aria-haspopup="dialog" aria-label={title}
        onClick={() => setOpen(true)}>
        <ShieldCheck size={17} aria-hidden />
        <span className="staff-trigger-label">{title}</span>
      </button>
      {open && (
        <PanelDialog title={title} onClose={() => setOpen(false)}>
          {actions.map(({ label, icon: Icon, href }) => href ? (
            <a key={label} className="btn btn--primary staff-action" href={href + suffix}
              target="_blank" rel="noopener" onClick={() => setOpen(false)}>
              <Icon size={20} aria-hidden /> {t(label)} <ArrowUpRight size={18} aria-hidden />
            </a>
          ) : (
            <button key={label} disabled className="btn btn--ghost staff-action">
              <Icon size={20} aria-hidden /> {t(label)} <small>{t("comingSoon")}</small>
            </button>
          ))}
        </PanelDialog>
      )}
    </>
  );
}
