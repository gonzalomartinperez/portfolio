import type { Locale } from "../config/locales";
import { professionalHeadline } from "../config/site";

/**
 * The shell strings, in both languages, as plain strings.
 *
 * The header and footer resolve the locale from the pathname on the client, which is what lets
 * a language switch be an ordinary client-side navigation instead of a full page load. That
 * means both languages' chrome ships to the browser — a few hundred bytes, and the reason the
 * switch is instant. Page content is still server-rendered per route in one language only.
 */
export type ChromeCopy = {
  skipToContent: string;
  roleSubtitle: string;
  mainNavLabel: string;
  footerNavLabel: string;
  themeToggleNeutral: string;
  themeToLight: string;
  themeToDark: string;
  languageLabel: string;
  controlsLabel: string;
  footerSite: string;
  footerElsewhere: string;
  colophon: string;
  footerPrivacyNote: string;
  pauseMotion: string;
  resumeMotion: string;
  planetTextureCredit: string;
  plutoCredit: string;
  nav: {
    about: string;
    work: string;
    stack: string;
    education: string;
    contact: string;
    cv: string;
    caseStudy: string;
    pequeversoCaseStudy: string;
  };
};

export const chrome: Record<Locale, ChromeCopy> = {
  en: {
    skipToContent: "Skip to content",
    roleSubtitle: professionalHeadline,
    mainNavLabel: "Main",
    footerNavLabel: "Footer",
    themeToggleNeutral: "Switch theme",
    themeToLight: "Switch to light theme",
    themeToDark: "Switch to dark theme",
    languageLabel: "Language",
    controlsLabel: "Language and display",
    footerSite: "Site",
    footerElsewhere: "Profiles",
    colophon: "Built with Next.js, React and TypeScript.",
    footerPrivacyNote:
      "Privacy: no tracking cookies. Your theme preference is saved on this device.",
    pauseMotion: "Pause page motion",
    resumeMotion: "Resume page motion",
    planetTextureCredit: "Planet textures adapted from",
    plutoCredit: "Pluto",
    nav: {
      about: "About",
      work: "Work",
      stack: "Stack",
      education: "Education",
      contact: "Contact",
      cv: "CV",
      caseStudy: "Filomena case study",
      pequeversoCaseStudy: "Pequeverso case study",
    },
  },
  es: {
    skipToContent: "Ir al contenido",
    roleSubtitle: professionalHeadline,
    mainNavLabel: "Principal",
    footerNavLabel: "Pie de página",
    themeToggleNeutral: "Cambiar el tema",
    themeToLight: "Cambiar al tema claro",
    themeToDark: "Cambiar al tema oscuro",
    languageLabel: "Idioma",
    controlsLabel: "Idioma y visualización",
    footerSite: "Sitio",
    footerElsewhere: "Perfiles",
    colophon: "Desarrollado con Next.js, React y TypeScript.",
    footerPrivacyNote:
      "Privacidad: sin cookies de seguimiento. Tu preferencia de tema se guarda en este dispositivo.",
    pauseMotion: "Pausar movimiento de la página",
    resumeMotion: "Reanudar movimiento de la página",
    planetTextureCredit: "Texturas planetarias adaptadas de",
    plutoCredit: "Plutón",
    nav: {
      about: "Sobre mí",
      work: "Trabajo",
      stack: "Stack",
      education: "Educación",
      contact: "Contacto",
      cv: "CV",
      caseStudy: "Caso de estudio de Filomena",
      pequeversoCaseStudy: "Caso de estudio de Pequeverso",
    },
  },
};
