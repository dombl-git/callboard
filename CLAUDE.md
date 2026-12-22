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

Pastel pink, one type family, white surfaces, one rose accent. The bloom is the signature and it means something: six petals are the six requirements, clockwise from the top (age, where, pay, union, part, skills). Filled matches, outlined needs checking. Things that open use `--spring`; things that travel use `--settle`. Keep new work inside that vocabulary, honour reduced motion, and check it at 390px and 1366px.
