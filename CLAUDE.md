# Callboard

A private casting board for one actor, published as a static site from `docs/` with GitHub Pages.

- **You are the researcher.** You search, verify and write up listings. The site cannot do this: it is static, and casting sites block browser scraping.
- **The site is the filter.** `docs/engine.js` culls, scores and sorts in the browser against the actor's rules, drops listings the day after they close, and remembers what was saved, sent or passed.

When asked to update, search, refresh or record choices, follow the `scout` skill.

## Privacy comes first

This repository is public. Everything about them and every listing lives only inside `docs/vault.json`, encrypted with their passphrase.

- Plain data lives in `private/`, which is git-ignored. Never commit it, and never `git add -f`.
- Never put the actor's name, age, city, profile or listings in code, comments, this file, commit messages, branch names, issues or pull requests.
- Never put them in a search query, form or request to another site either. Search generically.
- Keep the vault to what the search and the site use. No surname, contact details, schools or teachers.
- Never write the passphrase to a file, a commit or a log. Ask for it, and pass it as `CALLBOARD_PASSPHRASE` for the one command.

## Commands

| | |
|---|---|
| `node tools/vault.mjs open` | decrypt `docs/vault.json` into `private/` |
| `node tools/vault.mjs check` | validate, and print what will show and what is culled |
| `node tools/vault.mjs seal` | validate and encrypt into `docs/vault.json` |
| `node tools/vault.mjs passphrase` | suggest a new passphrase; `seal` with it to change the lock |
| `node --test "tools/*.test.mjs"` | test the culling rules |
| `node tools/preview.mjs` | one-file `preview.html`, still locked |

No dependencies and no build step. Pages serves `docs/` as it is.

## Design

A cute, quiet blog in pastel pink and sage on cream. Flat colour, real objects and generous width. An earlier version used gingham, stitching and stickers; it read as childish and cluttered, so don't bring patterns back.

- **Colour has jobs.** Pink means yes: petals that match, saved hearts, the main button. Sage sits behind pictures. Text is deep green. Nothing else gets a colour.
- **Use the whole width.** A pick spreads across the page as picture, words and flower; lists are tables with a column for each fact. Side margins are `--edge`. Don't centre a narrow column on a desktop.
- **Two typefaces.** Cherry Swash for the title and every heading, so they always match. Overlock for everything else, including buttons and labels.
- **The flower means something.** Six petals are the six requirements, clockwise from the top (age, where, pay, union, part, skills). Pink matches, a dashed outline isn't stated and is worth asking, a gap with a cross doesn't match. On a pick, each fact is written beside its own petal.
- **Pictures are real objects** cut out in their own colours, one for each pick. A listing's type picks its picture (`SHELF` in `app.js`). Add only CC0 or public-domain photographs, and record them in `docs/img/CREDITS.md`.
- **Three places, one flow.** Roles, Saved, Agents. The actor's details and search goals stay in Settings. A fact appears in one place only.
- Things that land use `--spring`, things that travel use `--settle`. Honour reduced motion.
- The actor's name appears only after unlocking, from the vault.
- Check new work at 390px, 820px, 1366px and 1920px.
