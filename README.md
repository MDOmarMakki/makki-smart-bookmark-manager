# Makki Smart Bookmark Manager

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-rose.svg)](LICENSE) [![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-coming%20soon-blue.svg)](#install) [![No tracking](https://img.shields.io/badge/tracking-none-success.svg)](PRIVACY.md)

![Makki Smart Bookmark Manager dashboard](docs/screenshot-dashboard.png)

**The free smart bookmark start page for freelancers, marketers and creators.**

A visual, drag-and-drop bookmark manager that replaces your Chrome new tab page.
Local-first: **no account, no tracking, no analytics, no server.** Your bookmarks never leave your device.

**Created by [MD Omar Makki](https://mdomarmakki.com)** ([MDOmarMakki.Com](https://mdomarmakki.com) · [OmarMakki.Com](https://omarmakki.com))  
**Maintained by [Tech Makki](https://techmakki.com)**

GitHub: [github.com/MDOmarMakki](https://github.com/MDOmarMakki) · Free & open source (AGPL-3.0) — stars and forks welcome ⭐

## Features

- **Design E workspace** — deep-plum Apple-clean UI: left feature menu (Home, Pages, Private Vault, Favorites, Recently Added, Most Opened, Read Later, Smart Search, Quick Save, Starter Packs, Backup Center, Import/Export, Share Board, Duplicate Cleanup, Trash, Settings), greeting with your name, stats strip, page pills, pastel boards (mint/peach/lavender/sky + more)
- **Pages → Boards → bookmarks** in two views: **list rows** with real site favicons or **visual cards** with image preview (Open Graph); drag-and-drop everywhere
- **Quick Save** — toolbar popup, right-click menu, `Alt+B` or `Ctrl+Shift+Y`; duplicate warning
- **Smart Search** with scope filters (title / URL / tag / note) + Exact Match; press `/` to search
- **Omnibox search** — type `mk` + Tab in the address bar
- **Tags with colors, notes, favorites, pin dock** (keys `1–9` open pins)
- **Side panel library** + **save open tabs as a session board**
- **Share code** — share a whole board as a code, import with one paste (no server)
- **Import** Chrome bookmarks, JSON, Netscape HTML · **Export** JSON, HTML, Markdown
- **Private Vault + PIN quick unlock** — password-protected private boards, encrypted on-device (AES-256-GCM master key wrapped by PBKDF2-HMAC-SHA256, 310,000 iterations). Optional **4–6 digit PIN** with PIN-pad lock screen, escalating lockout after wrong tries (5 → 1 min, 8 → 5 min, 11 → 15 min, 14+ → 60 min). Locked private bookmarks never appear in search, pin dock, omnibox, side panel, trash, exports or share codes. **No recovery** — forget password *and* PIN and the vault can only be reset/deleted.
- **Backup Center** — **encrypted backup file** (`.msbm-backup.json`, AES-256 + your backup password; the Private Vault stays ciphertext inside it), restore with **merge or replace**, HTML backup (Chrome-importable), JSON, Markdown, last-backup date + 7-day reminder. **Google Drive:** one-click download + open Drive for manual upload, or direct Drive sync with **your own** Google OAuth Client ID (`drive.file` scope only, optional `identity` permission requested only when you connect). The extension never sends your data anywhere by itself.
- **Pro tools (free)** — command palette (`Ctrl/⌘+K`), note & to-do cards with due date/priority, stash all tabs + restore session, duplicate finder/cleanup, Recently Added + Most Opened + Favorites + Read Later smart views, board color (pastel palette) + icon picker, bulk select (move/tag/favorite/delete), keyboard-shortcuts help (`?`), stats strip
- **Privacy blur**, trash with restore, undo delete (`Ctrl+Z`), open in Incognito, open-all, copy link
- **Themes** — Plum (Design E, default) or Light; wallpaper with dim/blur, cards-per-row
- **Starter board packs** (deletable): Freelancer, SEO Marketer, Content Creator, Shop Owner, Student
- **Creator board** — first install includes one deletable **MD Omar Makki** board with the creator's own website/social links (seeded once; delete it and it never comes back; no tracking)
- **English + বাংলা** UI, lightweight (<1 MB), Manifest V3, vanilla JS — no build step

## Private Vault — honest security note

Private bookmarks are stored only as AES-256-GCM ciphertext in local extension storage.
A random master key encrypts the data; that key is itself wrapped under your password
(PBKDF2-HMAC-SHA256, 310,000 iterations) and, if you set one, under your PIN
(PBKDF2-HMAC-SHA256, 600,000 iterations, separate salt). Keys live in memory only while
unlocked. A PIN is a **convenience, not a replacement for a strong password**: 4–6 digits
are a small space, so PIN tries are rate-limited with escalating lockout and the KDF is
deliberately expensive — but someone with your device/storage could still attack the
wrapped key offline. Changing security settings always requires the password. This
protects against casual access and direct storage inspection; it does **not** protect
against malware, a keylogger, or someone watching you type, and there is **no recovery**
if you forget both password and PIN. Only a bookmark *count* is stored in plain text.

**Backup honesty:** the encrypted backup file is only as safe as its backup password —
keep both somewhere safe. Direct Google Drive sync uses *your own* OAuth Client ID and
the `drive.file` scope (only files this app creates); the access token is kept in memory
only. Without a Client ID, nothing connects to Google — the manual button just downloads
the encrypted file and opens Drive for you to upload.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Alt+B` / `Ctrl+Shift+Y` | Quick-save current page |
| `Alt+D` | Open dashboard tab |
| `Ctrl/⌘+K` | Command palette |
| `/` | Focus search |
| `1–9` | Open pinned bookmark |
| `Ctrl+Z` | Undo delete |
| `?` | Shortcuts help |
| `mk` + Tab (address bar) | Search bookmarks from the omnibox |

## Changelog

### v2.2.0 — English default, branded icon, full popup
- Fixed Bangla text leaking into the English UI (duplicate i18n keys); English is the default everywhere, Bangla only when selected in Settings.
- Branded Makki icon — Option A final (plum rounded square, wide rose bookmark ribbon, cream M, gold star) at 16/32/48/128, used as extension icon, dashboard/popup logo and favicon fallback; favicons render bare with no white box in list, visual cards, popup and side panel.
- Popup redesigned (Design E light): current-page preview, Page/Board selectors with inline Create Page + Create Board, Favorite/Pin/Read Later/Private toggle chips, Quick Save, Stash Tabs, mini search + Recently saved, and both Open Dashboard and Open Side Panel buttons.
- Dashboard cards/rows get hover Favorite/Pin/Read Later action buttons.

### v2.1.3 — Lighter side menu + simple credit + creator board
- Left menu is now a soft light plum/lavender-cream glass panel (dark readable text, rose active item, gold detail) against the deep-plum dashboard; the side panel matches.
- Credit simplified to two lines everywhere in the UI — **Created by MD Omar Makki** / **Maintained by Tech Makki**, names hyperlinked, no separate website-name line.
- Pre-saved **MD Omar Makki** board (pastel rose, star icon) with the creator's websites/socials, seeded once on first install and once for existing users; fully deletable/editable, never re-added after deletion.

### v2.1.2 — Credit + publish preparation
Credit updated everywhere: **Created by MD Omar Makki** · **Maintained by Tech Makki** (names hyperlinked). GitHub/Chrome Web Store publish pack: screenshots, promo tile, listing copy, permission justifications, publish checklist.

### v2.1.1 — Bare favicons + equal-height boards
- Website favicons now render directly with a transparent background — no white box/frame behind the icon; the colored letter tile appears only when a site has no favicon (some sites bake white into their own icon file, which no extension can remove).
- All boards in a row are the same height; boards with fewer bookmarks keep empty pastel space inside, with Add bookmark + pager pinned to the bottom.

### v2.1.0 — Open Dashboard everywhere + board pagination
"Open Dashboard" option in the toolbar popup (prominent rose button), side panel,
right-click menu, command palette and **Alt+D** shortcut — opens the dashboard tab,
or focuses it if already open. Boards/folders now show **15 bookmarks per page**
(Settings: 10 / 15 / 25 / All) with a Prev / page numbers / Next pager and
"1–15 of 50" range label, in list and visual views, normal and Private boards,
search results and smart views — long folders no longer flood the dashboard.
Adding a bookmark from the dashboard jumps to the page containing it.

### v2.0.0 — Design E + PIN + Backup Center + Pro tools
Full rebuild in the owner-approved Design E (deep plum, rose accent, pastel boards, left
feature menu) across new tab, popup, side panel and lock screen. Private Vault gains
optional PIN quick unlock (wrapped master key, PIN pad, escalating lockout; v1 vaults
upgrade automatically). Backup Center: encrypted backup/restore (merge/replace), HTML/
JSON/Markdown, Google Drive manual + own-Client-ID direct sync, 7-day reminder. Pro:
command palette, note/to-do cards, tab stash/restore, duplicate cleanup, smart views
(Recent/Most Opened/Favorites/Read Later), board color+icon picker, bulk select,
shortcuts help, stats. v1.2 data migrates automatically. New permission: optional
`identity` (only requested if you connect Google Drive).

### v1.2.0 — Private Vault
Password-protected, encrypted private boards: set-password flow with no-recovery warning,
lock screen, auto-lock (1/5/15/30 min or never), change password, reset vault, move
bookmarks in/out, save-to-private from popup/context menu, export excludes private by
default (optional plain-JSON include while unlocked). No new permissions.

### v1.1.0 — UI redesign
Sidebar layout, SVG line icons (no emoji UI), list/visual view toggle, warm light premium
design with navy + gold accents, pastel board colors, letter favicon tiles, richer empty
states and micro-interactions. All v1.0 data and features carry over unchanged.

### v1.0.0 — first release

## Screenshots

| Dashboard (equal-height boards) | Private Vault PIN lock | Board pagination (15/page) |
|---|---|---|
| ![Dashboard](docs/screenshot-dashboard.png) | ![Private Vault](docs/screenshot-private-vault.png) | ![Pagination](docs/screenshot-pagination.png) |

_Run `preview.html` locally for a live demo with sample data (demo PIN/password are marked demo-only in that file and are not in the shipped extension)._

## Install

**Chrome Web Store:** coming soon.

**Load unpacked (developers):**
1. Clone/download this repo
2. Open `chrome://extensions`, enable **Developer mode**
3. **Load unpacked** → select this folder
4. Open a new tab

## Permissions — why each one

| Permission | Why |
|---|---|
| `storage` | Save your boards on this device |
| `bookmarks` | Only when you click "Import Chrome bookmarks" |
| `activeTab` | Read the current tab's title/URL when you quick-save it |
| `scripting` | Read the page's preview image (og:image) on quick-save only |
| `contextMenus` | "Save page/link to Makki Bookmarks" right-click items |
| `favicon` | Show site icons on cards |
| `sidePanel` | The side panel library |
| `tabs` | Save open tabs as a session board; open-all links |
| `identity` *(optional)* | Only if you connect your own Google Drive backup; requested at that moment, never at install |

No host permissions, no remote code, no data collection. See [PRIVACY.md](PRIVACY.md).

## Board templates

Shareable starter packs live in [`templates/`](templates/). Fork, edit, share your own pack via pull request.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New UI languages welcome — add a key in `lib/i18n.js`.

## License

[GNU AGPL-3.0](LICENSE) © [MD Omar Makki](https://mdomarmakki.com) — free to use, fork and build on; modified versions you distribute or run as a network service must stay open source under AGPL-3.0. Maintained by [Tech Makki](https://techmakki.com).
