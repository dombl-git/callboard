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

A cute 2010s scrapbook blog in pastel pink and green, on clean cream paper. Patterned paper, stitching and cut-outs are the accent; plain space is the background. Keep it handmade, but keep it calm.

- **One of each.** The header has one pattern and one sticker, and a pick has one cut-out picture. Everywhere else is plain. Don't add decoration that doesn't tell the actor something.
- **Three places, one flow.** Roles (review the picks, then browse the rest), Saved (what to send, soonest first), Agents. Everything about the actor and the search goals sits folded up in Settings. A fact appears in one place only.
- **The bloom means something.** Six petals are the six requirements, clockwise from the top (age, where, pay, union, part, skills). Each has its own patterned paper, and the same paper marks that fact in the list. Patterned matches, stitched outline needs asking, crossed doesn't match.
- **Pictures are real cut-outs**: public-domain museum objects with a white die-cut edge, plus paper-craft ones drawn to match. A listing's type picks its prop (`SHELF` in `app.js`), and `PROPS` gives the paper it stands out against. Add only CC0 or original pictures, and record them in `docs/img/CREDITS.md`.
- **Type has four jobs**: Oleo Script for titles and buttons, Gelasio for reading, Special Elite for dates and labels, Gochi Hand for anything handwritten.
- **Motion is paper craft.** Things pressed down use `--spring`, things that travel use `--settle`. Honour reduced motion.
- The actor's name appears only after unlocking, from the vault.
- Check new work at 390px and 1366px.
