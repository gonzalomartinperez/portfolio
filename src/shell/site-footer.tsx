"use client";

import { defaultLocale, type Locale, localePath } from "@config/locales";
import { navigationPath } from "@config/routes";
import { chrome } from "@content/chrome";
import { contactChannels, contactLinks, profile } from "@content/en/profile";
import { contactChannels as spanishContactChannels } from "@content/es/profile";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ExternalLink } from "@/shared/navigation/external-link";
import { SolarExplorer } from "../features/solar-system/presentation/solar-explorer";
import { ContactIcons } from "../shared/contact/contact-links";
import { Mark } from "../shared/identity/mark";
import { MotionToggle } from "./motion-toggle";
import styles from "./site-footer.module.css";

function localeFromPath(pathname: string): Locale {
  return pathname === "/es" || pathname.startsWith("/es/") ? "es" : defaultLocale;
}

/**
 * Shares one layout tree with the header, for the same reason: a language switch stays a
 * client-side navigation. Contact links and the identity line are language-independent.
 */
export function SiteFooter({
  privacyDisclosure,
}: {
  privacyDisclosure: Record<Locale, ReactNode>;
}) {
  const locale = localeFromPath(navigationPath(usePathname()));
  const copy = chrome[locale];

  const routes = [
    { path: "/about", label: copy.nav.about },
    { path: "/work", label: copy.nav.work },
    { path: "/work/filomena", label: copy.nav.caseStudy },
    { path: "/work/pequeverso", label: copy.nav.pequeversoCaseStudy },
    { path: "/stack", label: copy.nav.stack },
    { path: "/education", label: copy.nav.education },
    { path: "/cv", label: copy.nav.cv },
    { path: "/contact", label: copy.nav.contact },
  ];

  return (
    <footer className={styles.footer}>
      <div
        className={`frame ${styles.inner}`}
        data-analytics-region="site-footer"
        data-analytics-exposure="site-footer"
      >
        <div className={styles.identity}>
          <span className={styles.identityTop}>
            <Mark size={24} />
            <span className={styles.name}>{profile.name}</span>
          </span>
          <p className="muted">
            {copy.roleSubtitle} · {profile.location} · {profile.timezone}
          </p>
          <ContactIcons channels={locale === "es" ? spanishContactChannels : contactChannels} />
        </div>

        <nav aria-label={copy.footerNavLabel}>
          <h2 className={styles.groupTitle}>{copy.footerSite}</h2>
          <ul className={styles.list}>
            {routes.map((route) => (
              <li key={route.path}>
                <Link
                  className={styles.link}
                  data-analytics-event="navigation_click"
                  data-analytics-destination={localePath(locale, route.path)}
                  href={localePath(locale, route.path)}
                >
                  {route.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className={styles.groupTitle}>{copy.footerElsewhere}</h2>
          <ul className={styles.list}>
            {contactLinks.map((link) => (
              <li key={link.href}>
                {link.href.startsWith("http") ? (
                  <ExternalLink className={styles.link} href={link.href} locale={locale}>
                    {link.label}
                  </ExternalLink>
                ) : (
                  <a className={styles.link} href={link.href}>
                    {link.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={`frame ${styles.colophon}`}>
        <span>© 2026 {profile.name}</span>
        <span>{copy.colophon}</span>
        <MotionToggle label={copy.pauseMotion} />
        <SolarExplorer locale={locale} />
      </div>
      <p className={`frame ${styles.privacyNote}`} data-privacy-note>
        {copy.footerPrivacyNote}
      </p>
      <div className="frame">{privacyDisclosure[locale]}</div>
      <p className={`frame ${styles.credits}`} data-visual-credits>
        <span>{copy.planetTextureCredit}</span>
        <ExternalLink href="https://www.solarsystemscope.com/textures/" locale={locale}>
          Solar System Scope
        </ExternalLink>
        <span>·</span>
        <ExternalLink href="https://creativecommons.org/licenses/by/4.0/" locale={locale}>
          CC BY 4.0
        </ExternalLink>
        <span>· {copy.plutoCredit}:</span>
        <ExternalLink
          href="https://science.nasa.gov/resource/pluto-global-color-map/"
          locale={locale}
        >
          NASA/JHUAPL/SwRI
        </ExternalLink>
      </p>
    </footer>
  );
}
