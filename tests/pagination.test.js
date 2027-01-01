/* v2.1 pagination logic tests. Run: node tests/pagination.test.js */
"use strict";
const assert = require("assert");
const MSBM = require("../lib/core.js");

const fifty = Array.from({ length: 50 }, (_, i) => i + 1);

// default 15/page: 50 -> 4 pages, last page 5
let pg = MSBM.paginate(fifty, 1);
assert.strictEqual(pg.perPage, 15);
assert.strictEqual(pg.pages, 4);
assert.strictEqual(pg.items.length, 15);
assert.deepStrictEqual([pg.start, pg.end, pg.total], [1, 15, 50]);
pg = MSBM.paginate(fifty, 4, 15);
assert.strictEqual(pg.items.length, 5);
assert.deepStrictEqual(pg.items, [46, 47, 48, 49, 50]);
assert.deepStrictEqual([pg.start, pg.end], [46, 50]);

// clamp: page beyond end (after delete/move) and below 1
assert.strictEqual(MSBM.paginate(fifty, 99, 15).page, 4);
assert.strictEqual(MSBM.paginate(fifty, 0, 15).page, 1);
assert.strictEqual(MSBM.paginate(fifty.slice(0, 10), 4, 15).page, 1);
assert.strictEqual(MSBM.paginate([], 3, 15).pages, 1);
assert.deepStrictEqual(
  (() => { const e = MSBM.paginate([], 1, 15); return [e.start, e.end, e.items.length]; })(),
  [0, 0, 0]);

// settings sizes 10 / 25 / All(0), invalid falls back to 15
assert.strictEqual(MSBM.paginate(fifty, 5, 10).items.length, 10);
assert.strictEqual(MSBM.paginate(fifty, 2, 25).pages, 2);
const all = MSBM.paginate(fifty, 3, 0);
assert.deepStrictEqual([all.page, all.pages, all.items.length, all.start, all.end], [1, 1, 50, 1, 50]);
assert.strictEqual(MSBM.normalizePageSize(15), 15);
assert.strictEqual(MSBM.normalizePageSize("25"), 25);
assert.strictEqual(MSBM.normalizePageSize(7), 15);
assert.strictEqual(MSBM.normalizePageSize(undefined), 15);
assert.strictEqual(MSBM.paginate(fifty, 1, 7).perPage, 15);

// small board (4) = single page, no pager needed
assert.strictEqual(MSBM.paginate([1, 2, 3, 4], 1, 15).pages, 1);

// search results paginate the same way
const state = { pages: [{ id: "p1", name: "Work", boards: [
  { id: "b1", name: "Tools", bookmarks: fifty.map((n) =>
    MSBM.makeBookmark({ title: "Tool " + n, url: "https://example.com/" + n, tags: ["tool"] })) },
  { id: "b2", name: "Small", bookmarks: [1, 2, 3, 4].map((n) =>
    MSBM.makeBookmark({ title: "Other " + n, url: "https://other.example/" + n })) }
]}]};
const matches = MSBM.searchBookmarks(state, "tool", "all", false);
assert.strictEqual(matches.length, 50);
const searchPage2 = MSBM.paginate(matches, 2, 15);
assert.strictEqual(searchPage2.items.length, 15);
assert.strictEqual(searchPage2.items[0].bm.title, "Tool 16");

// migration fills default + repairs invalid size, keeps valid choice
const migrated = MSBM.migrateState({ pages: [], settings: {} });
assert.strictEqual(migrated.settings.boardPageSize, 15);
assert.strictEqual(MSBM.migrateState({ pages: [], settings: { boardPageSize: 25 } })
  .settings.boardPageSize, 25);
assert.strictEqual(MSBM.migrateState({ pages: [], settings: { boardPageSize: 99 } })
  .settings.boardPageSize, 15);

console.log("pagination tests passed");
