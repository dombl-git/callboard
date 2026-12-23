---
name: scout
description: Search for new acting work, verify it, cull it and publish it to Callboard. Use when asked to update, refresh, search for roles, find auditions or agents, or when the owner pastes choices copied from the site.
---

# Scout

1. **Open the vault.** Ask for the passphrase if you don't have it, then `CALLBOARD_PASSPHRASE='…' node tools/vault.mjs open`. Read `private/profile.json`, `private/sources.md` and `private/rejected.json`.
2. **Record choices.** If the owner pasted choices, merge them into `private/decisions.json` as `{ "<id>": { "s": "saved" | "sent" | "passed", "at": "YYYY-MM-DD" } }`. Look for a pattern in what was passed on and let it steer this search.
3. **Re-check what is there.** Open every live listing's URL. Update facts and `checked`. Remove what has closed or vanished.
4. **Search.** Work through `sources.md`, then go wider. Query by place, type and month, never with personal details. Don't get round logins, CAPTCHAs or blocks; note the source as blocked and move on.
5. **Verify each find.** Open the listing itself. It goes in only if the page is real, names who is behind it, and is open today. Check the year: old audition pages stay online. Copy the line that proves it into `evidence`.
6. **Write it up** in `private/listings.json`. Facts only; leave judgement to the engine. If something isn't stated, say so (`unknown`, `null`), never guess. Anything rejected for being a scam or misleading goes in `rejected.json` with a reason so it isn't found twice.
7. **Add a run** to `private/runs.json`: `{ "date", "searched", "added", "removed", "note" }`. Update `sources.md` with what worked, and `private/watch.json` (`{ "title", "detail", "when", "url" }`) with auditions that are announced but not open yet. Move them to listings when they open.
8. **Publish.** `check`, then `seal`, then the tests, then commit only `docs/vault.json` with a plain message such as `Update vault`, and push.
9. **Report** in a few lines: the best new ones and why, what closes soonest, and what could not be checked.

## Hard lines

Check the age in `private/profile.json` first; anyone under 18 must never be shown work for adult performers. For everyone, leave out anything sexualised, anything asking for money to audition, private meetings, WhatsApp or Telegram contact, and any "Disney" or "Netflix" call that isn't on the company's or its casting director's own site. When unsure, leave it out and say so.

## A listing

```json
{
  "id": "short-stable-slug", "kind": "role | agent",
  "type": "film | tv | commercial | student | theatre | dance | voice | background | program | agency",
  "title": "", "part": "the part or track that fits, in a few words", "company": "",
  "place": "City, ON", "region": "local | ontario | canada | remote | abroad", "travelPaid": null,
  "commute": "true when it means regular in-person rehearsals too far from home", "nearby": "true for a student film outside the region but close enough to travel to", "reach": "agents: true if they say they take talent from the actor's area",
  "age": { "min": 14, "max": 18, "text": "as stated", "performerMin": null },
  "gender": "female | any | male", "ethnicity": "open | white | as stated",
  "union": "non | both | none | unknown | union", "unionText": "optional wording",
  "pay": { "status": "paid | unpaid | unknown", "text": "as stated" },
  "fees": { "kind": "none | optional | membership | tuition | audition | unknown", "text": "" },
  "deadline": "YYYY-MM-DD or null", "dueText": "shown when there is no deadline",
  "auditions": "", "shoots": "", "languages": "",
  "skills": ["only from profile.skills"], "requires": ["anything they insist on, e.g. volleyball"], "themes": ["only from profile.rules.themes"],
  "flags": ["adult | intimate | social | vague | suspicious"], "reasonText": "one line on why it was flagged",
  "summary": "what it is, two sentences", "why": "why it suits this actor, one or two sentences",
  "cautions": ["things to check before applying"],
  "apply": { "how": "exactly what to send", "url": "https://the-listing-itself" },
  "pitch": "optional short note the actor can send, true to the profile",
  "source": "", "evidence": "quoted line", "posted": null, "found": "YYYY-MM-DD", "checked": "YYYY-MM-DD",
  "confidence": "high | medium | low"
}
```

`local` is the actor's own area. `performerMin` is for calls that need performers of a minimum real age, whatever the character's age. Write `why`, `cautions` and `pitch` in plain, warm language, speaking to the actor.
