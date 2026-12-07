import { env } from "@config/env.server";
import { defaultLocale } from "@config/locales";
import { getContent } from "@content";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { isAnalyticsEnabled } from "@/features/analytics/application/availability";
import { analyticsEndpoint } from "@/features/analytics/config";
import { AnalyticsHost } from "@/features/analytics/entry";
import { isAssistantEnabled } from "@/features/assistant/application/availability";
import { AssistantHost } from "@/features/assistant/presentation/assistant-host";
import { AmbientField } from "@/features/solar-system/presentation/ambient-field";
import { solarTextureVersions } from "@/features/solar-system/texture-data";
import { motionScript } from "@/shared/motion/motion-storage";
import { PageMotion } from "@/shell/page-motion";
import { PrivacyDisclosure } from "@/shell/privacy-disclosure";
import { SiteFooter } from "@/shell/site-footer";
import { SiteHeader } from "@/shell/site-header";
import { layoutMetadata, sharedViewport } from "@/views/metadata";
import { ProfileJsonLd } from "@/views/profile-json-ld";
import { fontClassName } from "./fonts";
import "./globals.css";

export const metadata: Metadata = layoutMetadata(defaultLocale);
export const viewport: Viewport = sharedViewport;

/**
 * One root layout for both languages.
 *
 * Next.js reloads the page when navigating between separate root layouts, so a language switch
 * used to cost a full document load. Sharing a single layout makes it an ordinary client-side
 * navigation instead. The cost is that `<html lang>` is server-rendered as the default locale
 * and corrected on the client; each Spanish page still marks its own content with `lang="es"`
 * in the server HTML, which is what assistive technology actually reads.
 */
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t}}catch(e){}${motionScript}`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const assistantEnabled = isAssistantEnabled(env.assistantEnabled);
  const analyticsEnabled = isAnalyticsEnabled(env.analyticsEnabled);
  const analyticsUrl = analyticsEnabled ? analyticsEndpoint(env.analyticsIngestUrl) : null;
  return (
    <html className={fontClassName} lang={defaultLocale} suppressHydrationWarning>
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: this must run before first paint to prevent a theme flash; the content is a fixed literal.
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body>
        <AmbientField textureVersions={solarTextureVersions} />
        <SiteHeader
          skipToProjects={{
            en: getContent("en").siteCopy.chrome.skipToProjects,
            es: getContent("es").siteCopy.chrome.skipToProjects,
          }}
        />
        <main id="main" tabIndex={-1}>
          <PageMotion>{children}</PageMotion>
        </main>
        <SiteFooter
          privacyDisclosure={{
            en: (
              <PrivacyDisclosure
                analyticsEnabled={analyticsEnabled}
                assistantEnabled={assistantEnabled}
                locale="en"
              />
            ),
            es: (
              <PrivacyDisclosure
                analyticsEnabled={analyticsEnabled}
                assistantEnabled={assistantEnabled}
                locale="es"
              />
            ),
          }}
        />
        <ProfileJsonLd />
        {assistantEnabled ? <AssistantHost /> : null}
        {analyticsUrl ? <AnalyticsHost endpoint={analyticsUrl} /> : null}
      </body>
    </html>
  );
}
