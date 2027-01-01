# Chrome Web Store listing draft — Makki Smart Bookmark Manager

## Title
Makki Smart Bookmark Manager

## Summary (max 132 chars)
Free visual bookmark manager: pastel boards, PIN-locked Private Vault, encrypted backup. No account, no tracking.

## Description
Turn your new tab into a beautiful visual workspace for your bookmarks.

Makki Smart Bookmark Manager organizes links into Pages and Boards with drag-and-drop, image-preview cards, tags, notes and favorites — built for freelancers, marketers, creators, shop owners and students.

KEY FEATURES
• Beautiful deep-plum workspace with pastel boards, real favicons, image cards and drag-and-drop
• Command palette (Ctrl+K), note & to-do cards, duplicate cleanup, bulk select
• Favorites, Recently Added, Most Opened and Read Later smart views
• Quick Save from the toolbar, right-click menu, Alt+B or Ctrl+Shift+Y
• Open Dashboard from popup, side panel, right-click menu or Alt+D
• Board pagination: 15 bookmarks per page (10/15/25/All) with Next/Prev pager — 50-link folders stay tidy
• Smart Search with scope filters and Exact Match — press / to search
• Address-bar search: type "mk" + Tab
• Tags with colors, notes, favorites and a pin dock (keys 1–9)
• Side panel library and save-open-tabs session boards
• Share a whole board as a code — import with one paste, no account needed
• Backup Center: encrypted backup file (AES-256), restore merge/replace, HTML/JSON/Markdown export, Google Drive backup (manual or your own OAuth Client ID)
• Import Chrome bookmarks / JSON / HTML
• Private Vault: password + optional PIN quick unlock, boards encrypted on-device (AES-256) with auto-lock and PIN lockout — locked items never appear in search or exports
• Privacy blur, trash with restore, undo delete, open in Incognito
• Plum (default) and Light themes; wallpaper and density control
• Starter board packs: Freelancer, SEO Marketer, Content Creator, Shop Owner, Student
• Includes one deletable starter board with the creator's links (added once; delete it and it never returns)
• English and Bangla interface

PRIVATE BY DESIGN
100% free. No account. No tracking. No analytics. Your bookmarks are stored only on your device and never leave it. Open source (AGPL-3.0) — inspect every line.

Created by MD Omar Makki
Maintained by Tech Makki

## Category
Productivity / Workflow & Planning

## Single-purpose statement (Privacy tab)
This extension has one purpose: organizing the user's bookmarks into visual boards on the new tab page, with quick-save, search and import/export of those bookmarks.

## Permission justifications (Privacy tab)
(v2.0.0 adds one OPTIONAL permission, identity, requested only if the user connects Google Drive backup. Encryption uses built-in WebCrypto.)
- storage: Stores the user's bookmark boards and settings locally on the device, including the encrypted Private Vault ciphertext.
- bookmarks: Reads the user's Chrome bookmarks only when they click "Import Chrome bookmarks".
- activeTab: Reads the current tab's title and URL when the user quick-saves that page.
- scripting: Reads the saved page's preview image (og:image meta tag) during quick-save only.
- contextMenus: Adds "Save page/link to Makki Bookmarks" and "Open Dashboard" right-click menu items.
- favicon: Displays website icons on bookmark cards.
- sidePanel: Shows the bookmark library in Chrome's side panel.
- tabs: Lists open tabs when the user saves them as a session board, and opens board links.
- identity (optional): Only requested when the user chooses to connect Google Drive backup with their own OAuth Client ID; used to obtain a Google access token (drive.file scope) to upload/download their encrypted backup file. Not requested at install.

## Data-use declarations
- Personally identifiable information: NOT collected
- Health / financial / authentication information: NOT collected
- Personal communications: NOT collected
- Location: NOT collected
- Web history: NOT collected (bookmarks the user saves are stored locally only)
- User activity: NOT collected
- Website content: NOT collected (page title/URL/preview image are stored locally only when the user saves a page)
- Certifications: data is not sold, not used for unrelated purposes, not used for creditworthiness.

## Privacy policy URL (owner must host before submission)
https://techmakki.com/makki-smart-bookmark/privacy  (content: PRIVACY.md in repo)

## Assets checklist (owner)
- [x] Icon 128×128 (in repo: icons/icon128.png)
- [x] Screenshot 1280×800 dashboard, equal-height boards (docs/screenshot-dashboard.png)
- [x] Screenshot 1280×800 Private Vault PIN lock screen (docs/screenshot-private-vault.png)
- [x] Screenshot 1280×800 board pagination, 15 per page (docs/screenshot-pagination.png)
- [x] Small promo tile 440×280 (docs/promo-tile-440x280.png)
- [ ] Optional extra screenshots: command palette, backup center, popup, side panel
- [ ] Developer account: one-time $5, 2-step verification on, publisher name "MD Omar Makki"
