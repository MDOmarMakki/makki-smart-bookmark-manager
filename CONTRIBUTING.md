# Contributing

Thanks for helping improve **Makki Smart Bookmark Manager** — created by [MD Omar Makki](https://mdomarmakki.com), maintained by [Tech Makki](https://techmakki.com).

## Ground rules
- Vanilla JS/CSS/HTML, **no build step** — the repo must load unpacked as-is.
- No tracking, no analytics, no remote code, no new permissions without a clear justification.
- Keep it lightweight (<1 MB package).

## Dev setup
1. `chrome://extensions` → Developer mode → **Load unpacked** → this folder.
2. Edit, then click the reload icon on the extension card.
3. Run tests: `node tests/core.test.js && node tests/vault.test.js && node tests/backup-pin.test.js && node tests/pagination.test.js`

## Easy contributions
- **New UI language:** add a key in `lib/i18n.js` (copy `en`, translate values).
- **Board template pack:** add a JSON file in `templates/` (copy an existing one).
- Bug fixes and accessibility improvements.

## Pull requests
Keep PRs small and focused. Describe what changed and how you tested it.
