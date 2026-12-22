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

A cut-paper garden: real rose engravings, theatre tickets and torn paper around a calm page. Think of a 2010s blog with a collage for a header. Earlier versions tried gingham and stickers (childish), then flat colour (bland), then a picture on every listing (strange). Don't go back to any of them.

- **The collage stays at the edges.** It fills the way in, then becomes the header, and a garden closes the page. What you read sits on plain paper. No picture on a listing, and no drawn flowers.
- **The way in is the header.** One scene, two states: `.locked` and open, with `.opening` between them. The torn page rises, the roses part and settle behind it, the title travels up and the name is written in. Nothing cuts or fades to another screen. Each plant's place in both states is set in `styles.css` (`--x --y --s` open, `--lx --ly` locked).
- **Listings are notices on a board.** Six at a time; when one comes down, the next goes up. Paper colour is the kind of work: blush for stage, sage for screen and voice, ivory for the rest (`STOCK` in `app.js`).
- **Say the match in words.** "5 of 6 match, ask about pay". The detail page lists all six facts with a tick, a question mark or a cross.
- **Three typefaces, three jobs.** Elsie for the title and every heading, so they match. Overlock for everything you read or press. La Belle Aurore, handwritten in rose, only for her name and short notes.
- **Colour.** Pink wall, cream page, deep green text and main buttons, rose for handwriting and marks.
- **Use the whole width.** Three notices across on a desktop, two on a tablet, a sideways row on a phone. Lists are tables with a column for each fact. Side margins are `--edge`.
- **Three places, one flow.** Roles, Saved, Agents. The actor's details and search goals stay in Settings.
- Things that land use `--spring`, things that travel use `--settle`, the opening uses `--glide`. Honour reduced motion.
- Add only CC0 or public-domain pictures, and record them in `docs/img/CREDITS.md`.
- The actor's name appears only after unlocking, from the vault.
- Check new work at 390px, 820px, 1366px and 1920px.
