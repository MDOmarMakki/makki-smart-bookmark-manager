/* Core logic tests — run: node tests/core.test.js */
"use strict";
const assert = require("assert");
const MSBM = require("../lib/core.js");
const packs = require("../lib/packs.js");

const state = {
  pages: [{
    id: "p1", name: "Home",
    boards: [{
      id: "b1", name: "SEO", icon: "📈", color: "#10b981",
      bookmarks: [
        MSBM.makeBookmark({ title: "Google Search Console", url: "search.google.com", tags: ["seo"], note: "client reports" }),
        MSBM.makeBookmark({ title: "MD Omar Makki", url: "https://mdomarmakki.com", tags: ["learn"] })
      ]
    }]
  }],
  trash: [], settings: {}
};

// normalize + host
assert.strictEqual(MSBM.normalizeUrl("example.com"), "https://example.com");
assert.strictEqual(MSBM.hostOf("https://www.example.com/x"), "example.com");

// search scopes + exact
assert.strictEqual(MSBM.searchBookmarks(state, "search console", "title", false).length, 1);
assert.strictEqual(MSBM.searchBookmarks(state, "seo", "tag", false).length, 1);
assert.strictEqual(MSBM.searchBookmarks(state, "client", "note", false).length, 1);
assert.strictEqual(MSBM.searchBookmarks(state, "google console", "title", true).length, 0);
assert.strictEqual(MSBM.searchBookmarks(state, "google search console", "title", true).length, 1);
assert.strictEqual(MSBM.searchBookmarks(state, "zzz", "all", false).length, 0);

// duplicate
assert.ok(MSBM.findDuplicate(state, "https://mdomarmakki.com/"));
assert.strictEqual(MSBM.findDuplicate(state, "https://techmakki.com"), null);

// share code roundtrip (incl. Bangla + emoji)
const board = { name: "আমার বোর্ড 🎬", color: "#ec4899", icon: "🎬", bookmarks: state.pages[0].boards[0].bookmarks };
const decoded = MSBM.decodeShareCode(MSBM.encodeShareCode(board));
assert.strictEqual(decoded.name, board.name);
assert.strictEqual(decoded.bookmarks.length, 2);
assert.strictEqual(decoded.bookmarks[0].title, "Google Search Console");

// JSON export/import roundtrip
const pages = MSBM.importJSON(MSBM.exportJSON(state));
assert.strictEqual(pages[0].boards[0].bookmarks.length, 2);

// HTML export/import roundtrip
const html = MSBM.exportHTML(state);
assert.ok(html.includes("NETSCAPE-Bookmark-file-1"));
assert.strictEqual(MSBM.importHTML(html)[0].boards[0].bookmarks.length, 2);

// Markdown export
const md = MSBM.exportMarkdown(state);
assert.ok(md.includes("[MD Omar Makki](https://mdomarmakki.com)"));
assert.ok(md.includes("Created by [MD Omar Makki](https://mdomarmakki.com)"));

// starter packs sane
assert.strictEqual(packs.length, 5);
packs.forEach(p => assert.ok(p.bookmarks.length >= 5, p.id));

// creator board seed + one-time migration (v2.1.3)
const creator = MSBM.makeCreatorBoard();
assert.strictEqual(creator.name, "MD Omar Makki");
assert.strictEqual(creator.icon, "star");
assert.strictEqual(creator.color, "#ffd9e2");
assert.deepStrictEqual(creator.bookmarks.map(b => b.url), ["https://mdomarmakki.com", "https://omarmakki.com", "https://techmakki.com", "https://fitnesthetic.com", "https://rounduply.com", "https://www.youtube.com/@Omar_Makki", "https://github.com/MDOmarMakki", "https://www.facebook.com/MDOmarMakkiOfficial", "https://www.instagram.com/MDOmarMakki", "https://www.tiktok.com/@MDOmarMakki"]);
// existing user: migration adds it once, first board on first page
const existing = { pages: [{ id: "p1", name: "Work", boards: [
  { id: "b1", name: "Freelancer", color: "#cdeaff", bookmarks: [
    MSBM.makeBookmark({ title: "MD Omar Makki", url: "https://mdomarmakki.com" }) ] }
]}], trash: [], settings: {} };
MSBM.migrateState(existing);
assert.strictEqual(existing.creatorBoardSeeded, true);
assert.strictEqual(existing.pages[0].boards[0].name, "MD Omar Makki");
assert.strictEqual(existing.pages[0].boards[0].bookmarks.length, 10);
assert.strictEqual(existing.pages[0].boards.length, 2);
// re-migration: no duplicate
MSBM.migrateState(existing);
assert.strictEqual(existing.pages[0].boards.filter(b => b.name === "MD Omar Makki").length, 1);
// user deletes it: never re-added
existing.pages[0].boards = existing.pages[0].boards.filter(b => b.name !== "MD Omar Makki");
MSBM.migrateState(existing);
assert.strictEqual(existing.pages[0].boards.some(b => b.name === "MD Omar Makki"), false);
// board already present (flag unset): no duplicate, flag set
const already = { pages: [{ id: "p1", name: "Work", boards: [MSBM.makeCreatorBoard()] }], trash: [], settings: {} };
assert.strictEqual(MSBM.ensureCreatorBoard(already), false);
assert.strictEqual(already.pages[0].boards.length, 1);
assert.strictEqual(already.creatorBoardSeeded, true);

// density: 3 boards per row default (v2.1.4); stored >3 migrates to 3, 2 kept
const dflt = { pages: [], trash: [], settings: {} };
MSBM.migrateState(dflt);
assert.strictEqual(dflt.settings.density, 3);
[4, 5, 6].forEach(n => {
  const st = { pages: [], trash: [], settings: { density: n } };
  MSBM.migrateState(st);
  assert.strictEqual(st.settings.density, 3, "density " + n + " -> 3");
});
const two = { pages: [], trash: [], settings: { density: 2 } };
MSBM.migrateState(two);
assert.strictEqual(two.settings.density, 2);

console.log("All core tests passed ✓");
