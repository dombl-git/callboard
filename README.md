# Callboard

A private, password-locked casting board that runs entirely on GitHub Pages.

Claude Code does the research and publishes an encrypted file. The site unlocks it in the browser, then culls, scores and sorts the listings on the device.

**To update it**, open this repository in Claude Code and type `/scout`, or paste what the site's *Copy my choices for Claude* button gives you.

**How the lock works.** Listings and profile are stored as AES-256-GCM ciphertext in `docs/vault.json`. The key is derived from the passphrase with PBKDF2 (600,000 rounds) and never leaves the browser. Without the passphrase there is nothing to read, here or on the site. The strength of the lock is the strength of the passphrase.

**To publish**, set Settings → Pages → Deploy from a branch → `main` / `docs`.

Fonts: Caprasimo, Overlock and La Belle Aurore (SIL Open Font License). See `docs/fonts/LICENSE.txt`.

Pictures: the cut-paper letters, petals and stickers were made for this site. The paper grain is from a museum print released under CC0. See `docs/img/CREDITS.md`.
