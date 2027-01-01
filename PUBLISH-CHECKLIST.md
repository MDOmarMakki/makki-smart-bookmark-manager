# Publish Checklist — Makki Smart Bookmark Manager v2.2.1

**Created by [MD Omar Makki](https://mdomarmakki.com)**
**Maintained by [Tech Makki](https://techmakki.com)**

Everything below is prepared locally. Nothing is pushed or uploaded until the owner
connects the accounts and approves.

---

## 1. GitHub — https://github.com/MDOmarMakki

- [ ] Connect GitHub account (connector/OAuth) — **not connected yet, nothing pushed**
- [ ] Create public repo: **`makki-smart-bookmark-manager`**
  - Description: `Free visual bookmark manager for Chrome — pastel boards, smart search, PIN-locked encrypted Private Vault, encrypted backup. No account, no tracking. Created by MD Omar Makki, maintained by Tech Makki.`
  - Topics: `chrome-extension`, `bookmarks`, `bookmark-manager`, `new-tab`,
    `productivity`, `privacy`, `local-first`, `manifest-v3`, `open-source`, `bangla`
  - Website field: `https://mdomarmakki.com`
  - License: AGPL-3.0 (already in repo as `LICENSE`, © MD Omar Makki)
- [ ] Push local repo (already git-initialised + committed locally):
  ```bash
  git remote add origin https://github.com/MDOmarMakki/makki-smart-bookmark-manager.git
  git branch -M main
  git push -u origin main
  ```
- [ ] Pin the repo on the GitHub profile; add README screenshot check after push
- [ ] Optional: GitHub Release `v2.2.1` with the extension zip attached

Repo contents decision: `preview.html` (live demo, demo PIN/password clearly marked
demo-only), `tests/`, `docs/` screenshots and `templates/` are kept in git;
`design-mocks/` and zips are gitignored. No secrets in the repo — the only
PIN/password strings are the marked demo ones in `preview.html`, which is **not**
included in the shipped extension zip.

## 2. Chrome Web Store

- [ ] Developer account: one-time **$5** registration fee, 2-step verification on
- [ ] Publisher name: **MD Omar Makki**
- [ ] Host privacy policy at **https://techmakki.com/makki-smart-bookmark/privacy**
      (ready-to-publish content: [`PRIVACY.md`](PRIVACY.md)) — required before submission
- [ ] Upload `makki-smart-bookmark-manager-v2.2.1.zip` (manifest at zip root)
- [ ] Listing copy: [`STORE-LISTING.md`](STORE-LISTING.md) — title, 113-char summary,
      full description with credit line, category Productivity / Workflow & Planning
- [ ] Privacy tab: single-purpose statement, per-permission justifications and
      data-use declarations — all drafted in `STORE-LISTING.md`
      (no data collected; `identity` is optional, only for user's own Drive backup)
- [ ] Assets (in `docs/`):
  - [x] Icon 128×128 — `icons/icon128.png`
  - [x] Screenshot 1280×800 dashboard — `docs/screenshot-dashboard.png`
  - [x] Screenshot 1280×800 Private Vault PIN lock — `docs/screenshot-private-vault.png`
  - [x] Screenshot 1280×800 board pagination — `docs/screenshot-pagination.png`
  - [x] Small promo tile 440×280 — `docs/promo-tile-440x280.png`
- [ ] Manifest verified: name set, description 113/132 chars, icons 16/32/48/128,
      version 2.2.1, homepage `https://mdomarmakki.com`, no host permissions,
      no remote code
- [ ] Submit for review; after approval, update README badge + "Chrome Web Store:
      coming soon" with the live store link

## 3. Owner-only steps (cannot be done for you)

1. Connect GitHub so the repo can be pushed to https://github.com/MDOmarMakki
2. Pay the one-time $5 Chrome Web Store developer registration + enable 2-step verification
3. Publish the privacy page at https://techmakki.com/makki-smart-bookmark/privacy
4. Final real-Chrome test of the v2.2.1 zip (load unpacked) before store submission
