/* Makki Smart Bookmark Manager — core logic (pure, testable in Node).
   Created by MD Omar Makki · Maintained by Tech Makki
   No tracking, no network calls. */
(function (global) {
  "use strict";

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }

  function normalizeUrl(url) {
    if (!url) return "";
    var u = String(url).trim();
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
    return u;
  }

  function hostOf(url) {
    try { return new URL(normalizeUrl(url)).hostname.replace(/^www\./, ""); }
    catch (e) { return String(url || ""); }
  }

  function makeBookmark(input) {
    input = input || {};
    return {
      id: input.id || uid(),
      title: (input.title || hostOf(input.url) || "Untitled").trim(),
      url: normalizeUrl(input.url || ""),
      image: input.image || "",
      tags: Array.isArray(input.tags) ? input.tags.map(function (t) { return String(t).trim().toLowerCase(); }).filter(Boolean) : [],
      note: input.note || "",
      fav: !!input.fav,
      pin: !!input.pin,
      kind: ["link","note","todo"].indexOf(input.kind) >= 0 ? input.kind : "link",
      text: input.text || "",
      items: Array.isArray(input.items) ? input.items.map(function (i) {
        return { text: String(i.text || ""), done: !!i.done };
      }).filter(function (i) { return i.text; }) : [],
      due: input.due || "",
      priority: ["low","normal","high"].indexOf(input.priority) >= 0 ? input.priority : "normal",
      readLater: !!input.readLater,
      createdAt: input.createdAt || Date.now(),
      opens: input.opens || 0,
      lastOpenedAt: input.lastOpenedAt || 0
    };
  }

  function allBookmarks(state) {
    var out = [];
    (state.pages || []).forEach(function (page) {
      (page.boards || []).forEach(function (board) {
        (board.bookmarks || []).forEach(function (bm) {
          out.push({ bm: bm, page: page, board: board });
        });
      });
    });
    return out;
  }

  function findDuplicate(state, url) {
    var target = normalizeUrl(url).replace(/\/$/, "").toLowerCase();
    var found = null;
    allBookmarks(state).forEach(function (entry) {
      if (!found && entry.bm.url.replace(/\/$/, "").toLowerCase() === target) found = entry;
    });
    return found;
  }

  /* Smart search. scope: all|title|url|tag|note. exact: whole-phrase match. */
  function searchBookmarks(state, query, scope, exact) {
    var q = String(query || "").trim().toLowerCase();
    if (!q) return allBookmarks(state);
    var terms = exact ? [q] : q.split(/\s+/).filter(Boolean);
    return allBookmarks(state).filter(function (entry) {
      var bm = entry.bm;
      var fields = {
        title: bm.title.toLowerCase(),
        url: bm.url.toLowerCase(),
        tag: (bm.tags || []).join(" ").toLowerCase(),
        note: ((bm.note || "") + " " + (bm.text || "") + " " + (bm.items || []).map(function(i){return i.text;}).join(" ")).toLowerCase()
      };
      var hay = scope && scope !== "all" ? (fields[scope] || "") :
        fields.title + " " + fields.url + " " + fields.tag + " " + fields.note + " " + entry.board.name.toLowerCase();
      return terms.every(function (term) { return hay.indexOf(term) !== -1; });
    });
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* Share code: base64url(JSON) of one board. No server involved. */
  function encodeShareCode(board) {
    var payload = {
      app: "makki-smart-bookmark", type: "board", v: 1,
      name: board.name, color: board.color || "", icon: board.icon || "",
      bookmarks: (board.bookmarks || []).map(function (bm) {
        return { title: bm.title, url: bm.url, image: bm.image || "", tags: bm.tags || [], note: bm.note || "" };
      })
    };
    var json = JSON.stringify(payload);
    var b64 = typeof Buffer !== "undefined"
      ? Buffer.from(json, "utf8").toString("base64")
      : btoa(unescape(encodeURIComponent(json)));
    return "MSBM1." + b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeShareCode(code) {
    var raw = String(code || "").trim();
    if (raw.indexOf("MSBM1.") === 0) raw = raw.slice(6);
    raw = raw.replace(/-/g, "+").replace(/_/g, "/");
    while (raw.length % 4) raw += "=";
    var json = typeof Buffer !== "undefined"
      ? Buffer.from(raw, "base64").toString("utf8")
      : decodeURIComponent(escape(atob(raw)));
    var payload = JSON.parse(json);
    if (!payload || !Array.isArray(payload.bookmarks)) throw new Error("Invalid share code");
    return {
      id: uid(), name: payload.name || "Shared board",
      color: payload.color || "", icon: payload.icon || "",
      bookmarks: payload.bookmarks.map(makeBookmark)
    };
  }

  function exportJSON(state) {
    return JSON.stringify({ app: "makki-smart-bookmark", v: 1, exportedAt: new Date().toISOString(), pages: state.pages }, null, 2);
  }

  function importJSON(text) {
    var data = JSON.parse(text);
    var pages = Array.isArray(data) ? data : data.pages;
    if (!Array.isArray(pages)) throw new Error("No pages found in file");
    return pages.map(function (page) {
      return {
        id: uid(), name: page.name || "Imported",
        boards: (page.boards || []).map(function (board) {
          return {
            id: uid(), name: board.name || "Board", color: board.color || "", icon: board.icon || "",
            bookmarks: (board.bookmarks || []).map(makeBookmark)
          };
        })
      };
    });
  }

  /* Netscape bookmark HTML (Chrome/Firefox import format). */
  function exportHTML(state) {
    var lines = ["<!DOCTYPE NETSCAPE-Bookmark-file-1>", '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      "<TITLE>Bookmarks</TITLE>", "<H1>Makki Smart Bookmark Manager</H1>", "<DL><p>"];
    (state.pages || []).forEach(function (page) {
      lines.push("  <DT><H3>" + escapeHtml(page.name) + "</H3>", "  <DL><p>");
      (page.boards || []).forEach(function (board) {
        lines.push("    <DT><H3>" + escapeHtml(board.name) + "</H3>", "    <DL><p>");
        (board.bookmarks || []).filter(function(bm){return !bm.kind || bm.kind==="link";}).forEach(function (bm) {
          lines.push('      <DT><A HREF="' + escapeHtml(bm.url) + '" ADD_DATE="' + Math.floor((bm.createdAt || Date.now()) / 1000) + '">' + escapeHtml(bm.title) + "</A>");
        });
        lines.push("    </DL><p>");
      });
      lines.push("  </DL><p>");
    });
    lines.push("</DL><p>");
    return lines.join("\n");
  }

  function importHTML(text) {
    var bookmarks = [];
    var re = /<A[^>]+HREF="([^"]+)"[^>]*>([^<]*)<\/A>/gi;
    var m;
    while ((m = re.exec(text)) !== null) {
      if (/^javascript:/i.test(m[1])) continue;
      bookmarks.push(makeBookmark({ url: m[1], title: m[2] || m[1] }));
    }
    if (!bookmarks.length) throw new Error("No bookmarks found in HTML file");
    return [{ id: uid(), name: "Imported", boards: [{ id: uid(), name: "Imported links", color: "", icon: "", bookmarks: bookmarks }] }];
  }

  function exportMarkdown(state) {
    var lines = ["# Makki Smart Bookmark Manager", ""];
    (state.pages || []).forEach(function (page) {
      lines.push("## " + page.name, "");
      (page.boards || []).forEach(function (board) {
        lines.push("### " + board.name, "");
        (board.bookmarks || []).forEach(function (bm) {
          if (bm.kind === "note" || bm.kind === "todo") {
            lines.push("- **" + bm.title + "**" + (bm.text ? " — " + bm.text : ""));
            (bm.items || []).forEach(function (i) { lines.push("  - [" + (i.done ? "x" : " ") + "] " + i.text); });
            return;
          }
          var line = "- [" + bm.title.replace(/]/g, "\\]") + "](" + bm.url + ")";
          if (bm.tags && bm.tags.length) line += " `" + bm.tags.join("` `") + "`";
          if (bm.note) line += " — " + bm.note;
          lines.push(line);
        });
        lines.push("");
      });
    });
    lines.push("---", "Created by [MD Omar Makki](https://mdomarmakki.com) · Maintained by [Tech Makki](https://techmakki.com)");
    return lines.join("\n");
  }

  var TAG_COLORS = ["#f59e0b", "#10b981", "#3b82f6", "#ec4899", "#8b5cf6", "#ef4444", "#14b8a6", "#f97316"];
  function tagColor(tag) {
    var h = 0;
    for (var i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
    return TAG_COLORS[h % TAG_COLORS.length];
  }


  /* ---- Pro helpers (v2) ---- */
  var PASTELS = ["#c9f2dd","#ffe3c2","#e4dcff","#cdeaff","#ffd9e2","#fff3b0","#d3f8e3","#e0e7ff","#fde2e4","#d8f3dc"];
  function pastelFor(index) { return PASTELS[Math.abs(index || 0) % PASTELS.length]; }
  function isPastel(color) { return PASTELS.indexOf(String(color || "").toLowerCase()) >= 0; }

  function normalizeForDup(url) {
    return normalizeUrl(url).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase();
  }
  /* Groups of bookmarks sharing the same normalized URL (links only). */
  function findDuplicates(state) {
    var groups = {};
    allBookmarks(state).forEach(function (entry) {
      if (entry.bm.kind && entry.bm.kind !== "link") return;
      var key = normalizeForDup(entry.bm.url);
      if (!key) return;
      (groups[key] = groups[key] || []).push(entry);
    });
    return Object.keys(groups).filter(function (k) { return groups[k].length > 1; })
      .map(function (k) { return { url: k, entries: groups[k] }; })
      .sort(function (a, b) { return b.entries.length - a.entries.length; });
  }
  function recentlyAdded(state, limit) {
    return allBookmarks(state).slice()
      .sort(function (a, b) { return (b.bm.createdAt || 0) - (a.bm.createdAt || 0); })
      .slice(0, limit || 30);
  }
  function mostOpened(state, limit) {
    return allBookmarks(state).filter(function (e) { return (e.bm.opens || 0) > 0; })
      .sort(function (a, b) { return (b.bm.opens || 0) - (a.bm.opens || 0) || (b.bm.lastOpenedAt || 0) - (a.bm.lastOpenedAt || 0); })
      .slice(0, limit || 30);
  }
  function favorites(state) { return allBookmarks(state).filter(function (e) { return e.bm.fav; }); }
  function readLaterList(state) { return allBookmarks(state).filter(function (e) { return e.bm.readLater; }); }
  function stats(state, privateCount) {
    var all = allBookmarks(state);
    var boards = 0;
    (state.pages || []).forEach(function (p) { boards += (p.boards || []).length; });
    return {
      bookmarks: all.filter(function (e) { return !e.bm.kind || e.bm.kind === "link"; }).length,
      notes: all.filter(function (e) { return e.bm.kind === "note" || e.bm.kind === "todo"; }).length,
      boards: boards, pages: (state.pages || []).length,
      favorites: all.filter(function (e) { return e.bm.fav; }).length,
      readLater: all.filter(function (e) { return e.bm.readLater; }).length,
      privateCount: privateCount || 0
    };
  }
  /* Board pagination (v2.1): slice one page out of a board/smart/search list.
     perPage 0 or Infinity = All. Page is 1-based and clamped, so deleting or
     moving items can never leave a board stranded on an empty page. */
  var PAGE_SIZES = [10, 15, 25, 0];
  function normalizePageSize(n) {
    n = Number(n);
    return PAGE_SIZES.indexOf(n) >= 0 ? n : 15;
  }
  function paginate(items, page, perPage) {
    items = Array.isArray(items) ? items : [];
    var size = normalizePageSize(perPage === undefined ? 15 : perPage);
    var total = items.length;
    if (size === 0) {
      return { items: items.slice(), page: 1, pages: 1, perPage: 0, total: total,
               start: total ? 1 : 0, end: total };
    }
    var pages = Math.max(1, Math.ceil(total / size));
    var current = Math.min(Math.max(1, Math.floor(Number(page) || 1)), pages);
    var from = (current - 1) * size;
    var slice = items.slice(from, from + size);
    return { items: slice, page: current, pages: pages, perPage: size, total: total,
             start: total ? from + 1 : 0, end: from + slice.length };
  }


  /* Pre-saved creator board (v2.1.3): owner's own websites/socials, seeded
     once on first install (or once for existing users via migration).
     Fully deletable/editable like any board; deleting it never re-adds it
     because state.creatorBoardSeeded stays true. No tracking involved. */
  var CREATOR_LINKS = [
    { title: "MD Omar Makki", url: "https://mdomarmakki.com", tags: ["creator"] },
    { title: "Omar Makki", url: "https://omarmakki.com", tags: ["creator"] },
    { title: "Tech Makki", url: "https://techmakki.com", tags: ["agency"] },
    { title: "Fitnesthetic", url: "https://fitnesthetic.com", tags: ["fitness"] },
    { title: "Rounduply", url: "https://rounduply.com", tags: ["project"] },
    { title: "MD Omar Makki on YouTube", url: "https://www.youtube.com/@Omar_Makki", tags: ["youtube"] },
    { title: "MD Omar Makki on GitHub", url: "https://github.com/MDOmarMakki", tags: ["github"] },
    { title: "MD Omar Makki on Facebook", url: "https://www.facebook.com/MDOmarMakkiOfficial", tags: ["facebook"] },
    { title: "MD Omar Makki on Instagram", url: "https://www.instagram.com/MDOmarMakki", tags: ["instagram"] },
    { title: "MD Omar Makki on TikTok", url: "https://www.tiktok.com/@MDOmarMakki", tags: ["tiktok"] }
  ];
  function makeCreatorBoard() {
    return {
      id: uid(), name: "MD Omar Makki", icon: "star", color: "#ffd9e2",
      bookmarks: CREATOR_LINKS.map(function (item) { return makeBookmark(item); })
    };
  }
  /* One-time: adds the creator board to the first page unless the flag is
     already set or a board with that name already exists (no duplicates).
     Sets the flag either way, so a deleted board is never re-added. */
  function ensureCreatorBoard(state) {
    if (!state || typeof state !== "object" || state.creatorBoardSeeded) return false;
    state.creatorBoardSeeded = true;
    var pages = Array.isArray(state.pages) ? state.pages : [];
    var exists = pages.some(function (page) {
      return (page.boards || []).some(function (board) {
        return String(board.name || "").trim().toLowerCase() === "md omar makki";
      });
    });
    if (exists || !pages.length) return false;
    if (!Array.isArray(pages[0].boards)) pages[0].boards = [];
    pages[0].boards.unshift(makeCreatorBoard());
    return true;
  }


  /* Popup/dashboard creation helpers (v2.2): pure state functions. */
  function createPage(state, name) {
    name = String(name || "").trim();
    if (!state || !name) return null;
    if (!Array.isArray(state.pages)) state.pages = [];
    var page = { id: uid(), name: name, color: ["#ffe08a","#e77a95","#7dd3c8","#a5b4fc"][state.pages.length % 4], boards: [] };
    state.pages.push(page);
    return page;
  }
  function createBoard(state, pageId, name) {
    name = String(name || "").trim();
    if (!state || !name) return null;
    var page = (state.pages || []).find(function (p) { return p.id === pageId; }) || (state.pages || [])[0];
    if (!page) return null;
    if (!Array.isArray(page.boards)) page.boards = [];
    var board = { id: uid(), name: name, icon: "bookmark", color: pastelFor(page.boards.length), bookmarks: [] };
    page.boards.push(board);
    return board;
  }

  /* Fill v2 defaults into a v1.2 state without losing anything. */
  function migrateState(state) {
    if (!state || typeof state !== "object") return state;
    state.version = 2;
    state.pages = Array.isArray(state.pages) ? state.pages : [];
    state.trash = Array.isArray(state.trash) ? state.trash : [];
    state.settings = state.settings || {};
    var s = state.settings;
    if (!s.theme || s.theme === "light" || s.theme === "navy") s.theme = "plum";
    if (s.accent === undefined || s.accent === "#2563eb") s.accent = "#d94f70";
    if (s.autoLockMin === undefined) s.autoLockMin = 5;
    if (s.view === undefined) s.view = "list";
    if (s.lang !== "bn") s.lang = "en"; /* English default; Bangla only when user picks it */
    if (s.density === undefined || s.density > 3) s.density = 3;
    if (s.name === undefined) s.name = "";
    if (s.lastBackupAt === undefined) s.lastBackupAt = 0;
    if (!Array.isArray(s.backupHistory)) s.backupHistory = [];
    if (s.driveClientId === undefined) s.driveClientId = "";
    s.boardPageSize = normalizePageSize(s.boardPageSize);
    ensureCreatorBoard(state);
    state.pages.forEach(function (page, pi) {
      if (!page.color) page.color = ["#ffe08a", "#e77a95", "#7dd3c8", "#a5b4fc"][pi % 4];
      (page.boards || []).forEach(function (board, bi) {
        if (!isPastel(board.color)) board.color = pastelFor(bi);
        (board.bookmarks || []).forEach(function (bm) {
          if (!bm.kind) bm.kind = "link";
          if (bm.opens === undefined) bm.opens = 0;
          if (bm.lastOpenedAt === undefined) bm.lastOpenedAt = 0;
          if (!bm.createdAt) bm.createdAt = Date.now();
        });
      });
    });
    return state;
  }

  var api = {
    uid: uid, normalizeUrl: normalizeUrl, hostOf: hostOf, makeBookmark: makeBookmark,
    allBookmarks: allBookmarks, findDuplicate: findDuplicate, searchBookmarks: searchBookmarks,
    escapeHtml: escapeHtml, encodeShareCode: encodeShareCode, decodeShareCode: decodeShareCode,
    exportJSON: exportJSON, importJSON: importJSON, exportHTML: exportHTML, importHTML: importHTML,
    exportMarkdown: exportMarkdown, tagColor: tagColor, PASTELS: PASTELS, pastelFor: pastelFor,
    findDuplicates: findDuplicates, recentlyAdded: recentlyAdded, mostOpened: mostOpened,
    favorites: favorites, readLaterList: readLaterList, stats: stats, migrateState: migrateState,
    PAGE_SIZES: PAGE_SIZES, normalizePageSize: normalizePageSize, paginate: paginate,
    CREATOR_LINKS: CREATOR_LINKS, makeCreatorBoard: makeCreatorBoard,
    ensureCreatorBoard: ensureCreatorBoard,
    createPage: createPage, createBoard: createBoard
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.MSBM = api;
})(typeof window !== "undefined" ? window : globalThis);
