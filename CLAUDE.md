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

A paper scrapbook: a cut-out title, notices taped to a page, and stickers to press. Think of a 2010s blog made with scissors and glue. Earlier versions went wrong with too many stickers and patterns (childish), flat colour (bland), a picture on every listing (strange), and engravings, tickets and roses around the header (unwanted). Don't go back to any of them.

- **One kit of cut-outs.** The title letters, six petals, the heart, the cross, the paper plane and the tape, all patterned paper with a white scissor edge (`docs/img`). Pattern stays on these small pieces. Paper behind them is plain. Every cut-out does a job; there are no decorative pictures, in the header, the footer or on a listing.
- **The flower is the match.** Six petals, one fact each, always in the same place, clockwise from the top: age, place, pay, union, part, skills (`bloom` in `app.js`). Pink matches, a dashed cutting line is to check, a torn stub is no match. Always pink. Large on a card, small in a list, with a key beside the heading.
- **Pictures before words.** A notice shows the title, the part, a calendar page, the flower, where and pay. Each fact and each kind of work has one small drawing, the same everywhere (`DRAW`). Longer text waits on the card, folded away where it can be. Don't add sentences to the page.
- **Stickers are the buttons.** Heart saves, cross passes, plane means sent. The same sticker lands on the card when it's pressed. Pressing again takes it off.
- **Open a role and it's a deck.** The neighbours show at both sides. Arrow keys, arrows on screen, a swipe, a drag or a click on a neighbour move along. Saving or passing brings up the next. It holds whatever list was clicked: the picks, the filtered list, saved or agents.
- **The way in is the header.** One title, two places: `.locked` and open, with `.opening` between them. It glides up, the torn page rises, the name is stuck on and the petals open. Nothing cuts or fades to another screen.
- **Listings are notices on a board.** Six at a time; when one comes down, the next goes up. Paper colour is the kind of work: blush for stage, sage for screen and voice, ivory for the rest (`STOCK`).
- **Three typefaces, three jobs.** Caprasimo for headings and sticker labels, to match the letters. Overlock for everything you read. La Belle Aurore, handwritten in rose, only for the name and short notes.
- **Colour.** Pink wall, cream page, deep green text and main buttons, rose for handwriting and marks. Yellow only in the title, the eye of the flower and some tape.
- **Use the whole width.** Three notices across on a desktop, two on a tablet, a sideways row on a phone. Lists are tables with a column for each fact. Side margins are `--edge`.
- **Three places, one flow.** Roles, Saved, Agents. The actor's details and search goals stay in Settings.
- Things that land use `--spring`, things that travel use `--settle`, the opening uses `--glide`. Honour reduced motion.
- Anything not made for this site must be CC0, public domain or openly licensed. Record it in `docs/img/CREDITS.md`.
- The actor's name appears only after unlocking, from the vault.
- Check new work at 390px, 820px, 1366px and 1920px, and with a finger, a mouse and the keyboard.
