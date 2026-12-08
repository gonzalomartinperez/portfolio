import { type Locale, localePath } from "@config/locales";
import { email, externalLinks } from "@config/site";
import { getContent } from "@content";
import { publicTechnologyCatalog } from "@content/technologies";
import portrait from "@media/identity/portrait.avif";
import Image from "next/image";
import Link from "next/link";
import { TechConstellation } from "@/features/hero/presentation/tech-constellation";
import { ToolCarousel } from "@/features/tool-carousel/presentation/tool-carousel";
import { EvalCaseBlock } from "@/shared/editorial/eval-case";
import { MetricList } from "@/shared/editorial/metric-list";
import { CompanyMark } from "@/shared/identity/company-mark";
import { ExternalLink } from "@/shared/navigation/external-link";
import { cn } from "@/shared/styles/cn";
import { TechnologyMark } from "@/shared/technology/technology-mark";
import { Badge } from "@/shared/ui/badge";
import { buttonVariants } from "@/shared/ui/button";
import { cardVariants } from "@/shared/ui/card";
import { HeroPrinciples, HeroView } from "./hero-view";
import styles from "./home.module.css";

export function HomeView({ locale }: { locale: Locale }) {
  const content = getContent(locale);
  const {
    profile,
    roles,
    filomena,
    portfolioAssistant,
    pequeversoCaseStudy,
    academicResults,
    siteCopy: copy,
  } = content;
  const rampy = roles[0];
  // Measured results first, then the shipped market count stated in the Rampy contributions.
  const rampyMetrics = [
    ...(rampy.metrics ?? []).filter((metric) => ["90%+", "40%"].includes(metric.value)),
    ...(rampy.metrics ?? []).filter((metric) => metric.value === "2×").slice(0, 1),
    copy.home.rampyMarkets,
  ];
  const showcaseScreens = [
    { id: "057", height: 725, label: locale === "es" ? "Rendir el examen" : "Taking the exam" },
    {
      id: "077",
      height: 727,
      label: locale === "es" ? "Evaluar las respuestas" : "Assessing answers",
    },
  ];
  const showcaseStack = filomena.stack.filter((item) =>
    ["Laravel", "Next.js", "React", "TypeScript", "MariaDB", "Redis"].includes(item),
  );

  return (
    <>
      <HeroView locale={locale} />

      <section
        className={cn("section-tight frame", styles.compact)}
        data-home-rampy
        data-analytics-region="home-experience"
        data-analytics-exposure="home-experience"
      >
        <div className="section-head">
          <p className="eyebrow">{copy.home.rampyEyebrow}</p>
          <h2>{copy.home.rampyHeading}</h2>
        </div>
        <div data-slot="card" className={cn(cardVariants(), styles.highlight)}>
          <div className={styles.roleIdentity}>
            <CompanyMark company={rampy.slug} />
            <p className={styles.rolePeriod}>{rampy.period}</p>
          </div>
          <p>
            <Link className={styles.rolePosition} href={localePath(locale, "/work#rampy")}>
              {rampy.position}
            </Link>{" "}
            <span className={styles.roleCompany}>· {rampy.company}</span>
          </p>
          <p className={styles.roleContext}>{rampy.context}</p>
          <MetricList metrics={rampyMetrics} />
          <div className="actions">
            <Link className={buttonVariants()} href={localePath(locale, "/work#rampy")}>
              {copy.home.rampyCta}
            </Link>
          </div>
        </div>
      </section>

      <section
        className={cn("section-tight frame", styles.compact)}
        data-analytics-exposure="home-featured"
        id="projects"
      >
        <div className="section-head">
          <p className="eyebrow">{copy.home.selectedEyebrow}</p>
          <h2>{copy.home.selectedHeading}</h2>
        </div>

        <div className={styles.projects}>
          <article
            data-slot="card"
            data-home-project="portfolio-assistant"
            className={cn(cardVariants(), styles.project)}
          >
            <h3 className={styles.featureTitle}>
              <Link href={localePath(locale, "/work#project-portfolio-assistant")}>
                {portfolioAssistant.name}
              </Link>
            </h3>
            <p className={styles.featureTagline}>{portfolioAssistant.tagline}</p>
            <p className={styles.featureContext}>{portfolioAssistant.summary}</p>
            <p className={styles.featureAttribution}>{portfolioAssistant.attribution}</p>
            {portfolioAssistant.evalCase && (
              <EvalCaseBlock
                className={cn(styles.evalCase, "flow-tight")}
                evalCase={portfolioAssistant.evalCase}
                id="home-portfolio-assistant-eval-case"
                locale={locale}
              />
            )}
            <div className="actions">
              {portfolioAssistant.links.map((link) => (
                <ExternalLink
                  className={buttonVariants({ variant: "outline" })}
                  href={link.href}
                  key={link.href}
                  locale={locale}
                >
                  {link.label}
                </ExternalLink>
              ))}
            </div>
          </article>

          <article
            data-slot="card"
            data-home-project="pequeverso"
            className={cn(cardVariants(), styles.project)}
          >
            <p className="eyebrow">{pequeversoCaseStudy.eyebrow}</p>
            <h3 className={styles.featureTitle}>
              <Link href={localePath(locale, "/work/pequeverso")}>{pequeversoCaseStudy.title}</Link>
            </h3>
            <p className={styles.featureContext}>{pequeversoCaseStudy.overview.body[0]}</p>
            <p className={cn(styles.featureContext, styles.desktopOnly)}>
              {pequeversoCaseStudy.built.body[2]}
            </p>
            <p className={styles.featureContext}>{copy.home.pequeversoStatus}</p>
            <div className="actions">
              <Link className={buttonVariants()} href={localePath(locale, "/work/pequeverso")}>
                {copy.actions.viewCaseStudy}
              </Link>
            </div>
          </article>
        </div>
      </section>

      <section className={cn("section-tight frame", styles.compact)}>
        <div className="section-head">
          <p className="eyebrow">{copy.home.workEyebrow}</p>
          <h2>{copy.home.workHeading}</h2>
        </div>

        <article
          data-slot="card"
          data-featured-project="filomena"
          className={cn(cardVariants(), styles.feature)}
        >
          <div className={styles.showcase}>
            <div className={styles.productScreens}>
              <figure>
                <Link className={styles.featureImage} href={localePath(locale, "/work/filomena")}>
                  <Image
                    alt={content.galleryAlt["040"]}
                    src="/filomena/filomena-040.webp"
                    width={1600}
                    height={723}
                    sizes="(min-width: 64rem) 34rem, (min-width: 52rem) 48vw, 90vw"
                    unoptimized
                  />
                </Link>
                <figcaption>
                  {locale === "es"
                    ? "Administrar y monitorear exámenes"
                    : "Managing and monitoring exams"}
                </figcaption>
              </figure>
              <div className={styles.screenPreviews}>
                {showcaseScreens.map((screen) => (
                  <figure key={screen.id}>
                    <div className={styles.previewImage}>
                      <Image
                        alt={content.galleryAlt[screen.id]}
                        src={`/filomena/filomena-${screen.id}.webp`}
                        width={1600}
                        height={screen.height}
                        sizes="(min-width: 64rem) 16rem, (min-width: 52rem) 23vw, 44vw"
                        unoptimized
                      />
                    </div>
                    <figcaption>{screen.label}</figcaption>
                  </figure>
                ))}
              </div>
            </div>

            <div className={styles.productStory} data-analytics-region="home-featured">
              <div className={styles.featureTop}>
                <Badge variant="outline">
                  {locale === "es" ? "Producto en producción" : "Production product"}
                </Badge>
                <p className="mono muted">{filomena.period}</p>
              </div>
              <div>
                <h3 className={styles.featureTitle}>
                  <Link href={localePath(locale, "/work/filomena")}>{filomena.name}</Link>
                </h3>
                <p className={styles.featureTagline}>{filomena.tagline}</p>
              </div>
              <p className={styles.featureContext}>{filomena.summary}</p>
              <p className={styles.featureAttribution}>{filomena.attribution}</p>
              <ul
                className="tags"
                aria-label={locale === "es" ? "Tecnologías del proyecto" : "Project technologies"}
              >
                {showcaseStack.map((item) => {
                  const technology = publicTechnologyCatalog.find(
                    (technology) => technology.name === item,
                  );
                  return (
                    <li key={item}>
                      <Badge variant="outline" className={cn("font-mono", styles.technologyChip)}>
                        {technology && <TechnologyMark technology={technology} size={16} />}
                        {item}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
              <div className="actions">
                <Link className={buttonVariants()} href={localePath(locale, "/work/filomena")}>
                  {copy.actions.readCaseStudy}
                </Link>
                <ExternalLink
                  className={buttonVariants({ variant: "outline" })}
                  href={externalLinks.filomenaBackend}
                  locale={locale}
                >
                  {copy.actions.sourceOnGithub}
                </ExternalLink>
              </div>
            </div>
          </div>
          <div className={styles.showcaseMetrics}>
            <MetricList metrics={filomena.metrics.slice(0, 3)} />
          </div>
        </article>
      </section>

      <section className={cn("section-tight frame", styles.compact)}>
        <div className="section-head">
          <p className="eyebrow">{copy.home.experienceEyebrow}</p>
          <h2>{copy.home.experienceHeading}</h2>
        </div>

        <ol className={styles.roles}>
          {roles.map((role) => (
            <li className={styles.role} key={role.slug}>
              <div className={styles.roleIdentity}>
                <CompanyMark company={role.slug} />
                <p className={styles.rolePeriod}>{role.period}</p>
              </div>
              <div>
                <p>
                  <Link
                    className={styles.rolePosition}
                    href={localePath(locale, `/work#${role.slug}`)}
                  >
                    {role.position}
                  </Link>{" "}
                  <span className={styles.roleCompany}>· {role.company}</span>
                </p>
                <p className={styles.roleContext}>{role.homeSummary ?? role.context}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="actions flow">
          <Link
            className={buttonVariants({ variant: "outline" })}
            href={localePath(locale, "/work")}
          >
            {copy.actions.fullExperience}
          </Link>
        </div>
      </section>

      <section
        className={cn("section frame", styles.compact)}
        data-analytics-region="home-about"
        data-analytics-exposure="home-about"
      >
        <div className={styles.split}>
          <div className="portrait-frame">
            <Image
              alt={`${profile.name}, ${profile.role}`}
              placeholder="blur"
              sizes="(min-width: 52rem) 20rem, 100vw"
              src={portrait}
              unoptimized
            />
          </div>

          <div>
            <div className="section-head">
              <p className="eyebrow">{copy.home.whoEyebrow}</p>
              <h2>{copy.home.whoHeading}</h2>
            </div>
            <div className="prose flow-tight">
              <p>{profile.summary}</p>
              <p>{copy.home.whoParagraph}</p>
              <p>
                {copy.home.whoAssistant.lead}
                <Link href={localePath(locale, "/work#project-portfolio-assistant")}>
                  {copy.home.whoAssistant.link}
                </Link>
                {copy.home.whoAssistant.tail}
              </p>
            </div>

            <dl className={styles.facts}>
              <div>
                <dt className={styles.factLabel}>{copy.home.factCurrently}</dt>
                <dd className={styles.factValue}>{profile.currentPosition}</dd>
              </div>
              <div>
                <dt className={styles.factLabel}>{copy.home.factExperience}</dt>
                <dd className={styles.factValue}>
                  {copy.home.experienceSince(profile.experienceLength, profile.experienceSince)}
                </dd>
              </div>
              <div>
                <dt className={styles.factLabel}>{copy.home.factBasedIn}</dt>
                <dd className={styles.factValue}>
                  {profile.location} ({profile.timezone})
                </dd>
              </div>
              <div>
                <dt className={styles.factLabel}>{copy.home.factLanguages}</dt>
                <dd className={styles.factValue}>{copy.home.languagesValue}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <HeroPrinciples locale={locale} />

      <TechConstellation
        heading={copy.stack.groupedHeading}
        note={copy.stack.groupedIntro}
        locale={locale}
      />

      <ToolCarousel locale={locale} />

      <section
        className={cn("section-tight frame", styles.compact)}
        data-analytics-region="home-education"
        data-analytics-exposure="home-education"
      >
        <div className="section-head">
          <p className="eyebrow">{copy.home.educationEyebrow}</p>
          <h2>{copy.home.educationHeading}</h2>
          <p>{copy.home.educationBody}</p>
        </div>
        <div className={cn("flow", styles.desktopOnly)}>
          <MetricList metrics={academicResults} />
        </div>
        <div className="actions flow">
          <Link
            className={buttonVariants({ variant: "outline" })}
            href={localePath(locale, "/education")}
          >
            {copy.actions.academicRecord}
          </Link>
        </div>
      </section>

      <section
        className={cn("section-tight frame", styles.compact)}
        data-analytics-region="home-contact"
        data-analytics-exposure="home-contact"
      >
        <div data-slot="card" className={cn(cardVariants(), styles.closing)}>
          <h2>{copy.home.closingHeading}</h2>
          <div className={styles.closingMessage}>
            <p className={styles.closingQuestion}>{copy.home.closingBody}</p>
            <p className={styles.closingInvitation}>{copy.home.closingInvitation}</p>
            <p>{copy.home.closingAvailability}</p>
          </div>
          <div className="actions">
            <a
              className={buttonVariants()}
              data-analytics-event="contact_link_open"
              data-analytics-target="email"
              href={`mailto:${email}`}
            >
              {copy.actions.emailMe}
            </a>
            <Link
              className={buttonVariants({ variant: "outline" })}
              href={localePath(locale, "/contact")}
            >
              {copy.actions.allContact}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
