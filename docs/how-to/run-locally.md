# Run the site locally

Setup, the default configuration and every npm command. Compact commands are in the [README](../../README.md#quickstart).

Use the exact Node.js version in [.nvmrc](../../.nvmrc), with an npm version satisfying
[package.json](../../package.json). The committed [lockfile](../../package-lock.json) is the
installation source of truth. Local tool versions and the separate managed-hosting
compatibility baseline are documented in [technology decisions](../reference/technology-catalogue.md);
a local upgrade does not change the hosting environment.

```sh
nvm install
nvm use
npm ci
npm run dev
```

Open `http://localhost:3000`. No database, credentials, or external services are required
for the default assistant- and analytics-disabled site. Keep local configuration out of version control;
see [configuration and assistant activation](../explanation/native-assistant.md)
and the [deployment guide](../how-to/deploy-hostinger.md) before changing deployment settings.
On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm`.

<details>
<summary><b>All commands</b></summary>

| Command | Purpose |
| --- | --- |
| `npm run build` | Compile Next.js with Webpack for hosting compatibility; no Biome invocation |
| `npm run check` | Repository checks, formatting, lint, and one production build with type validation |
| `npm run setup` | Verify Node matches `.nvmrc`, install locked dependencies and run `npm run check` (the devcontainer runs it on create) |
| `npm run typecheck` | Fast standalone type validation without a production build |
| `npm run test:secrets` | Scan tracked files/history with verified Gitleaks and synthetic regression probes |
| `npm run test:secrets:artifacts` | Scan the sanitized CI transfer; see the development guide |
| `npm run test:dependency-policy` | Verify read-only dependency assessment and negative update fixtures |
| `npm run test:analytics` | Check the frozen ingest schema, closed dimensions and bounded delivery failures |
| `npm run test:architecture` | Check negative fixtures, module boundaries, cycles and client/server separation |
| `npm run test:repository` | Check UTF-8, local links, skill adapters, and compiler version alignment |
| `npm run test:smoke` | After `build`, check the production server responds correctly |
| `npm run test:browser` | After `build`, exercise desktop/mobile routes, axe and scene fallbacks |
| `npm run test:site` | Reuse one build with sequential rendered HTTP and browser HTTPS fixtures |
| `npm run test:documents` | Verify approved local document signatures, sizes and hashes |
| `npm run test:identity` | Verify favicon and PNG outputs match the approved avatar source |
| `npm run identity:build` | Regenerate compatibility icons after an approved avatar change |
| `npm run format` | Apply formatting and safe Biome fixes |
| `npm run start` | Serve the previously built production app |

</details>

The [autonomy specification](../specs/portfolio-autonomy.md) covers the local CV,
academic evidence, prioritized technology catalogue and reversible scene. The
[public-content contract](../reference/public-content.md) explains how approved exports are
updated without giving the public build access to private sources.

