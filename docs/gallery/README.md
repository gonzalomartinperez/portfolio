# README gallery

Screenshots of the public production site used in the repository [README](../../README.md) and this documentation.
They show only content already published on the site; the assistant is disabled in the
captured build.

Regenerate them from a production build with a hardware GPU:

```sh
npm run build
npm run start
# in another shell
node tools/capture-gallery.mjs
```

[`capture-gallery.mjs`](../../tools/capture-gallery.mjs) renders desktop shots at
1440 × 900 CSS px with a device pixel ratio of 2 and mobile shots with Playwright's Pixel 7
profile, then has Chromium downscale them with high-quality smoothing and encode WebP at
quality 0.86 (1920 px wide for desktop, 780 px for mobile). The hero is frozen with its
`sceneProgress` parameter; the solar scene runs normally, so each capture is one frame of a
continuous animation. Captured on 2026-10-13 from `develop` during the preparation
cohort originally labeled `v1.1.0`. The [release history](../release-history.md#historical-source-anchors)
preserves that label's original source anchor. Relabeling a later cut does not
regenerate these captures or transfer their verification to the newer source.

## Gallery

Captured from the production build at 2× density (desktop 1440 × 900 CSS px, Pixel 7 for
mobile) on a hardware GPU. The scene animates continuously; these are single frames.

<table>
  <tr>
    <td colspan="2"><img src="home-flythrough-dark.webp" alt="The camera flying through the particle sphere toward the Sun, with near points growing into soft sprites over the solar system"><br><sub><b>Home · fly-through.</b> Scrolling carries the camera through the sphere; near points gain real parallax before the toolkit settles.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="home-toolkit-dark.webp" alt="Home technology toolkit settled into a labeled grid over the receding solar scene"><br><sub><b>Home · technology toolkit.</b> Logos settle into a labeled grid as a wave; the scene recedes behind it.</sub></td>
    <td width="50%"><img src="home-featured-project-dark.webp" alt="Featured Filomena project card with product screenshots, technologies and production metrics"><br><sub><b>Home · featured project.</b> Product screenshots, stack and production outcomes.</sub></td>
  </tr>
  <tr>
    <td><img src="work-architecture-dark.webp" alt="Work page with an interactive product architecture diagram and an open component detail panel"><br><sub><b>Work · architecture.</b> Interactive diagrams with component details.</sub></td>
    <td><img src="filomena-architecture-dark.webp" alt="Filomena case study architecture diagram from web frontend to REST API, data, cache and observability"><br><sub><b>Filomena · architecture.</b> The rebuilt exam platform, from browser to data.</sub></td>
  </tr>
  <tr>
    <td><img src="filomena-gallery-light.webp" alt="Filomena case study gallery with workflow filters and reviewed application screens"><br><sub><b>Filomena · application gallery.</b> 43 reviewed screens with workflow filters.</sub></td>
    <td><img src="about-light.webp" alt="About page in the light theme with headline, narrative and portrait"><br><sub><b>About · light theme.</b> The scene becomes an ink-and-paper atlas.</sub></td>
  </tr>
  <tr>
    <td><img src="stack-light.webp" alt="Searchable technology catalog with category filters and linked experience"><br><sub><b>Stack.</b> Searchable catalog linked to the experience behind each entry.</sub></td>
    <td><img src="education-dark.webp" alt="Education curriculum with course names in both languages and grade badges"><br><sub><b>Education.</b> Curriculum with original names, dates and grades.</sub></td>
  </tr>
  <tr>
    <td><img src="contact-dark.webp" alt="Contact page with email, LinkedIn, GitHub and CV downloads"><br><sub><b>Contact.</b> Direct channels and bilingual CV downloads.</sub></td>
    <td><img src="home-hero-es-light.webp" alt="Spanish home page in the light theme"><br><sub><b>Español · light theme.</b> Every route mirrors under <code>/es</code>.</sub></td>
  </tr>
</table>

## Solar explorer

A glass dock steps through every body, zooms, rotates and resets; the caption names and
classifies the current selection.

<table>
  <tr>
    <td width="33%"><img src="explorer-system.webp" alt="Immersive explorer showing the Sun, nine orbits, the asteroid belt and the Milky Way"><br><sub><b>The full system.</b> Sun, nine orbits and the Moon.</sub></td>
    <td width="33%"><img src="explorer-saturn.webp" alt="Saturn close-up with ring shadows cast on the planet and the planet's shadow on the rings"><br><sub><b>Saturn.</b> Shadows cast both ways between planet and rings.</sub></td>
    <td width="33%"><img src="explorer-earth.webp" alt="Earth close-up with oceans, clouds, city lights on the night side and the Moon"><br><sub><b>Earth.</b> Ocean glint, clouds, night lights and the Moon.</sub></td>
  </tr>
</table>

## Mobile

<table>
  <tr>
    <td width="25%"><img src="mobile-home-dark.webp" alt="Mobile home hero with the technology sphere"></td>
    <td width="25%"><img src="mobile-about-light.webp" alt="Mobile About page in the light theme"></td>
    <td width="25%"><img src="mobile-work-dark.webp" alt="Mobile architecture diagram on the Work page"></td>
    <td width="25%"><img src="mobile-explorer-jupiter.webp" alt="Mobile solar explorer focused on Jupiter"></td>
  </tr>
</table>

