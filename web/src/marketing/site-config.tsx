import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { CONTACT_EMAIL, CONTACT_PHONE, IS_MARKETING_SITE, MARKETING_SITE_ORIGIN } from "../config";
import { get } from "../lib/api";

export interface SiteConfig {
  siteUrl: string;
  legalName: string | null;
  contact: {
    email: string | null;
    phone: string | null;
    address: string | null;
  };
  demo: { selfServiceBooking: boolean; note: string };
}

const FALLBACK: SiteConfig = {
  siteUrl: typeof window !== "undefined" ? window.location.origin : "",
  legalName: null,
  contact: { email: CONTACT_EMAIL, phone: CONTACT_PHONE, address: null },
  demo: { selfServiceBooking: false, note: "Demo requests are confirmed personally by the KAROBIX team." },
};

const SiteConfigContext = createContext<SiteConfig>(FALLBACK);

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(FALLBACK);
  useEffect(() => {
    let active = true;
    get("/api/public/site-config")
      .then((res: any) => {
        if (!active || !res?.ok) return;
        setConfig({
          siteUrl: IS_MARKETING_SITE ? MARKETING_SITE_ORIGIN : res.siteUrl || FALLBACK.siteUrl,
          legalName: res.legalName ?? null,
          contact: {
            email: res.contact?.email ?? CONTACT_EMAIL,
            phone: res.contact?.phone ?? CONTACT_PHONE,
            address: res.contact?.address ?? null,
          },
          demo: res.demo ?? FALLBACK.demo,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return <SiteConfigContext.Provider value={config}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig(): SiteConfig {
  return useContext(SiteConfigContext);
}
