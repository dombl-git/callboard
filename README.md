# Callboard

A private, password-locked casting board that runs entirely on GitHub Pages.

Claude Code does the research and publishes an encrypted file. The site unlocks it in the browser, then culls, scores and sorts the listings on the device.

**To update it**, open this repository in Claude Code and type `/scout`, or paste what the site's *Copy my choices for Claude* button gives you.

**How the lock works.** Listings and profile are stored as AES-256-GCM ciphertext in `docs/vault.json`. The key is derived from the passphrase with PBKDF2 (600,000 rounds) and never leaves the browser. Without the passphrase there is nothing to read, here or on the site. The strength of the lock is the strength of the passphrase.

**To publish**, set Settings → Pages → Deploy from a branch → `main` / `docs`.

Fonts: Oleo Script, Gelasio and Gochi Hand (SIL Open Font License), Special Elite (Apache License 2.0). See `docs/fonts/LICENSE.txt`.

Pictures: public-domain objects from the Metropolitan Museum of Art, the Cleveland Museum of Art and the Smithsonian, listed in `docs/img/CREDITS.md`, plus original paper-craft drawings.
