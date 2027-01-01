/* Popup logic + language default tests — run: node tests/popup.test.js */
"use strict";
const assert = require("assert");
const MSBM = require("../lib/core.js");
global.window = global;
require("../lib/i18n.js");

// English default: en strings contain no Bangla, dashboard label English
const bn = /[\u0980-\u09FF]/;
Object.entries(MSBM_I18N.en).forEach(([k, v]) => {
  assert.ok(!bn.test(v), "en." + k + " must be English, got: " + v);
});
assert.strictEqual(MSBM_I18N.en.openDashboard, "Open Dashboard");
assert.strictEqual(MSBM_I18N.en.openSidePanel, "Open Side Panel");
assert.strictEqual(MSBM_I18N.bn.openDashboard, "ড্যাশবোর্ড খুলুন");

// migrate: lang defaults/sanitizes to en, bn only when explicitly chosen
let s1 = MSBM.migrateState({ pages: [], settings: {} });
assert.strictEqual(s1.settings.lang, "en");
let s2 = MSBM.migrateState({ pages: [], settings: { lang: "bn" } });
assert.strictEqual(s2.settings.lang, "bn");
let s3 = MSBM.migrateState({ pages: [], settings: { lang: "xx" } });
assert.strictEqual(s3.settings.lang, "en");

// create page/board from popup state functions
const state = { pages: [{ id: "p1", name: "Work", boards: [{ id: "b1", name: "SEO", bookmarks: [] }] }], settings: {} };
const page = MSBM.createPage(state, "  Personal ");
assert.ok(page && page.name === "Personal" && state.pages.length === 2);
assert.strictEqual(MSBM.createPage(state, "   "), null);
const board = MSBM.createBoard(state, page.id, "Travel");
assert.ok(board && board.name === "Travel" && page.boards[0] === board);
assert.strictEqual(MSBM.createBoard(state, page.id, ""), null);
const fallback = MSBM.createBoard(state, "missing-page", "Inbox");
assert.ok(fallback && state.pages[0].boards.includes(fallback));

// recently added for popup list
state.pages[0].boards[0].bookmarks.push(
  MSBM.makeBookmark({ title: "Old", url: "https://old.example.com", createdAt: 1000 }),
  MSBM.makeBookmark({ title: "New", url: "https://new.example.com", createdAt: 2000 })
);
const recent = MSBM.recentlyAdded(state, 5);
assert.strictEqual(recent[0].bm.title, "New");

console.log("popup.test.js OK");
