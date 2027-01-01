# Privacy Policy — Makki Smart Bookmark Manager

_Last updated: 2026-12-28_

**Created by [MD Omar Makki](https://mdomarmakki.com)** ([MDOmarMakki.Com](https://mdomarmakki.com) · [OmarMakki.Com](https://omarmakki.com))  
**Maintained by [Tech Makki](https://techmakki.com)**

## Short version
This extension collects **no data**. There is no account, no analytics, no tracking, and no server.

## What is stored, and where
Your bookmarks, boards, tags, notes and settings are stored only in your browser's local extension storage (`chrome.storage.local`) on your own device. They are never transmitted to us or to any third party.

## Permissions
- `storage` — save your boards locally.
- `bookmarks` — read your Chrome bookmarks only when you explicitly click "Import Chrome bookmarks".
- `activeTab` + `scripting` — when you quick-save a page, read that tab's title, URL and preview image (og:image). Nothing is read in the background.
- `contextMenus` — right-click save items.
- `favicon` — display site icons.
- `sidePanel` — side panel library.
- `tabs` — list open tabs when you save a session board; open links you choose.
- `identity` *(optional, requested only if you connect Google Drive backup)* — sign in to Google with your own OAuth Client ID to upload/download your encrypted backup file (`drive.file` scope: only files this extension creates). Never requested at install.

## Private Vault
If you set up the Private Vault, those bookmarks are encrypted on your device
(AES-256-GCM; master key wrapped under your password via PBKDF2-HMAC-SHA256, and
optionally under a 4–6 digit PIN with a higher iteration count and attempt lockout)
and stored only as ciphertext in local extension storage. Your password and PIN are
never stored or transmitted, and we cannot recover them or your private bookmarks.
Only the number of private bookmarks (and the PIN failure counter) is stored in plain
text. Locked private bookmarks are excluded from search, exports and share codes unless
you explicitly include them in a JSON export while unlocked.

## Backups
Encrypted backup files are created locally with a backup password you choose; the
Private Vault remains ciphertext inside them. You decide where the file goes (your disk,
Google Drive, email). Direct Google Drive sync happens only if you enter your own
Google OAuth Client ID and approve the optional `identity` permission; the access token
is kept in memory only and requests go directly from your browser to Google.

## Network requests
By default the extension makes no network requests. Bookmark preview images and favicons
are loaded by your browser directly from the sites you saved, the same as visiting those
sites. If you set a custom wallpaper URL, your browser loads that image. The only other
network activity is Google Drive backup, only after you connect your own Google account
as described above; requests go directly to Google, never to us.

## Data sharing / sale
None. There is no data to share or sell.

## Deleting your data
Remove the extension, or clear its storage in `chrome://extensions`. Export your bookmarks first from Settings if you want a backup.

## Contact
Via [MDOmarMakki.Com](https://mdomarmakki.com) or [techmakki.com](https://techmakki.com)
