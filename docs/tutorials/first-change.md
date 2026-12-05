# Make your first change

You will set up the repository, run the site, make a small reviewed change and open a pull request.
It takes about 20 minutes plus the first full check.

1. Install the Node.js version pinned in `.nvmrc`, then run `npm run setup`. It verifies Node,
   installs locked dependencies and runs `npm run check`.
2. Start the site with `npm run dev` and open `http://localhost:3000`. No credentials are needed;
   the assistant and analytics are disabled by default.
3. Create a branch from `develop`, for example `docs/fix-typo`. Never work on `develop` or `main`.
4. Edit one string in a file under `content/` (both locales if it is interface copy) and confirm the
   change in the browser. Follow the [editorial guidelines](../reference/editorial-guidelines.md).
5. Run `npm run check`. It mirrors the required CI gate.
6. Commit with a Conventional Commit message and open a pull request against `develop`.

Next steps: the [development guide](../how-to/develop.md) covers conventions and review, and
[run locally](../how-to/run-locally.md) lists every command.
