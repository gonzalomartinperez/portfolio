import type { Locale } from "@config/locales";
import { email } from "@config/site";
import { privacy } from "@content/privacy";
import styles from "./site-footer.module.css";

/**
 * The privacy disclosure in one language. It renders on the server and reaches the footer as a
 * prop, so the long privacy text travels in the page payload instead of the shared client bundle.
 */
export function PrivacyDisclosure({
  locale,
  assistantEnabled,
  analyticsEnabled,
}: {
  locale: Locale;
  assistantEnabled: boolean;
  analyticsEnabled: boolean;
}) {
  const copy = privacy[locale];
  return (
    <details className={styles.privacyNote} data-privacy-disclosure>
      <summary>{copy.title}</summary>
      <div className="prose">
        <p>{copy.introduction}</p>
        <p>{copy.theme}</p>
        <p>{copy.hosting}</p>
        <p>{copy.external}</p>
        <p data-privacy-assistant={assistantEnabled ? "enabled" : "disabled"}>
          {assistantEnabled ? copy.assistantOn : copy.assistantOff}
        </p>
        <p data-privacy-analytics={analyticsEnabled ? "enabled" : "disabled"}>
          {analyticsEnabled ? copy.analyticsOn : copy.analyticsOff}
        </p>
        <p>
          {copy.contact} <a href={`mailto:${email}`}>{email}</a>.
        </p>
      </div>
    </details>
  );
}
