# Public content and documentary evidence

The website is a self-contained public projection, not a mirror of a private career
workspace. Builds require only committed public source and assets. Notion and
Reactive Resume remain historical external records, not runtime dependencies.

Use [editorial guidelines](editorial-guidelines.md) for locale, claim and catalog
presentation decisions. Content imports require explicit public scope; an asset
existing on the author's computer is not permission to publish its private data.

## CV export

`content/cv-public.json` is generated, not independently edited. To update it,
first reconcile the approved bilingual editorial source with its verified facts,
then run the manual export with explicit local input arguments:

```sh
node tools/export-cv.mjs <approved-editorial-json> <verified-facts-json> <reviewed-release-manifest>
```

After copying the reviewed PDFs, verify the public projection and PDF bytes
against those same inputs without writing files:

```sh
npm run cv:sync:check -- <approved-editorial-json> <verified-facts-json> <reviewed-release-manifest>
```

The Work pages take contractual position titles and public periods directly from
the generated CV projection in both languages. Page-specific narratives and
company labels remain editorial copy; compare their claims with the approved
source during review. The check requires the private inputs only in the local
career workspace; CI continues to build from committed public files alone.

The exporter allows identity name, public email/location, confirmed experience,
approved copy, education, skills, languages and completed credentials. It omits
phone, evidence paths, internal notes, vacancies, hidden sections and source-system
metadata. Rich text becomes escaped React text runs, not injected HTML. HTTPS links
must not include credentials or point back to external resume services.

Provenance hashes connect the public projection with its inputs and reviewed PDF
release without publishing those inputs. Stale source/facts revisions or missing
PDF review stop the export; CI checks the published PDF hashes against that release.
Reconcile changes before exporting: an allowlist/schema cannot prove
that a professional claim is true. Keep applied knowledge distinct from developing
expertise and retain metric qualifiers, team attribution and contractual titles.

CV PDF updates use the established private DOCX/PDF pipeline: reproducible DOCX,
two-page general baseline (US Letter in English, A4 in Spanish), all four rendered
pages reviewed, then explicit manifest-bound promotion. Copy only the two promoted public PDFs. No automatic
Reactive Resume synchronization or professional-platform publication takes place.

When correcting a shared metric, compare the experience page, CV projection and
PDFs before release. Keep the measurement's baseline and qualifier consistent.
Never hand-edit the generated CV JSON or substitute an unreviewed PDF to make
the outputs appear synchronized. Update the reviewed inputs and export instead.

## Official company links

Approved official websites provide context alongside the portfolio's experience and case-study pages:

| Company | Official website |
| --- | --- |
| Rampy | [getrampy.com](https://getrampy.com/) |
| Teamcubation | [teamcubation.com](https://teamcubation.com/) |
| Cooperativa Obrera | [cooperativaobrera.coop](https://www.cooperativaobrera.coop/) |

The experience description remains the source of the author's role, contribution, and results. An external company website supplies public context; it does not independently verify employment or metrics. Keep original company artwork and approved provenance, without implying sponsorship.

Web links to external company sites use the shared external-link component, open a new tab with safe relationship attributes, and provide a localized accessible notice. Internal portfolio navigation stays in the same tab. PDF company links are normal HTTPS hyperlinks; their opening behavior belongs to the document viewer and cannot be guaranteed as a new tab.

Company links in generated CV content must come from reviewed authoring inputs, then pass through the same projection and PDF release process. Do not patch generated JSON or PDF bytes directly. See the [architecture overview](../architecture/overview.md) for the publication boundary.

## Documents

The explicit list in `tools/documents.ts` contains six authorized assets: two
CVs, two completed-course certificates, the original university plan and the original
historical transcript. `content/public-documents.json` records their sizes,
MIME types and SHA-256 hashes. After an approved asset update:

```sh
node tools/documents.ts --write
npm run test:documents
```

Review the hash diff; this command records bytes, not approval. Browser tests check
the served response against the same manifest. No PDF viewers, preload requests,
private roadmaps or additional personal documents are part of the website.

CV download URLs carry the corresponding manifest hash through `resumeDownloads`.
Preserve that cache key when updating documents: a successful deploy can coexist
with a stale response at an unversioned CDN URL. Verify bytes using the actual
download links rendered on the live CV and Contact pages.

The transcript is explicitly authorized in original, unredacted form. Its six-month
administrative validity has expired; the page describes the issue date and historical
status. Academic outcomes remain historical facts. Original Spanish names, course
codes and placements follow the 2012 version-1 plan; English labels are translations.

See [academic reconciliation](../verification/academic-evidence.md) and
[content migration](../verification/content-migration.md) for source decisions.

## Release boundary

Validate content, hashes, all localized routes, visible documents and both themes.
Only task PRs integrate into develop, and only develop can promote to main. Hostinger
deploys main through its native integration. Verify live document hashes after the
deployment; a green GitHub build alone is not proof of a successful hosting release.
