"use client";

import { defaultLocale, htmlLang, type Locale, localePath } from "@config/locales";
import { navigationPath } from "@config/routes";
import { chrome } from "@content/chrome";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Mark } from "../shared/identity/mark";
import { shouldStick } from "./header-stickiness";
import { LocaleSwitcher } from "./locale-switcher";
import { MotionToggle } from "./motion-toggle";
import styles from "./site-header.module.css";
import { ThemeToggle } from "./theme-toggle";
import { useRovingTabindex } from "./use-roving-tabindex";

function localeFromPath(pathname: string): Locale {
  return pathname === "/es" || pathname.startsWith("/es/") ? "es" : defaultLocale;
}

/**
 * `skipToProjects` carries the Home-only skip link text per language; it replaces "Skip to content" there (PF-D10). The server layout supplies
 * it as props, so the strings travel in the page payload instead of the shared client bundle.
 */
export function SiteHeader({ skipToProjects }: { skipToProjects?: Record<Locale, string> }) {
  const pathname = navigationPath(usePathname());
  const locale = localeFromPath(pathname);
  const copy = chrome[locale];
  const headerRef = useRef<HTMLElement>(null);
  const mainNav = useRovingTabindex<HTMLElement>(pathname);
  const controls = useRovingTabindex<HTMLDivElement>(pathname);

  // Stop pinning the header when it would cover too much of the viewport (large text, short screens).
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const update = () => {
      header.dataset.pinned = String(shouldStick(header.offsetHeight, window.innerHeight));
    };
    update();
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    observer?.observe(header);
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, []);

  // The document is served as English so both languages share one layout tree, which is what
  // makes switching a client-side navigation. Correct the root language once mounted; the
  // Spanish content itself already carries `lang` in the server HTML for assistive technology.
  useEffect(() => {
    document.documentElement.lang = htmlLang[locale];
  }, [locale]);

  const routes = [
    { path: "/about", label: copy.nav.about },
    { path: "/work", label: copy.nav.work },
    { path: "/stack", label: copy.nav.stack },
    { path: "/education", label: copy.nav.education },
    { path: "/cv", label: copy.nav.cv },
    { path: "/contact", label: copy.nav.contact },
  ];

  const onHome = pathname === localePath(locale, "/");

  return (
    <>
      {onHome && skipToProjects ? (
        // On Home the hero is the first block, so the one skip link goes straight to the projects.
        <a className="skip-link" href="#projects" lang={htmlLang[locale]}>
          {skipToProjects[locale]}
        </a>
      ) : (
        <a className="skip-link" href="#main" lang={htmlLang[locale]}>
          {copy.skipToContent}
        </a>
      )}
      <header className={styles.header} ref={headerRef}>
        <div
          className={`frame ${styles.inner}`}
          data-analytics-region="site-header"
          data-analytics-exposure="site-header"
        >
          <Link
            aria-label={`Gonzalo Martin Perez, ${copy.roleSubtitle}`}
            className={styles.brand}
            data-analytics-event="navigation_click"
            data-analytics-destination={localePath(locale, "/")}
            href={localePath(locale, "/")}
          >
            <Mark size={44} />
            <span className={styles.brandText}>
              <span className={styles.brandName}>Gonzalo Martin Perez</span>
              <span className={styles.brandRole}>{copy.roleSubtitle}</span>
            </span>
          </Link>

          <nav aria-label={copy.mainNavLabel} className={styles.nav} {...mainNav}>
            <ul className={styles.list}>
              {routes.map((route) => {
                const href = localePath(locale, route.path);
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <li key={route.path}>
                    <Link
                      aria-current={active ? "page" : undefined}
                      className={styles.link}
                      data-analytics-event="navigation_click"
                      data-analytics-destination={href}
                      href={href}
                    >
                      {route.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div
            aria-label={copy.controlsLabel}
            className={styles.controls}
            role="toolbar"
            {...controls}
          >
            <LocaleSwitcher label={copy.languageLabel} locale={locale} pathname={pathname} />
            <MotionToggle label={copy.pauseMotion} />
            <ThemeToggle
              neutralLabel={copy.themeToggleNeutral}
              toDarkLabel={copy.themeToDark}
              toLightLabel={copy.themeToLight}
            />
          </div>
        </div>
      </header>
    </>
  );
}
