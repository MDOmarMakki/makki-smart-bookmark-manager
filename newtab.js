/* Makki Smart Bookmark Manager v2 — Design E new tab app.
   Created by MD Omar Makki · Maintained by Tech Makki
   Local-first: no account, no tracking. Private Vault key + decrypted
   data live in memory ONLY while unlocked. */
(function () {
  "use strict";
  var state = null;
  var view = "home"; /* home|private|favorites|recent|most|readlater */
  var searchQuery = "", searchScope = "all", searchExact = false;
  var lastDeleted = null;
  var selectMode = false, selected = {};
  var boardPages = {}; /* v2.1 per-board pager state, in-memory only */
  var vaultRecord = null, vaultKey = null, vaultMeta = null, vaultData = null, vaultLastIv = null;
  var autoLockTimer = null, lastActivityArm = 0;
  var driveToken = null;

  var $ = function (id) { return document.getElementById(id); };
  var esc = MSBM.escapeHtml;
  function icon(name) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }
  var BOARD_ICONS = ["bookmark","briefcase","chart","play","bag","book","star","bolt","note","checklist","layers","shield","home","flag"];
  function boardIconHtml(board) {
    if (board.icon && BOARD_ICONS.indexOf(board.icon) >= 0) return icon(board.icon);
    if (board.icon && board.icon.length <= 4 && !/^[a-z-]+$/.test(board.icon)) return esc(board.icon);
    return icon("bookmark");
  }
  var TILE_COLORS = ["#e8b13c","#7c6bd9","#2f9e8f","#e0709a","#4a7dd4","#e08a3c","#5aa469","#c2557a","#3aa6b9","#8a6d4b"];
  function hashOf(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h; }
  function tileColor(url) { return TILE_COLORS[hashOf(MSBM.hostOf(url)) % TILE_COLORS.length]; }
  function letterOf(bm) { return esc((bm.title || MSBM.hostOf(bm.url) || "?").trim().charAt(0).toUpperCase()); }
  function faviconUrl(url, bm) {
    if (bm && bm.favicon) return bm.favicon;
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL && /^https?:/.test(url || "")) {
      return chrome.runtime.getURL("/_favicon/?pageUrl=" + encodeURIComponent(url) + "&size=64");
    }
    return "";
  }
  function favTile(bm) {
    var fav = faviconUrl(bm.url, bm);
    /* v2.1.1: real favicon renders bare (transparent, no white/colored box);
       the colored letter tile is only a fallback until/if the icon loads. */
    return '<span class="fav-tile">' +
      '<img class="fav-mark" alt="" src="icons/icon48.png">' +
      (fav ? '<img class="fav-img" alt="" src="' + esc(fav) + '">' : "") + "</span>";
  }
  /* Inline onload/onerror are blocked by MV3 CSP, so delegate in capture phase. */
  document.addEventListener("load", function (e) {
    var img = e.target;
    if (img && img.classList && img.classList.contains("fav-img") && img.parentElement) {
      img.parentElement.classList.add("has-fav");
    }
  }, true);
  document.addEventListener("error", function (e) {
    var img = e.target;
    if (img && img.classList && img.classList.contains("fav-img")) img.remove();
  }, true);
  function t(key) {
    var lang = (state && state.settings.lang) || "en";
    return (MSBM_I18N[lang] && MSBM_I18N[lang][key]) || MSBM_I18N.en[key] || key;
  }
  function save() { return MSBM_STORE.save(state); }
  function activePage() { return state.pages.find(function (p) { return p.id === state.activePageId; }) || state.pages[0]; }
  function toast(message, actionLabel, actionFn) {
    var el = $("toast");
    el.innerHTML = "<span>" + esc(message) + "</span>" +
      (actionLabel ? '<button id="toast-action">' + esc(actionLabel) + "</button>" : "");
    el.hidden = false;
    if (actionLabel) $("toast-action").onclick = function () { el.hidden = true; actionFn && actionFn(); };
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { el.hidden = true; }, 5200);
  }
  function download(filename, text, type) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/plain" }));
    a.download = filename; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function stamp() { return new Date().toISOString().slice(0, 10); }

  /* ---------- Private Vault ---------- */
  function vaultExists() { return typeof MSBM_VAULT !== "undefined" && MSBM_VAULT.isRecord(vaultRecord); }
  function vaultUnlocked() { return !!(vaultKey && vaultData); }
  function privatePage() { return { id: "__private", name: t("privateTitle"), boards: vaultData ? vaultData.boards : [] }; }
  function isPrivatePage(page) { return !!page && page.id === "__private"; }
  function persist(page) { return isPrivatePage(page) ? saveVault() : save(); }
  function saveVault() {
    if (!vaultUnlocked()) return Promise.resolve();
    return MSBM_VAULT.encryptWithKey(vaultKey, vaultData, vaultMeta).then(function (record) {
      vaultRecord = record; vaultLastIv = record.iv;
      return MSBM_STORE.saveVault(record);
    }).then(function () { renderChrome(); });
  }
  function lockVault(silent) {
    vaultKey = null; vaultData = null; vaultMeta = null;
    clearTimeout(autoLockTimer);
    if (view === "private") render(); else renderChrome();
    if (!silent) toast(t("vaultLocked"));
  }
  function armAutoLock() {
    clearTimeout(autoLockTimer);
    if (!vaultUnlocked()) return;
    var mins = state && state.settings ? Number(state.settings.autoLockMin) : 5;
    if (!mins || mins <= 0) return;
    autoLockTimer = setTimeout(function () { lockVault(false); }, mins * 60 * 1000);
  }
  function noteActivity() {
    if (!vaultUnlocked()) return;
    var now = Date.now();
    if (now - lastActivityArm < 5000) return;
    lastActivityArm = now; armAutoLock();
  }
  function afterUnlock(unlocked, recordToSave) {
    vaultKey = unlocked.key; vaultData = unlocked.data; vaultMeta = unlocked.meta;
    if (recordToSave) {
      vaultRecord = recordToSave; vaultLastIv = recordToSave.iv;
      MSBM_STORE.saveVault(recordToSave);
    } else if (vaultRecord) vaultLastIv = vaultRecord.iv;
    armAutoLock(); render();
  }

  /* ---------- chrome (sidebar/header) ---------- */
  function privateCount() {
    return vaultUnlocked() ? MSBM_VAULT.countOf(vaultData) : (vaultRecord ? vaultRecord.count || 0 : 0);
  }
  function renderChrome() {
    var s = state.settings;
    document.body.dataset.theme = s.theme || "plum";
    document.body.dataset.density = String(s.density || 3);
    document.body.dataset.view = s.view === "visual" ? "visual" : "list";
    document.body.classList.toggle("privacy", !!s.privacy);
    document.documentElement.style.setProperty("--accent", s.accent || "#d94f70");
    var wall = $("wallpaper");
    if (s.wallpaper) {
      wall.style.backgroundImage = "url(" + JSON.stringify(s.wallpaper) + ")";
      wall.style.filter = "blur(" + (s.wallBlur || 0) + "px) brightness(" + (1 - (s.wallDim || 0) / 100) + ")";
    } else { wall.style.backgroundImage = ""; wall.style.filter = ""; }
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    $("search").placeholder = t("search").replace(/\s*\(\s*\/\s*\)/, "");
    $("exact-text").textContent = state.settings.lang === "bn" ? t("exact") : "Exact";
    $("view-list").classList.toggle("active", document.body.dataset.view === "list");
    $("view-visual").classList.toggle("active", document.body.dataset.view === "visual");
    $("btn-privacy").innerHTML = icon(s.privacy ? "eye-off" : "eye");
    $("btn-privacy").classList.toggle("active", !!s.privacy);
    $("btn-select").classList.toggle("active", selectMode);
    /* nav active states */
    $("nav-home").classList.toggle("active", view === "home");
    $("btn-private").classList.toggle("active", view === "private");
    $("btn-private").querySelector("use").setAttribute("href", vaultUnlocked() ? "#i-unlock" : "#i-lock");
    $("nav-favorites").classList.toggle("active", view === "favorites");
    $("nav-recent").classList.toggle("active", view === "recent");
    $("nav-most").classList.toggle("active", view === "most");
    $("nav-readlater").classList.toggle("active", view === "readlater");
    var badge = $("private-count");
    badge.hidden = !vaultExists(); badge.textContent = privateCount();
    var st = MSBM.stats(state, privateCount());
    $("fav-count").textContent = st.favorites;
    $("rl-count").textContent = st.readLater;
    var tc = $("trash-count");
    tc.hidden = !state.trash.length; tc.textContent = state.trash.length;
    var due = !s.lastBackupAt || (Date.now() - s.lastBackupAt > 7 * 24 * 3600 * 1000);
    $("backup-dot").hidden = !due;
    /* greeting + stats */
    var now = new Date(), hh = now.getHours();
    var greet = hh < 5 ? t("goodNight") : hh < 12 ? t("goodMorning") : hh < 17 ? t("goodAfternoon") : hh < 21 ? t("goodEvening") : t("goodNight");
    var name = (s.name || "").trim();
    $("greeting").innerHTML = esc(greet) + (name ? ',<br><span class="hl">' + esc(name) + "!</span>" : "!");
    var lang = s.lang === "bn" ? "bn-BD" : "en-GB";
    $("subline").textContent = now.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" }) +
      " · " + t("organized");
    $("stats").innerHTML =
      "<span><b>" + st.bookmarks + "</b>" + esc(t("statsBookmarks")) + "</span>" +
      "<span><b>" + st.boards + "</b>" + esc(t("statsBoards")) + "</span>" +
      "<span><b>" + st.favorites + "</b>" + esc(t("favorites")) + "</span>" +
      "<span><b>" + st.privateCount + "</b>" + esc(t("statsPrivate")) + "</span>" +
      "<span>" + esc(t("lastBackup")) + ": <b style='font-size:11px'>" +
        (s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleDateString(lang) : esc(t("never"))) + "</b></span>";
    renderPages(); renderPills(); renderPins(); renderPrivateBar(); renderBulkBar();
  }
  function pageCount(page) {
    return page.boards.reduce(function (n, b) { return n + b.bookmarks.length; }, 0);
  }
  function renderPages() {
    var nav = $("pages"); nav.innerHTML = "";
    state.pages.forEach(function (page) {
      var btn = document.createElement("button");
      btn.className = "side-item" + (view === "home" && page.id === state.activePageId ? " page-active" : "");
      btn.innerHTML = '<span class="page-dot" style="background:' + esc(page.color || "#ffe08a") + '"></span>' +
        "<span>" + esc(page.name) + '</span><span class="side-count">' + pageCount(page) + "</span>";
      btn.onclick = function () { view = "home"; state.activePageId = page.id; resetBoardPages(); save(); render(); };
      btn.oncontextmenu = function (e) { e.preventDefault(); pageMenu(e, page); };
      nav.appendChild(btn);
    });
    var add = document.createElement("button");
    add.className = "side-item dim";
    add.innerHTML = icon("plus") + "<span>" + esc(t("newPage")) + "</span>";
    add.onclick = addPage;
    nav.appendChild(add);
  }
  function addPage() {
    promptModal(t("addPage"), "", function (name) {
      var page = { id: MSBM.uid(), name: name, color: ["#ffe08a","#e77a95","#7dd3c8","#a5b4fc"][state.pages.length % 4], boards: [] };
      state.pages.push(page); state.activePageId = page.id; view = "home"; save(); render();
    });
  }
  function renderPills() {
    var box = $("page-pills"); box.innerHTML = "";
    state.pages.forEach(function (page) {
      var btn = document.createElement("button");
      btn.className = "page-pill" + (view === "home" && page.id === state.activePageId ? " on" : "");
      btn.innerHTML = esc(page.name) + '<span class="n">' + pageCount(page) + "</span>";
      btn.onclick = function () { view = "home"; state.activePageId = page.id; resetBoardPages(); save(); render(); };
      btn.oncontextmenu = function (e) { e.preventDefault(); pageMenu(e, page); };
      box.appendChild(btn);
    });
    var add = document.createElement("button");
    add.className = "page-pill"; add.textContent = "+ " + t("newPage");
    add.onclick = addPage;
    box.appendChild(add);
    var lock = document.createElement("button");
    lock.className = "page-pill lock" + (view === "private" ? " on" : "");
    lock.innerHTML = icon(vaultUnlocked() ? "unlock" : "lock") + esc(t("privateVault")) +
      (vaultExists() ? " · " + privateCount() : "");
    lock.onclick = function () { view = "private"; resetBoardPages(); render(); };
    box.appendChild(lock);
  }
  function renderPins() {
    var dock = $("pindock");
    if (view === "private") { dock.hidden = true; dock.innerHTML = ""; return; }
    var pins = MSBM.allBookmarks(state).filter(function (e) { return e.bm.pin && (!e.bm.kind || e.bm.kind === "link"); }).slice(0, 9);
    dock.hidden = !pins.length; dock.innerHTML = "";
    pins.forEach(function (entry, i) {
      var a = document.createElement("a");
      a.className = "pin-chip"; a.href = entry.bm.url; a.title = entry.bm.title;
      a.innerHTML = '<span class="key">' + (i + 1) + "</span>" + favTile(entry.bm) + "<span>" + esc(entry.bm.title) + "</span>";
      a.onclick = function () { markOpened(entry.bm); save(); };
      dock.appendChild(a);
    });
  }
  function markOpened(bm) { bm.opens = (bm.opens || 0) + 1; bm.lastOpenedAt = Date.now(); }
  function renderPrivateBar() {
    var bar = $("private-bar");
    if (view === "private" && vaultUnlocked()) {
      bar.hidden = false;
      bar.innerHTML = icon("unlock") +
        '<div><div class="pb-title">' + esc(t("vaultUnlocked")) + '</div>' +
        '<div class="pb-sub">' + privateCount() + " " + esc(t("privateCount")) + "</div></div>" +
        '<button class="btn lock-now" id="btn-lock-now">' + icon("lock") + esc(t("lockNow")) + "</button>";
      $("btn-lock-now").onclick = function () { lockVault(false); };
    } else bar.hidden = true;
  }
  function selKey(page, board, bm) { return page.id + "|" + board.id + "|" + bm.id; }
  function selectedEntries() {
    var out = [];
    var pages = view === "private" && vaultUnlocked() ? [privatePage()] : state.pages;
    pages.forEach(function (page) {
      page.boards.forEach(function (board) {
        board.bookmarks.forEach(function (bm) {
          if (selected[selKey(page, board, bm)]) out.push({ page: page, board: board, bm: bm });
        });
      });
    });
    return out;
  }
  function renderBulkBar() {
    var bar = $("bulk-bar");
    var n = Object.keys(selected).length;
    if (!selectMode) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = icon("select") + "<span>" + n + " " + esc(t("selected")) + "</span>" +
      '<button class="btn" id="bulk-move">' + esc(t("moveSelected")) + "</button>" +
      '<button class="btn" id="bulk-tag">' + esc(t("tagSelected")) + "</button>" +
      '<button class="btn" id="bulk-fav">' + icon("star") + esc(t("favSelected")) + "</button>" +
      '<button class="btn danger-outline" id="bulk-del">' + icon("trash") + esc(t("deleteSelected")) + "</button>" +
      '<button class="btn" id="bulk-done" style="margin-left:auto">' + esc(t("done")) + "</button>";
    $("bulk-done").onclick = function () { selectMode = false; selected = {}; render(); };
    $("bulk-fav").onclick = function () {
      selectedEntries().forEach(function (e) { e.bm.fav = true; });
      save(); if (vaultUnlocked()) saveVault(); render();
    };
    $("bulk-tag").onclick = function () {
      promptModal(t("tagSelected"), "", function (tag) {
        tag = tag.trim().toLowerCase(); if (!tag) return;
        selectedEntries().forEach(function (e) {
          e.bm.tags = e.bm.tags || [];
          if (e.bm.tags.indexOf(tag) < 0) e.bm.tags.push(tag);
        });
        save(); if (vaultUnlocked()) saveVault(); render(); toast(t("saved"));
      });
    };
    $("bulk-del").onclick = function () {
      var entries = selectedEntries();
      if (!entries.length) return;
      confirmModal(t("confirmDelete") + " (" + entries.length + ")", function () {
        entries.forEach(function (e) { deleteBookmark(e.page, e.board, e.bm, true); });
        selected = {}; save(); if (vaultUnlocked()) saveVault(); render();
        toast(t("deleted") + " (" + entries.length + ")");
      });
    };
    $("bulk-move").onclick = function () {
      var entries = selectedEntries();
      if (!entries.length) return;
      chooseBoardModal(function (targetPage, targetBoard) {
        entries.forEach(function (e) {
          var idx = e.board.bookmarks.indexOf(e.bm);
          if (idx >= 0) e.board.bookmarks.splice(idx, 1);
          if (isPrivatePage(targetPage)) e.bm.pin = false;
          targetBoard.bookmarks.push(e.bm);
        });
        selected = {}; save(); if (vaultUnlocked()) saveVault(); render(); toast(t("saved"));
      }, view === "private");
    };
  }

  /* ---------- bookmark rows / cards ---------- */
  function tagsHtml(bm) {
    var palette = ["#ffe3ea","#d9f2ec","#fdf0d3","#e3ecfd","#f0ead8","#e9e8ff"];
    return (bm.tags || []).slice(0, 1).map(function (tag) {
      return '<span class="tag" style="background:' + palette[hashOf(tag) % palette.length] + '">' + esc(tag) + "</span>";
    }).join("");
  }
  function dueHtml(bm) {
    if (!bm.due) return "";
    var overdue = bm.due < new Date().toISOString().slice(0, 10);
    return '<span class="due-pill' + (overdue ? " overdue" : "") + '">' + esc(bm.due) + "</span>";
  }
  function hoverActions(bm) {
    function btn(act, ic, label, on) {
      return '<button type="button" class="ha-btn' + (on ? " on" : "") + '" data-act="' + act +
        '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + icon(ic) + "</button>";
    }
    return '<span class="hover-actions">' +
      btn("fav", "star", t("favorite"), bm.fav) +
      btn("pin", "pin", bm.pin ? t("unpin") : t("pin"), bm.pin) +
      btn("readlater", "clock", t("readLater"), bm.readLater) + "</span>";
  }
  function rowHtml(bm, subExtra) {
    return favTile(bm) +
      '<span class="row-main"><span class="row-title">' + esc(bm.title) + "</span>" +
      '<span class="row-sub"><span>' + esc(subExtra || MSBM.hostOf(bm.url)) + "</span>" +
      (bm.note ? '<span class="note-ic">' + icon("note") + "</span>" : "") + dueHtml(bm) + "</span></span>" +
      '<span class="row-star' + (bm.fav ? " on" : "") + '">' + icon("star") + "</span>" + tagsHtml(bm) + hoverActions(bm);
  }
  function cardHtml(bm) {
    var fav = faviconUrl(bm.url, bm);
    var grads = ["linear-gradient(135deg,#7c6bd9,#b9a7e6)","linear-gradient(135deg,#e0709a,#f2b8c6)",
      "linear-gradient(135deg,#2f9e8f,#8fd0c2)","linear-gradient(135deg,#e8b13c,#f2d38a)",
      "linear-gradient(135deg,#571631,#d94f70)","linear-gradient(135deg,#4a7dd4,#9dbdea)"];
    var cover = bm.image
      ? '<div class="card-cover has-og" style="background-image:url(' + esc(JSON.stringify(bm.image)) + ')">' +
        (fav ? '<img class="fav fav-img" alt="" src="' + esc(fav) + '">' : "") + "</div>"
      : '<div class="card-cover" style="background:' + grads[hashOf(bm.url) % grads.length] + '">' +
        '<img class="cover-mark' + (fav ? " cover-fav" : "") + '" alt="" src="' + esc(fav || "icons/icon128.png") + '">' +
        "</div>";
    return cover + (bm.fav ? '<span class="card-star">' + icon("star") + "</span>" : "") +
      '<div class="card-body"><div class="card-title">' + esc(bm.title) + '</div>' +
      '<div class="card-host">' + esc(MSBM.hostOf(bm.url)) + "</div>" +
      (tagsHtml(bm) ? '<div class="card-tags">' + tagsHtml(bm) + "</div>" : "") + "</div>" + hoverActions(bm);
  }
  function noteCardEl(page, board, bm) {
    var el = document.createElement("div");
    el.className = "row note-card"; el.draggable = true; el.dataset.bmId = bm.id;
    var head = '<div class="nc-head"><span class="board-ic">' + icon(bm.kind === "todo" ? "checklist" : "note") + "</span>" +
      '<span class="nc-title">' + esc(bm.title) + "</span>" +
      (bm.priority === "high" ? '<span class="prio">' + icon("flag") + "</span>" : "") + dueHtml(bm) + "</div>";
    var body = "";
    if (bm.text) body += '<div class="nc-text">' + esc(bm.text) + "</div>";
    if (bm.kind === "todo") {
      body += (bm.items || []).map(function (item, i) {
        return '<label class="todo-item' + (item.done ? " done" : "") + '">' +
          '<input type="checkbox" data-todo="' + i + '"' + (item.done ? " checked" : "") + "><span>" + esc(item.text) + "</span></label>";
      }).join("");
    }
    el.innerHTML = head + body;
    el.querySelectorAll("[data-todo]").forEach(function (cb) {
      cb.onchange = function () {
        bm.items[Number(cb.dataset.todo)].done = cb.checked;
        persist(page); renderBoards();
      };
      cb.onclick = function (e) { e.stopPropagation(); };
    });
    el.onclick = function (e) {
      if (selectMode) { toggleSelect(page, board, bm); return; }
      if (!/INPUT/.test(e.target.tagName)) noteModal(page, board, bm);
    };
    el.oncontextmenu = function (e) { e.preventDefault(); bookmarkMenu(e, page, board, bm); };
    addDrag(el, page, board, bm);
    if (selectMode) prependCheck(el, page, board, bm);
    return el;
  }
  function prependCheck(el, page, board, bm) {
    var key = selKey(page, board, bm);
    el.classList.toggle("selected", !!selected[key]);
    var check = document.createElement("span");
    check.className = "check";
    check.innerHTML = selected[key] ? icon("check") : "";
    el.insertBefore(check, el.firstChild);
  }
  function toggleSelect(page, board, bm) {
    var key = selKey(page, board, bm);
    if (selected[key]) delete selected[key]; else selected[key] = true;
    renderBoards(); renderBulkBar();
  }
  function addDrag(el, page, board, bm) {
    el.addEventListener("dragstart", function (e) {
      el.classList.add("dragging");
      e.dataTransfer.setData("text/plain", JSON.stringify({
        type: "bookmark", pageId: page.id, boardId: board.id, bmId: bm.id, private: isPrivatePage(page)
      }));
    });
    el.addEventListener("dragend", function () { el.classList.remove("dragging"); });
  }
  function bookmarkEl(page, board, bm, idx, subExtra) {
    if (bm.kind === "note" || bm.kind === "todo") return noteCardEl(page, board, bm);
    var visual = document.body.dataset.view === "visual";
    var card = document.createElement("a");
    card.className = visual ? "card" : "row";
    card.href = bm.url; card.title = bm.title + "\n" + bm.url;
    card.draggable = true; card.dataset.bmId = bm.id;
    card.style.animationDelay = Math.min((idx || 0) * 35, 350) + "ms";
    card.innerHTML = visual ? cardHtml(bm) : rowHtml(bm, subExtra);
    card.querySelectorAll(".ha-btn").forEach(function (btn) {
      btn.onclick = function (e) {
        e.preventDefault(); e.stopPropagation();
        var act = btn.dataset.act;
        if (act === "fav") bm.fav = !bm.fav;
        else if (act === "pin") bm.pin = !bm.pin;
        else if (act === "readlater") bm.readLater = !bm.readLater;
        persist(page); render();
      };
    });
    card.onclick = function (e) {
      if (selectMode) { e.preventDefault(); toggleSelect(page, board, bm); return; }
      markOpened(bm); persist(page);
    };
    card.oncontextmenu = function (e) { e.preventDefault(); bookmarkMenu(e, page, board, bm); };
    addDrag(card, page, board, bm);
    if (selectMode && !visual) prependCheck(card, page, board, bm);
    if (selectMode && visual) card.classList.toggle("selected", !!selected[selKey(page, board, bm)]);
    return card;
  }

  /* ---------- board pagination (v2.1: 15 per page by default) ---------- */
  function boardPageSize() { return MSBM.normalizePageSize(state.settings.boardPageSize); }
  function resetBoardPages() { boardPages = {}; }
  /* After adding via the dashboard, jump to the page holding the new item
     (adds append to the end of the board). */
  function jumpToBoardEnd(page, board) {
    var size = boardPageSize();
    if (!size) return;
    boardPages[page.id + "|" + board.id] = Math.max(1, Math.ceil(board.bookmarks.length / size));
  }
  function pagerEl(key, pg) {
    var nav = document.createElement("nav");
    nav.className = "board-pager";
    nav.setAttribute("aria-label", t("itemsPerBoard"));
    var html = '<button type="button" class="pager-btn" data-page="' + (pg.page - 1) + '"' +
      (pg.page <= 1 ? " disabled" : "") + ' aria-label="' + esc(t("pagerPrev")) + '">‹</button>';
    if (pg.pages <= 6) {
      for (var i = 1; i <= pg.pages; i++) {
        html += '<button type="button" class="pager-btn num' + (i === pg.page ? " on" : "") +
          '" data-page="' + i + '"' + (i === pg.page ? ' aria-current="page"' : "") + ">" + i + "</button>";
      }
    } else {
      html += '<span class="pager-dots">' +
        Array.from({ length: pg.pages }, function (_, i) {
          return '<button type="button" class="pager-dot' + (i + 1 === pg.page ? " on" : "") +
            '" data-page="' + (i + 1) + '" aria-label="' + (i + 1) + " / " + pg.pages + '"></button>';
        }).join("") + "</span>" +
        '<span class="pager-current">' + pg.page + " / " + pg.pages + "</span>";
    }
    html += '<button type="button" class="pager-btn" data-page="' + (pg.page + 1) + '"' +
      (pg.page >= pg.pages ? " disabled" : "") + ' aria-label="' + esc(t("pagerNext")) + '">›</button>' +
      '<span class="pager-range">' + pg.start + "–" + pg.end + " " + esc(t("ofWord")) + " " + pg.total + "</span>";
    nav.innerHTML = html;
    nav.querySelectorAll("[data-page]").forEach(function (btn) {
      btn.onclick = function () {
        boardPages[key] = Number(btn.dataset.page);
        renderBoards();
      };
    });
    return nav;
  }

  /* ---------- boards ---------- */
  function boardSection(page, board, boardIdx, visible, opts) {
    opts = opts || {};
    var section = document.createElement("section");
    section.className = "board" + (opts.smart ? " smart" : "");
    section.style.animationDelay = (boardIdx * 60) + "ms";
    section.dataset.boardId = board.id; section.dataset.pageId = page.id;
    var color = /^#[0-9a-f]{6}$/i.test(board.color || "") ? board.color : MSBM.pastelFor(boardIdx);
    section.style.setProperty("--board-color", color);
    section.innerHTML =
      '<div class="board-head"' + (opts.smart ? "" : ' draggable="true"') + ">" +
        '<span class="board-ic">' + boardIconHtml(board) + "</span>" +
        "<h2>" + esc(board.name) + (opts.inPage ? ' <span class="in-page">· ' + esc(page.name) + "</span>" : "") + "</h2>" +
        '<span class="board-count">' + visible.length + '</span>' +
        (opts.smart ? "" :
          '<button class="mini-btn" data-act="menu" title="Menu">' + icon("dots") + "</button>") +
      '</div><div class="cards"></div>';
    var cardsEl = section.querySelector(".cards");
    var pageKey = opts.pageKey || (page.id + "|" + board.id);
    var pg = MSBM.paginate(visible, boardPages[pageKey] || 1, boardPageSize());
    boardPages[pageKey] = pg.page; /* clamp after delete/move */
    pg.items.forEach(function (entry, i) {
      var bm = entry.bm || entry;
      var pg = entry.page || page, bd = entry.board || board;
      cardsEl.appendChild(bookmarkEl(pg, bd, bm, i, opts.smart ? bd.name + " · " + pg.name : null));
    });
    if (!opts.smart && !opts.searching) {
      if (!board.bookmarks.length) {
        var empty = document.createElement("div");
        empty.className = "board-empty";
        empty.innerHTML = icon("bookmark") + esc(view === "private" ? t("privateEmpty") : t("emptyBoard"));
        cardsEl.appendChild(empty);
      }
      var addCard = document.createElement("button");
      addCard.className = "add-card"; addCard.innerHTML = icon("plus") + esc(t("addBookmark"));
      addCard.onclick = function () { bookmarkModal(page, board, null); };
      cardsEl.appendChild(addCard);
      section.querySelector('[data-act="menu"]').onclick = function (e) { boardMenu(e, page, board); };
      var head = section.querySelector(".board-head");
      head.addEventListener("dragstart", function (e) {
        e.dataTransfer.setData("text/plain", JSON.stringify({
          type: "board", pageId: page.id, boardId: board.id, private: isPrivatePage(page)
        }));
      });
      section.addEventListener("dragover", function (e) { e.preventDefault(); section.classList.add("drag-over"); });
      section.addEventListener("dragleave", function () { section.classList.remove("drag-over"); });
      section.addEventListener("drop", function (e) {
        e.preventDefault(); section.classList.remove("drag-over");
        handleDrop(e, page, board);
      });
    }
    if (pg.pages > 1) section.appendChild(pagerEl(pageKey, pg));
    return section;
  }
  function smartEntries() {
    if (view === "favorites") return MSBM.favorites(state);
    if (view === "recent") return MSBM.recentlyAdded(state, 500);
    if (view === "most") return MSBM.mostOpened(state, 500);
    if (view === "readlater") return MSBM.readLaterList(state);
    return [];
  }
  function smartTitle() {
    return { favorites: t("favorites"), recent: t("recent"), most: t("mostOpened"), readlater: t("readLater") }[view] || "";
  }
  function renderBoards() {
    var main = $("boards"); main.innerHTML = "";
    if (view === "private" && !vaultExists()) { renderVaultSetup(main); $("empty").hidden = true; return; }
    if (view === "private" && !vaultUnlocked()) { renderVaultLock(main); $("empty").hidden = true; return; }
    var searching = searchQuery.trim().length > 0;
    var anyVisible = false;
    if (searching) {
      var searchState = view === "private" ? { pages: [privatePage()] } : state;
      var matches = MSBM.searchBookmarks(searchState, searchQuery, searchScope, searchExact);
      var matchIds = new Set(matches.map(function (e) { return e.bm.id; }));
      (view === "private" ? [privatePage()] : state.pages).forEach(function (pg) {
        pg.boards.forEach(function (board, bi) {
          var visible = board.bookmarks.filter(function (bm) { return matchIds.has(bm.id); });
          if (!visible.length) return;
          anyVisible = true;
          main.appendChild(boardSection(pg, board, bi, visible,
            { searching: true, inPage: view !== "private", pageKey: "search|" + pg.id + "|" + board.id }));
        });
      });
    } else if (view !== "home" && view !== "private") {
      var entries = smartEntries();
      if (entries.length) {
        anyVisible = true;
        var fake = { id: "__smart", name: smartTitle(), icon: "star", color: MSBM.pastelFor(2), bookmarks: [] };
        main.appendChild(boardSection(activePage(), fake, 0, entries,
          { smart: true, pageKey: "smart|" + view }));
      }
    } else {
      var page = view === "private" ? privatePage() : activePage();
      page.boards.forEach(function (board, bi) {
        anyVisible = true;
        main.appendChild(boardSection(page, board, bi, board.bookmarks, {}));
      });
      var addBoard = document.createElement("button");
      addBoard.className = "add-board"; addBoard.innerHTML = icon("plus") + esc(t("addBoard"));
      addBoard.onclick = function () { boardModal(page, null); };
      main.appendChild(addBoard);
      anyVisible = true;
    }
    $("empty").hidden = anyVisible;
    $("empty").innerHTML = icon("search") + '<div style="margin-top:10px">' + esc(t("noResults")) + "</div>";
  }
  function render() { renderChrome(); renderBoards(); }
  function handleDrop(e, targetPage, targetBoard) {
    var data;
    try { data = JSON.parse(e.dataTransfer.getData("text/plain")); } catch (err) { return; }
    if (data.type === "bookmark") {
      var srcPage = data.private ? privatePage() : state.pages.find(function (p) { return p.id === data.pageId; });
      var srcBoard = srcPage && srcPage.boards.find(function (b) { return b.id === data.boardId; });
      if (!srcBoard) return;
      var idx = srcBoard.bookmarks.findIndex(function (b) { return b.id === data.bmId; });
      if (idx < 0) return;
      var bm = srcBoard.bookmarks.splice(idx, 1)[0];
      if (isPrivatePage(targetPage)) bm.pin = false;
      targetBoard.bookmarks.push(bm);
      if (!isPrivatePage(targetPage)) state.settings.lastBoard = { pageId: targetPage.id, boardId: targetBoard.id };
      save(); if (vaultUnlocked()) saveVault();
      render();
    } else if (data.type === "board" && data.pageId === targetPage.id && data.boardId !== targetBoard.id) {
      var boards = targetPage.boards;
      var from = boards.findIndex(function (b) { return b.id === data.boardId; });
      var to = boards.findIndex(function (b) { return b.id === targetBoard.id; });
      if (from < 0 || to < 0) return;
      boards.splice(to, 0, boards.splice(from, 1)[0]);
      persist(targetPage); render();
    }
  }
  function openAll(board, page) {
    board.bookmarks.filter(function (bm) { return !bm.kind || bm.kind === "link"; }).forEach(function (bm) {
      markOpened(bm);
      if (typeof chrome !== "undefined" && chrome.tabs) chrome.tabs.create({ url: bm.url, active: false });
      else window.open(bm.url, "_blank");
    });
    persist(page || activePage());
  }

  /* ---------- vault setup / lock (password + PIN) ---------- */
  function pwField(id, label, autocomplete) {
    return '<div class="pw-field"><label for="' + id + '">' + esc(label) + '</label>' +
      '<input type="password" id="' + id + '" autocomplete="' + autocomplete + '">' +
      '<button type="button" class="pw-toggle" data-pw="' + id + '" title="' + esc(t("showPassword")) + '">' + icon("eye") + "</button></div>";
  }
  function bindPwToggles(root) {
    root.querySelectorAll(".pw-toggle").forEach(function (btn) {
      btn.onclick = function () {
        var input = $(btn.dataset.pw);
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.innerHTML = icon(show ? "eye-off" : "eye");
        input.focus();
      };
    });
  }
  function renderVaultSetup(main) {
    main.innerHTML = '<div class="vault-wrap"><div class="vault-card" id="vault-card">' +
      '<div class="vault-badge">' + icon("shield") + "</div>" +
      "<h2>" + esc(t("privateSetupTitle")) + "</h2><p>" + esc(t("privateSetupText")) + "</p>" +
      '<div class="vault-warn">' + icon("eye") + "<span>" + esc(t("privateNoRecovery")) + "</span></div>" +
      pwField("v-pass", t("password"), "new-password") +
      pwField("v-pass2", t("confirmPassword"), "new-password") +
      '<div class="pw-field"><label for="v-pin">' + esc(t("pinTitle")) + " — " + esc(t("pinHint")) + "</label>" +
      '<input type="password" id="v-pin" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"></div>' +
      '<div class="vault-error" id="v-error"></div>' +
      '<button class="btn primary vault-submit" id="v-create">' + icon("lock") + esc(t("createVault")) + "</button>" +
      "</div></div>";
    bindPwToggles(main);
    $("v-pass").focus();
    var submit = function () {
      var pw = $("v-pass").value, pw2 = $("v-pass2").value, pin = $("v-pin").value.trim(), err = $("v-error");
      if (pw.length < 6) { err.textContent = t("passwordTooShort"); return; }
      if (pw !== pw2) { err.textContent = t("passwordsNoMatch"); return; }
      if (pin && !MSBM_VAULT.validPin(pin)) { err.textContent = t("pinInvalid"); return; }
      err.textContent = ""; $("v-create").disabled = true; $("v-create").textContent = t("vaultBusy");
      var data = { boards: [{ id: MSBM.uid(), name: t("privateTitle"), icon: "shield", color: "#e4dcff", bookmarks: [] }] };
      MSBM_VAULT.create(pw, data, pin || null).then(function (created) {
        afterUnlock(created, created.record);
        toast(t("vaultUnlocked") + (pin ? " · PIN ✓" : ""));
      }).catch(function (e) { err.textContent = e.message; $("v-create").disabled = false; });
    };
    $("v-create").onclick = submit;
    $("v-pass2").onkeydown = function (e) { if (e.key === "Enter") submit(); };
  }
  function renderVaultLock(main) {
    if (MSBM_VAULT.hasPin(vaultRecord)) renderPinLock(main);
    else renderPasswordLock(main, false);
  }
  function lockShell(inner) {
    return '<div class="vault-wrap"><div class="vault-card" id="vault-card">' +
      '<div class="vault-badge">' + icon("lock") + "</div>" +
      "<h2>" + esc(t("privateTitle")) + "</h2>" +
      '<p><span class="vault-count">' + privateCount() + "</span> " + esc(t("privateCount")) + "</p>" +
      inner + "</div></div>";
  }
  function renderPasswordLock(main, fromPin) {
    main.innerHTML = lockShell(
      pwField("v-pass", t("password"), "current-password") +
      '<div class="vault-error" id="v-error"></div>' +
      '<button class="btn primary vault-submit" id="v-unlock">' + icon("unlock") + esc(t("unlock")) + "</button>" +
      (MSBM_VAULT.hasPin(vaultRecord) ? '<button class="vault-switch" id="v-use-pin">' + esc(t("usePin")) + "</button><br>" : "") +
      '<button class="vault-forgot" id="v-forgot">' + esc(t("forgotPassword")) + "</button>");
    bindPwToggles(main);
    $("v-pass").focus();
    var submit = function () {
      var pw = $("v-pass").value, err = $("v-error");
      if (!pw) return;
      err.textContent = ""; $("v-unlock").disabled = true; $("v-unlock").textContent = t("vaultBusy");
      MSBM_VAULT.unlock(vaultRecord, pw).then(function (unlocked) {
        afterUnlock(unlocked, unlocked.upgraded ? unlocked.record : null);
      }).catch(function () {
        setTimeout(function () {
          err.textContent = t("wrongPassword");
          $("v-unlock").disabled = false;
          $("v-unlock").innerHTML = icon("unlock") + esc(t("unlock"));
          shakeCard(); $("v-pass").select();
        }, 600);
      });
    };
    $("v-unlock").onclick = submit;
    $("v-pass").onkeydown = function (e) { if (e.key === "Enter") submit(); };
    if ($("v-use-pin")) $("v-use-pin").onclick = function () { renderPinLock(main); };
    $("v-forgot").onclick = resetVaultModal;
  }
  function shakeCard() {
    var card = $("vault-card");
    if (!card) return;
    card.classList.remove("vault-shake"); void card.offsetWidth; card.classList.add("vault-shake");
  }
  function renderPinLock(main) {
    var pin = "";
    var meta = vaultRecord.pinMeta || { fails: 0, lockUntil: 0 };
    var lockedFor = Math.max(0, Math.ceil(((meta.lockUntil || 0) - Date.now()) / 1000));
    main.innerHTML = lockShell(
      '<p style="margin-top:6px">' + esc(t("enterPin")) + "</p>" +
      '<div class="pin-dots" id="pin-dots">' +
        [0,1,2,3,4,5].map(function () { return '<span class="pin-dot"></span>'; }).join("") + "</div>" +
      '<div class="vault-error" id="v-error"></div>' +
      (lockedFor ? '<div class="pin-locked" id="pin-locked">' + esc(t("pinLocked")) + " " + lockedFor + " " + esc(t("seconds")) + "</div>" : "") +
      '<div class="pin-pad" id="pin-pad">' +
        ["1","2","3","4","5","6","7","8","9","","0","⌫"].map(function (k) {
          return k === "" ? "<span></span>" :
            '<button class="pin-key" data-key="' + k + '">' + k + "</button>";
        }).join("") + "</div>" +
      '<button class="vault-switch" id="v-use-pass">' + esc(t("usePassword")) + "</button><br>" +
      '<button class="vault-forgot" id="v-forgot">' + esc(t("forgotPassword")) + "</button>");
    var draw = function () {
      var dots = $("pin-dots").children;
      for (var i = 0; i < dots.length; i++) dots[i].classList.toggle("filled", i < pin.length);
    };
    var busy = false;
    var attempt = function () {
      if (busy || pin.length < 4) return;
      busy = true;
      MSBM_VAULT.attemptPin(vaultRecord, pin).then(function (result) {
        busy = false;
        if (result.ok) { afterUnlock(result, result.record); return; }
        vaultRecord = result.record; vaultLastIv = result.record.iv;
        MSBM_STORE.saveVault(result.record);
        pin = ""; draw(); shakeCard();
        var err = $("v-error");
        if (result.locked) {
          var secs = Math.max(1, Math.ceil((result.lockUntil - Date.now()) / 1000));
          err.textContent = t("pinLocked") + " " + secs + " " + t("seconds");
        } else {
          err.textContent = t("wrongPin") + (result.fails >= 3 ? " (" + result.fails + ")" : "");
        }
      });
    };
    var press = function (k) {
      if (k === "⌫") pin = pin.slice(0, -1);
      else if (pin.length < 6) pin += k;
      draw();
      if (pin.length === 6) attempt();
      else if (pin.length >= 4) { clearTimeout(press._t); press._t = setTimeout(attempt, 650); }
    };
    main.querySelectorAll(".pin-key").forEach(function (btn) {
      btn.onclick = function () { press(btn.dataset.key); };
    });
    main.onkeydown = function (e) {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("⌫");
      else if (e.key === "Enter") attempt();
    };
    $("v-use-pass").onclick = function () { renderPasswordLock(main, true); };
    $("v-forgot").onclick = resetVaultModal;
    draw();
  }
  function resetVaultModal() {
    openModal("<h2>" + icon("trash") + esc(t("resetVault")) + "</h2><p>" + esc(t("resetVaultText")) + "</p>" +
      "<label>" + esc(t("typeDelete")) + '</label><input type="text" id="m-delete" autocomplete="off">' +
      '<div class="modal-actions"><button class="btn" id="m-cancel">' + esc(t("cancel")) + "</button>" +
      '<button class="btn danger" id="m-reset" disabled>' + esc(t("resetVault")) + "</button></div>");
    $("m-delete").focus();
    $("m-delete").oninput = function () { $("m-reset").disabled = this.value !== "DELETE"; };
    $("m-cancel").onclick = closeModal;
    $("m-reset").onclick = function () {
      MSBM_STORE.removeVault().then(function () {
        vaultRecord = null; vaultKey = null; vaultData = null; vaultMeta = null; vaultLastIv = null;
        clearTimeout(autoLockTimer);
        closeModal(); render(); toast(t("vaultReset"));
      });
    };
  }

  /* ---------- menus & modals ---------- */
  function showMenu(x, y, items) {
    var menu = $("context-menu");
    menu.innerHTML = "";
    items.filter(Boolean).forEach(function (item) {
      var btn = document.createElement("button");
      if (item.danger) btn.className = "danger";
      btn.innerHTML = (item.icon ? icon(item.icon) : "") + "<span>" + esc(item.label) + "</span>";
      btn.onclick = function () { menu.hidden = true; item.fn(); };
      menu.appendChild(btn);
    });
    menu.hidden = false;
    menu.style.left = Math.min(x, window.innerWidth - 235) + "px";
    menu.style.top = Math.max(8, Math.min(y, window.innerHeight - items.length * 42 - 16)) + "px";
  }
  document.addEventListener("click", function (e) {
    if (!$("context-menu").contains(e.target)) $("context-menu").hidden = true;
  });
  function openModal(html) { $("modal").innerHTML = html; $("modal-backdrop").hidden = false; }
  function closeModal() { $("modal-backdrop").hidden = true; }
  $("modal-backdrop").addEventListener("click", function (e) { if (e.target === this) closeModal(); });

  function promptModal(title, initial, onSave) {
    openModal("<h2>" + esc(title) + '</h2><label>' + esc(t("name")) + '</label>' +
      '<input type="text" id="m-name" value="' + esc(initial || "") + '">' +
      '<div class="modal-actions"><button class="btn" id="m-cancel">' + esc(t("cancel")) + '</button>' +
      '<button class="btn primary" id="m-save">' + esc(t("save")) + "</button></div>");
    $("m-name").focus();
    $("m-cancel").onclick = closeModal;
    $("m-save").onclick = function () {
      var v = $("m-name").value.trim(); if (!v) return;
      closeModal(); onSave(v);
    };
    $("m-name").onkeydown = function (e) { if (e.key === "Enter") $("m-save").click(); };
  }
  function confirmModal(message, onYes) {
    openModal("<h2>" + esc(message) + '</h2><div class="modal-actions">' +
      '<button class="btn" id="m-cancel">' + esc(t("cancel")) + '</button>' +
      '<button class="btn danger" id="m-yes">' + esc(t("del")) + "</button></div>");
    $("m-cancel").onclick = closeModal;
    $("m-yes").onclick = function () { closeModal(); onYes(); };
  }
  function chooseBoardModal(onChoose, includePrivate) {
    var options = [];
    state.pages.forEach(function (pg) {
      pg.boards.forEach(function (bd) {
        options.push({ value: pg.id + "|" + bd.id, label: pg.name + " / " + bd.name });
      });
    });
    if (includePrivate && vaultUnlocked()) {
      vaultData.boards.forEach(function (bd) {
        options.push({ value: "__private|" + bd.id, label: t("privateTitle") + " / " + bd.name });
      });
    }
    if (!options.length) { toast(t("addBoard")); return; }
    openModal("<h2>" + icon("layers") + esc(t("chooseBoard")) + "</h2>" +
      "<label>" + esc(t("chooseBoard")) + '</label><select id="m-target">' +
      options.map(function (o) { return '<option value="' + esc(o.value) + '">' + esc(o.label) + "</option>"; }).join("") +
      '</select><div class="modal-actions"><button class="btn" id="m-cancel">' + esc(t("cancel")) + "</button>" +
      '<button class="btn primary" id="m-move">' + esc(t("save")) + "</button></div>");
    $("m-cancel").onclick = closeModal;
    $("m-move").onclick = function () {
      var parts = $("m-target").value.split("|");
      var pg = parts[0] === "__private" ? privatePage() : state.pages.find(function (x) { return x.id === parts[0]; });
      var bd = pg && pg.boards.find(function (x) { return x.id === parts[1]; });
      if (!bd) return;
      closeModal(); onChoose(pg, bd);
    };
  }

  function bookmarkModal(page, board, bm) {
    var isNew = !bm;
    bm = bm || { title: "", url: "", image: "", tags: [], note: "", fav: false, pin: false, readLater: false, due: "", priority: "normal" };
    openModal("<h2>" + esc(isNew ? t("addBookmark") : t("edit")) + "</h2>" +
      "<label>" + esc(t("title")) + '</label><input type="text" id="m-title" value="' + esc(bm.title) + '">' +
      "<label>" + esc(t("url")) + '</label><input type="url" id="m-url" value="' + esc(bm.url) + '" placeholder="https://example.com">' +
      "<label>" + esc(t("tag")) + '</label><input type="text" id="m-tags" value="' + esc((bm.tags || []).join(", ")) + '" placeholder="' + esc(t("tagsHint")) + '">' +
      "<label>" + esc(t("note")) + '</label><textarea id="m-note" rows="2" placeholder="' + esc(t("noteHint")) + '">' + esc(bm.note || "") + "</textarea>" +
      '<div class="set-row"><span class="lbl">' + icon("star") + esc(t("favorite")) + '</span><input type="checkbox" id="m-fav"' + (bm.fav ? " checked" : "") + "></div>" +
      '<div class="set-row"><span class="lbl">' + icon("book") + esc(t("readLater")) + '</span><input type="checkbox" id="m-rl"' + (bm.readLater ? " checked" : "") + "></div>" +
      (isPrivatePage(page) ? "" :
        '<div class="set-row"><span class="lbl">' + icon("pin") + esc(t("pin")) + '</span><input type="checkbox" id="m-pin"' + (bm.pin ? " checked" : "") + "></div>") +
      '<div class="modal-actions"><button class="btn" id="m-cancel">' + esc(t("cancel")) + '</button>' +
      '<button class="btn primary" id="m-save">' + esc(t("save")) + "</button></div>");
    $("m-url").focus();
    $("m-cancel").onclick = closeModal;
    $("m-save").onclick = function () {
      var url = MSBM.normalizeUrl($("m-url").value);
      if (!url || url === "https://") return;
      if (isNew) {
        var dup = MSBM.findDuplicate(isPrivatePage(page) ? { pages: [page] } : state, url);
        if (dup && !window.confirm(t("duplicate") + " “" + dup.board.name + "”. " + t("save") + "?")) return;
      }
      var data = {
        title: $("m-title").value.trim() || MSBM.hostOf(url), url: url, kind: "link",
        tags: $("m-tags").value.split(",").map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean),
        note: $("m-note").value.trim(), fav: $("m-fav").checked, readLater: $("m-rl").checked,
        pin: isPrivatePage(page) ? false : $("m-pin").checked
      };
      if (isNew) { board.bookmarks.push(MSBM.makeBookmark(data)); jumpToBoardEnd(page, board); }
      else Object.assign(bm, data);
      if (!isPrivatePage(page)) state.settings.lastBoard = { pageId: page.id, boardId: board.id };
      closeModal(); persist(page); render(); toast(t("saved"));
    };
  }
  function noteModal(page, board, bm, kind) {
    var isNew = !bm;
    kind = kind || (bm && bm.kind) || "note";
    bm = bm || { title: "", text: "", items: [], due: "", priority: "normal", tags: [] };
    var itemsText = (bm.items || []).map(function (i) { return (i.done ? "[x] " : "") + i.text; }).join("\n");
    openModal("<h2>" + icon(kind === "todo" ? "checklist" : "note") +
      esc(isNew ? (kind === "todo" ? t("addTodo") : t("addNote")) : t("edit")) + "</h2>" +
      "<label>" + esc(t("title")) + '</label><input type="text" id="m-title" value="' + esc(bm.title) + '">' +
      "<label>" + esc(t("note")) + '</label><textarea id="m-text" rows="3">' + esc(bm.text || "") + "</textarea>" +
      (kind === "todo"
        ? "<label>" + esc(t("todoCard")) + ' (one per line, [x] = done)</label><textarea id="m-items" rows="5">' + esc(itemsText) + "</textarea>"
        : "") +
      "<label>" + esc(t("dueDate")) + '</label><input type="date" id="m-due" value="' + esc(bm.due || "") + '">' +
      "<label>" + esc(t("priority")) + '</label><select id="m-prio">' +
        ["low","normal","high"].map(function (p) {
          return '<option value="' + p + '"' + (bm.priority === p ? " selected" : "") + ">" + esc(t(p)) + "</option>";
        }).join("") + "</select>" +
      '<div class="modal-actions"><button class="btn" id="m-cancel">' + esc(t("cancel")) + '</button>' +
      '<button class="btn primary" id="m-save">' + esc(t("save")) + "</button></div>");
    $("m-title").focus();
    $("m-cancel").onclick = closeModal;
    $("m-save").onclick = function () {
      var title = $("m-title").value.trim(); if (!title) return;
      var data = {
        title: title, kind: kind, text: $("m-text").value.trim(),
        due: $("m-due").value, priority: $("m-prio").value, url: bm.url || ""
      };
      if (kind === "todo") {
        data.items = $("m-items").value.split("\n").map(function (line) {
          line = line.trim();
          var done = /^\[x\]\s*/i.test(line);
          return { text: line.replace(/^\[x\]\s*/i, ""), done: done };
        }).filter(function (i) { return i.text; });
      }
      if (isNew) { board.bookmarks.push(MSBM.makeBookmark(data)); jumpToBoardEnd(page, board); }
      else Object.assign(bm, data);
      closeModal(); persist(page); render(); toast(t("saved"));
    };
  }
  function boardModal(page, board) {
    var isNew = !board;
    board = board || { name: "", icon: "bookmark", color: MSBM.pastelFor(page.boards.length) };
    var chosenColor = board.color, chosenIcon = BOARD_ICONS.indexOf(board.icon) >= 0 ? board.icon : "bookmark";
    openModal("<h2>" + esc(isNew ? t("addBoard") : t("edit")) + "</h2>" +
      "<label>" + esc(t("name")) + '</label><input type="text" id="m-name" value="' + esc(board.name) + '">' +
      "<label>" + esc(t("boardColor")) + '</label><div class="swatches" id="m-swatches">' +
        MSBM.PASTELS.map(function (c) {
          return '<button type="button" class="swatch' + (c === chosenColor ? " on" : "") + '" data-color="' + c + '" style="background:' + c + '"></button>';
        }).join("") + "</div>" +
      "<label>" + esc(t("boardIcon")) + '</label><div class="icon-pick" id="m-icons">' +
        BOARD_ICONS.map(function (name) {
          return '<button type="button" data-icon="' + name + '" class="' + (name === chosenIcon ? "on" : "") + '">' + icon(name) + "</button>";
        }).join("") + "</div>" +
      '<div class="modal-actions"><button class="btn" id="m-cancel">' + esc(t("cancel")) + '</button>' +
      '<button class="btn primary" id="m-save">' + esc(t("save")) + "</button></div>");
    $("m-name").focus();
    $("m-swatches").querySelectorAll(".swatch").forEach(function (btn) {
      btn.onclick = function () {
        chosenColor = btn.dataset.color;
        $("m-swatches").querySelectorAll(".swatch").forEach(function (b) { b.classList.toggle("on", b === btn); });
      };
    });
    $("m-icons").querySelectorAll("button").forEach(function (btn) {
      btn.onclick = function () {
        chosenIcon = btn.dataset.icon;
        $("m-icons").querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === btn); });
      };
    });
    $("m-cancel").onclick = closeModal;
    $("m-save").onclick = function () {
      var name = $("m-name").value.trim(); if (!name) return;
      if (isNew) page.boards.push({ id: MSBM.uid(), name: name, icon: chosenIcon, color: chosenColor, bookmarks: [] });
      else { board.name = name; board.icon = chosenIcon; board.color = chosenColor; }
      closeModal(); persist(page); render();
    };
  }
  function deleteBookmark(page, board, bm, silent) {
    var idx = board.bookmarks.findIndex(function (b) { return b.id === bm.id; });
    if (idx < 0) return;
    board.bookmarks.splice(idx, 1);
    if (isPrivatePage(page)) {
      lastDeleted = { bm: bm, private: true, boardId: board.id, index: idx };
      if (!silent) { saveVault(); render(); toast(t("deleted"), t("undo"), undoDelete); }
      return;
    }
    lastDeleted = { bm: bm, pageId: page.id, boardId: board.id, index: idx };
    state.trash.unshift({ bm: bm, pageId: page.id, boardId: board.id, deletedAt: Date.now() });
    state.trash = state.trash.slice(0, 100);
    if (!silent) { save(); render(); toast(t("deleted") + ": " + bm.title, t("undo"), undoDelete); }
  }
  function undoDelete() {
    if (!lastDeleted) return;
    if (lastDeleted.private) {
      if (vaultUnlocked()) {
        var pboard = vaultData.boards.find(function (b) { return b.id === lastDeleted.boardId; });
        if (pboard) pboard.bookmarks.splice(Math.min(lastDeleted.index, pboard.bookmarks.length), 0, lastDeleted.bm);
        saveVault();
      }
      lastDeleted = null; render(); return;
    }
    var page = state.pages.find(function (p) { return p.id === lastDeleted.pageId; });
    var board = page && page.boards.find(function (b) { return b.id === lastDeleted.boardId; });
    if (board) board.bookmarks.splice(Math.min(lastDeleted.index, board.bookmarks.length), 0, lastDeleted.bm);
    state.trash = state.trash.filter(function (x) { return x.bm.id !== lastDeleted.bm.id; });
    lastDeleted = null; save(); render();
  }
  function moveToPrivate(page, board, bm) {
    if (!vaultExists()) { view = "private"; render(); toast(t("setupVaultFirst")); return; }
    if (!vaultUnlocked()) { view = "private"; render(); toast(t("unlockFirst")); return; }
    var idx = board.bookmarks.indexOf(bm);
    if (idx < 0) return;
    board.bookmarks.splice(idx, 1);
    bm.pin = false;
    if (!vaultData.boards.length) {
      vaultData.boards.push({ id: MSBM.uid(), name: t("privateTitle"), icon: "shield", color: "#e4dcff", bookmarks: [] });
    }
    vaultData.boards[0].bookmarks.unshift(bm);
    save(); saveVault(); render(); toast(t("movedToPrivate"));
  }
  function bookmarkMenu(e, page, board, bm) {
    var priv = isPrivatePage(page);
    var isLink = !bm.kind || bm.kind === "link";
    var items = [
      isLink ? { icon: "external", label: t("open"), fn: function () { markOpened(bm); persist(page); window.location.href = bm.url; } } : null,
      isLink ? { icon: "incognito", label: t("incognito"), fn: function () {
          if (typeof chrome !== "undefined" && chrome.windows) chrome.windows.create({ url: bm.url, incognito: true });
          else toast("Incognito needs the extension context");
        } } : null,
      { icon: "star", label: t("favorite"), fn: function () { bm.fav = !bm.fav; persist(page); render(); } },
      isLink ? { icon: "book", label: t("readLater"), fn: function () { bm.readLater = !bm.readLater; persist(page); render(); } } : null,
      priv || !isLink ? null :
        { icon: "pin", label: (bm.pin ? t("unpin") : t("pin")), fn: function () { bm.pin = !bm.pin; save(); render(); } },
      priv
        ? { icon: "unlock", label: t("moveOutPrivate"), fn: function () {
            chooseBoardModal(function (pg, bd) {
              var idx = board.bookmarks.indexOf(bm);
              if (idx >= 0) board.bookmarks.splice(idx, 1);
              bd.bookmarks.unshift(bm);
              save(); saveVault(); render(); toast(t("movedOut"));
            }, false);
          } }
        : { icon: "lock", label: t("moveToPrivate"), fn: function () { moveToPrivate(page, board, bm); } },
      { icon: "layers", label: t("moveSelected"), fn: function () {
          chooseBoardModal(function (pg, bd) {
            var idx = board.bookmarks.indexOf(bm);
            if (idx >= 0) board.bookmarks.splice(idx, 1);
            if (isPrivatePage(pg)) bm.pin = false;
            bd.bookmarks.unshift(bm);
            save(); if (vaultUnlocked()) saveVault(); render(); toast(t("saved"));
          }, vaultUnlocked());
        } },
      isLink ? { icon: "copy", label: t("copyLink"), fn: function () { navigator.clipboard.writeText(bm.url); toast(t("copied")); } } : null,
      { icon: "edit", label: t("edit"), fn: function () {
          if (isLink) bookmarkModal(page, board, bm); else noteModal(page, board, bm);
        } },
      { icon: "trash", danger: true, label: t("del"), fn: function () { deleteBookmark(page, board, bm); } }
    ];
    showMenu(e.clientX, e.clientY, items);
  }
  function boardMenu(e, page, board) {
    var priv = isPrivatePage(page);
    var items = [
      { icon: "plus", label: t("addBookmark"), fn: function () { bookmarkModal(page, board, null); } },
      { icon: "note", label: t("addNote"), fn: function () { noteModal(page, board, null, "note"); } },
      { icon: "checklist", label: t("addTodo"), fn: function () { noteModal(page, board, null, "todo"); } },
      { icon: "external", label: t("openAll"), fn: function () { openAll(board, page); } },
      { icon: "checklist", label: t("restoreSession"), fn: function () { openAll(board, page); } },
      priv ? null : { icon: "share", label: t("shareCode"), fn: function () {
          navigator.clipboard.writeText(MSBM.encodeShareCode(board)); toast(t("copied") + " · " + t("shareCode"));
        } },
      { icon: "edit", label: t("edit"), fn: function () { boardModal(page, board); } },
      { icon: "trash", danger: true, label: t("del"), fn: function () {
          confirmModal(t("confirmDelete") + " “" + board.name + "”?", function () {
            if (priv) {
              vaultData.boards = vaultData.boards.filter(function (b) { return b.id !== board.id; });
              saveVault(); render(); return;
            }
            board.bookmarks.forEach(function (bm) {
              state.trash.unshift({ bm: bm, pageId: page.id, boardId: board.id, deletedAt: Date.now() });
            });
            page.boards = page.boards.filter(function (b) { return b.id !== board.id; });
            save(); render();
          });
        } }
    ];
    showMenu(e.clientX, e.clientY, items);
  }
  function pageMenu(e, page) {
    showMenu(e.clientX, e.clientY, [
      { icon: "edit", label: t("edit"), fn: function () {
          promptModal(t("edit"), page.name, function (name) { page.name = name; save(); render(); });
        } },
      { icon: "plus", label: t("addBoard"), fn: function () { view = "home"; state.activePageId = page.id; boardModal(page, null); } },
      { icon: "trash", danger: true, label: t("del"), fn: function () {
          if (state.pages.length <= 1) { toast("Keep at least one page"); return; }
          confirmModal(t("confirmDelete") + " “" + page.name + "”?", function () {
            state.pages = state.pages.filter(function (p) { return p.id !== page.id; });
            if (state.activePageId === page.id) state.activePageId = state.pages[0].id;
            save(); render();
          });
        } }
    ]);
  }
  function trashModal() {
    var rows = state.trash.map(function (item, i) {
      return '<div class="trash-item"><span class="t">' + esc(item.bm.title) + '</span>' +
        '<button class="btn" data-restore="' + i + '">' + esc(t("restore")) + "</button></div>";
    }).join("");
    openModal("<h2>" + icon("trash") + esc(t("trash")) + "</h2>" + (rows || "<p>" + esc(t("noResults")) + "</p>") +
      '<div class="modal-actions"><button class="btn danger" id="m-empty">' + esc(t("emptyTrash")) + '</button>' +
      '<button class="btn" id="m-close">' + esc(t("close")) + "</button></div>");
    $("m-close").onclick = closeModal;
    $("m-empty").onclick = function () { state.trash = []; save(); render(); closeModal(); };
    document.querySelectorAll("[data-restore]").forEach(function (btn) {
      btn.onclick = function () {
        var item = state.trash.splice(Number(btn.dataset.restore), 1)[0];
        var page = state.pages.find(function (p) { return p.id === item.pageId; }) || activePage();
        var board = page.boards.find(function (b) { return b.id === item.boardId; });
        if (!board) { board = { id: MSBM.uid(), name: "Restored", icon: "bookmark", color: "#c9f2dd", bookmarks: [] }; page.boards.push(board); }
        board.bookmarks.push(item.bm);
        save(); render(); trashModal();
      };
    });
  }

  /* ---------- packs / share / duplicates / shortcuts ---------- */
  function packsModal() {
    openModal("<h2>" + icon("layers") + esc(t("starterPacks")) + "</h2><p>" + esc(t("addBoard")) + " — " + esc(activePage().name) + "</p>" +
      '<div class="btn-wrap">' + (window.MSBM_PACKS || []).map(function (pack, i) {
        return '<button class="btn" data-pack="' + i + '">' + esc(pack.name) + " (" + pack.bookmarks.length + ")</button>";
      }).join("") + '</div><div class="modal-actions"><button class="btn" id="m-close">' + esc(t("close")) + "</button></div>");
    $("m-close").onclick = closeModal;
    document.querySelectorAll("[data-pack]").forEach(function (btn) {
      btn.onclick = function () {
        var pack = window.MSBM_PACKS[Number(btn.dataset.pack)];
        var targetPage = view === "private" && vaultUnlocked() ? privatePage() : activePage();
        if (view === "private" && !vaultUnlocked()) { toast(t("unlockFirst")); return; }
        targetPage.boards.push({
          id: MSBM.uid(), name: pack.name, icon: pack.icon, color: pack.color,
          bookmarks: pack.bookmarks.map(function (item) { return MSBM.makeBookmark(item); })
        });
        persist(targetPage); closeModal(); render(); toast(t("saved") + ": " + pack.name);
      };
    });
  }
  function shareModal() {
    var options = [];
    state.pages.forEach(function (pg) {
      pg.boards.forEach(function (bd) { options.push({ pg: pg, bd: bd }); });
    });
    openModal("<h2>" + icon("share") + esc(t("shareBoard")) + "</h2>" +
      "<label>" + esc(t("chooseBoard")) + '</label><select id="m-share-board">' +
      options.map(function (o, i) { return '<option value="' + i + '">' + esc(o.pg.name) + " / " + esc(o.bd.name) + "</option>"; }).join("") +
      '</select><div class="btn-wrap"><button class="btn primary" id="m-share-copy">' + icon("copy") + esc(t("shareCode")) + "</button>" +
      '<button class="btn" id="m-share-import">' + esc(t("importCode")) + "</button></div>" +
      '<div class="modal-actions"><button class="btn" id="m-close">' + esc(t("close")) + "</button></div>");
    $("m-close").onclick = closeModal;
    $("m-share-copy").onclick = function () {
      var o = options[Number($("m-share-board").value)];
      if (!o) return;
      navigator.clipboard.writeText(MSBM.encodeShareCode(o.bd));
      toast(t("copied") + " · " + t("shareCode"));
    };
    $("m-share-import").onclick = function () {
      promptModal(t("importCode"), "", function (code) {
        try {
          var board = MSBM.decodeShareCode(code);
          board.color = MSBM.pastelFor(activePage().boards.length);
          if (!BOARD_ICONS.includes(board.icon)) board.icon = "share";
          activePage().boards.push(board);
          view = "home"; save(); render(); toast(t("imported") + ": " + board.name);
        } catch (err) { toast("Invalid share code"); }
      });
    };
  }
  function duplicatesModal() {
    var groups = MSBM.findDuplicates(state);
    var html = "<h2>" + icon("copy") + esc(t("duplicates")) + "</h2>";
    if (!groups.length) html += "<p>" + esc(t("noDuplicates")) + "</p>";
    groups.forEach(function (group, gi) {
      html += '<div class="dup-group"><div class="dup-url">' + esc(group.url) + " × " + group.entries.length + "</div>" +
        group.entries.map(function (e) {
          return '<div class="dup-item"><span class="t">' + esc(e.bm.title) + " · " + esc(e.page.name) + "/" + esc(e.board.name) + "</span></div>";
        }).join("") +
        '<button class="btn danger-outline" data-clean="' + gi + '">' + esc(t("cleanupKeepFirst")) + "</button></div>";
    });
    html += '<div class="modal-actions"><button class="btn" id="m-close">' + esc(t("close")) + "</button></div>";
    openModal(html);
    $("m-close").onclick = closeModal;
    document.querySelectorAll("[data-clean]").forEach(function (btn) {
      btn.onclick = function () {
        var group = groups[Number(btn.dataset.clean)];
        group.entries.slice(1).forEach(function (e) { deleteBookmark(e.page, e.board, e.bm, true); });
        save(); render(); duplicatesModal(); toast(t("deleted"));
      };
    });
  }
  function shortcutsModal() {
    var rows = [
      ["Ctrl/⌘ + K", t("commandPalette")], ["/", t("smartSearch")],
      ["Alt + B", t("quickSave")], ["Ctrl/⌘ + Shift + Y", t("quickSave")],
      ["Alt + D", t("openDashboard")],
      ["1 – 9", "Open pinned bookmark"], ["Ctrl/⌘ + Z", t("undo")],
      ["?", t("shortcutsHelp")], ["Esc", t("close")]
    ];
    openModal("<h2>" + icon("command") + esc(t("shortcutsHelp")) + "</h2>" +
      rows.map(function (r) {
        return '<div class="shortcut-row"><span>' + esc(r[1]) + '</span><span class="kbd">' + esc(r[0]) + "</span></div>";
      }).join("") +
      '<div class="modal-actions"><button class="btn primary" id="m-close">' + esc(t("close")) + "</button></div>");
    $("m-close").onclick = closeModal;
  }

  /* ---------- backup center ---------- */
  function recordBackup(type) {
    state.settings.lastBackupAt = Date.now();
    state.settings.backupHistory = (state.settings.backupHistory || [])
      .concat([{ at: Date.now(), type: type }]).slice(-12);
    save(); renderChrome();
  }
  function backupFilename() { return "makki-bookmarks-backup-" + stamp() + ".msbm-backup.json"; }
  function makeEncryptedBackup(password) {
    return MSBM_BACKUP.encryptBackup(state, vaultRecord, password);
  }
  function applyRestore(payload, mode) {
    var incoming = MSBM.migrateState(JSON.parse(JSON.stringify(payload.state)));
    if (mode === "replace") {
      var keepDrive = state.settings.driveClientId;
      state = incoming;
      if (!state.settings.driveClientId) state.settings.driveClientId = keepDrive || "";
      if (!state.activePageId && state.pages[0]) state.activePageId = state.pages[0].id;
      view = "home";
      var vaultPromise = payload.vault && MSBM_VAULT.isRecord(payload.vault)
        ? MSBM_STORE.saveVault(payload.vault).then(function () {
            vaultRecord = payload.vault; vaultKey = null; vaultData = null; vaultMeta = null;
            vaultLastIv = payload.vault.iv;
          })
        : MSBM_STORE.removeVault().then(function () {
            vaultRecord = null; vaultKey = null; vaultData = null; vaultMeta = null;
          });
      return save().then(function () { return vaultPromise; }).then(function () { render(); });
    }
    /* merge: normal data merged; vault restored only if none exists */
    var result = MSBM_BACKUP.mergeState(state, incoming, MSBM.uid);
    var p = save();
    if (payload.vault && MSBM_VAULT.isRecord(payload.vault) && !vaultExists()) {
      p = p.then(function () { return MSBM_STORE.saveVault(payload.vault); }).then(function () {
        vaultRecord = payload.vault; vaultLastIv = payload.vault.iv;
      });
    }
    return p.then(function () { render(); return result; });
  }
  function restoreWithPassword(text, password, mode) {
    return MSBM_BACKUP.decryptBackup(text, password).then(function (payload) {
      return applyRestore(payload, mode);
    });
  }
  function backupModal() {
    var s = state.settings;
    var lang = s.lang === "bn" ? "bn-BD" : "en-GB";
    var history = (s.backupHistory || []).slice().reverse().map(function (h) {
      return '<div class="shortcut-row"><span>' + esc(h.type) + '</span><span>' +
        esc(new Date(h.at).toLocaleString(lang)) + "</span></div>";
    }).join("");
    openModal("<h2>" + icon("backup") + esc(t("backupCenter")) + "</h2>" +
      "<p>" + esc(t("lastBackup")) + ": <b>" +
        (s.lastBackupAt ? esc(new Date(s.lastBackupAt).toLocaleString(lang)) : esc(t("never"))) + "</b></p>" +
      "<h3>" + esc(t("backupEncrypted")) + "</h3>" +
      "<p>AES-256 encrypted file. Private Vault stays encrypted inside it — restoring still needs your vault password/PIN.</p>" +
      pwField("b-pass", t("backupPassword"), "new-password") +
      '<div class="btn-wrap"><button class="btn primary" id="b-create">' + icon("download") + esc(t("createBackup")) + "</button>" +
      '<button class="btn" id="b-drive-manual">' + esc(t("driveManual")) + "</button></div>" +
      "<h3>" + esc(t("restoreBackup")) + "</h3>" +
      pwField("b-restore-pass", t("backupPassword"), "current-password") +
      '<div class="set-row"><span class="lbl">' + esc(t("restoreMerge")) + '</span><input type="radio" name="b-mode" value="merge" checked></div>' +
      '<div class="set-row"><span class="lbl">' + esc(t("restoreReplace")) + '</span><input type="radio" name="b-mode" value="replace"></div>' +
      '<div class="btn-wrap"><button class="btn" id="b-restore-file">' + esc(t("restoreBackup")) + " (.msbm-backup.json)</button></div>" +
      '<input type="file" id="b-file" accept=".json" hidden>' +
      "<h3>" + esc(t("driveBackup")) + "</h3><p>" + esc(t("driveManualText")) + "</p>" +
      "<p>" + esc(t("driveSetup")) + "</p>" +
      "<label>" + esc(t("driveClientId")) + '</label><input type="text" id="b-client" value="' + esc(s.driveClientId || "") + '" placeholder="xxxx.apps.googleusercontent.com">' +
      '<p style="font-size:11px;word-break:break-all">Redirect URI: ' +
        esc(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id
          ? "https://" + chrome.runtime.id + ".chromiumapp.org/" : "(available in the installed extension)") + "</p>" +
      '<div class="btn-wrap"><button class="btn" id="b-drive-upload">' + esc(t("driveUpload")) + "</button>" +
      '<button class="btn" id="b-drive-restore">' + esc(t("driveRestore")) + "</button></div>" +
      "<h3>" + esc(t("importExport")) + "</h3>" +
      '<div class="btn-wrap">' +
      '<button class="btn" id="b-export-html">' + esc(t("htmlBackup")) + "</button>" +
      '<button class="btn" id="b-export-json">' + esc(t("exportJson")) + "</button>" +
      '<button class="btn" id="b-export-md">' + esc(t("exportMd")) + "</button>" +
      '<button class="btn" id="b-import-file">' + esc(t("importFile")) + "</button>" +
      '<button class="btn" id="b-import-chrome">' + esc(t("importChrome")) + "</button>" +
      '<button class="btn" id="b-session">' + esc(t("stashTabs")) + "</button></div>" +
      '<input type="file" id="b-import" accept=".json,.html,.htm" hidden>' +
      (history ? "<h3>" + esc(t("lastBackup")) + "</h3>" + history : "") +
      '<div class="vault-error" id="b-error"></div>' +
      '<div class="modal-actions"><button class="btn primary" id="m-close">' + esc(t("close")) + "</button></div>");
    bindPwToggles($("modal"));
    $("m-close").onclick = closeModal;
    var err = function (msg) { $("b-error").textContent = msg; };
    $("b-create").onclick = function () {
      makeEncryptedBackup($("b-pass").value).then(function (text) {
        download(backupFilename(), text, "application/json");
        recordBackup("encrypted-file"); err(""); toast(t("backupDone"));
      }).catch(function (e) { err(e.message); });
    };
    $("b-drive-manual").onclick = function () {
      makeEncryptedBackup($("b-pass").value).then(function (text) {
        download(backupFilename(), text, "application/json");
        recordBackup("google-drive-manual");
        window.open("https://drive.google.com/drive/my-drive", "_blank");
        toast(t("backupDone"));
      }).catch(function (e) { err(e.message); });
    };
    $("b-restore-file").onclick = function () { $("b-file").click(); };
    $("b-file").onchange = function () {
      var file = this.files[0]; if (!file) return;
      var mode = document.querySelector('input[name="b-mode"]:checked').value;
      if (mode === "replace" && !window.confirm(t("restoreReplace") + "?")) return;
      file.text().then(function (text) {
        return restoreWithPassword(text, $("b-restore-pass").value, mode);
      }).then(function () {
        closeModal(); toast(t("restoreDone"));
      }).catch(function () { err("Restore failed — wrong backup password or invalid file."); });
    };
    $("b-client").onchange = function () { s.driveClientId = this.value.trim(); save(); };
    $("b-drive-upload").onclick = function () {
      s.driveClientId = $("b-client").value.trim(); save();
      driveAuth().then(function (token) {
        return makeEncryptedBackup($("b-pass").value).then(function (text) {
          return driveUpload(token, backupFilename(), text);
        });
      }).then(function () {
        recordBackup("google-drive"); err(""); toast(t("backupDone") + " · Google Drive");
      }).catch(function (e) { err(e.message); });
    };
    $("b-drive-restore").onclick = function () {
      s.driveClientId = $("b-client").value.trim(); save();
      var mode = document.querySelector('input[name="b-mode"]:checked').value;
      driveAuth().then(function (token) { return driveLatest(token); })
        .then(function (text) { return restoreWithPassword(text, $("b-restore-pass").value, mode); })
        .then(function () { closeModal(); toast(t("restoreDone") + " · Google Drive"); })
        .catch(function (e) { err(e.message); });
    };
    $("b-export-html").onclick = function () {
      download("makki-bookmarks-" + stamp() + ".html", MSBM.exportHTML(state), "text/html");
      recordBackup("html");
    };
    $("b-export-json").onclick = function () {
      var includePrivate = vaultUnlocked() && window.confirm(t("includePrivateWarn"));
      var text = MSBM.exportJSON(state);
      if (includePrivate) {
        var payload = JSON.parse(text);
        payload.privateBoards = vaultData.boards;
        text = JSON.stringify(payload, null, 2);
      }
      download("makki-bookmarks-" + stamp() + ".json", text, "application/json");
      recordBackup("json");
    };
    $("b-export-md").onclick = function () {
      download("makki-bookmarks-" + stamp() + ".md", MSBM.exportMarkdown(state), "text/markdown");
      recordBackup("markdown");
    };
    $("b-import-file").onclick = function () { $("b-import").click(); };
    $("b-import").onchange = function () {
      var file = this.files[0]; if (!file) return;
      file.text().then(function (text) {
        try {
          if (MSBM_BACKUP.isBackupFile(text)) { err("Encrypted backup — use Restore above with its password."); return; }
          var pages = /\.json$/i.test(file.name) ? MSBM.importJSON(text) : MSBM.importHTML(text);
          pages.forEach(function (pg) {
            pg.boards.forEach(function (bd, bi) { if (!MSBM.PASTELS.includes(bd.color)) bd.color = MSBM.pastelFor(bi); });
          });
          state.pages = state.pages.concat(pages);
          view = "home"; save(); render(); toast(t("imported")); closeModal();
        } catch (e) { err("Import failed: " + e.message); }
      });
    };
    $("b-import-chrome").onclick = importChromeBookmarks;
    $("b-session").onclick = function () { stashTabs(); };
  }
  /* Google Drive via the user's OWN OAuth client (drive.file scope).
     Token stays in memory only. No client ID = no connection, ever. */
  function driveAuth() {
    var clientId = (state.settings.driveClientId || "").trim();
    if (!clientId) return Promise.reject(new Error("Add your Google OAuth Client ID first (see setup text)."));
    if (typeof chrome === "undefined" || !chrome.identity || !chrome.permissions) {
      return Promise.reject(new Error("Direct Drive sync needs the installed extension. Use Download + open Google Drive instead."));
    }
    if (driveToken) return Promise.resolve(driveToken);
    return new Promise(function (resolve, reject) {
      chrome.permissions.request({ permissions: ["identity"] }, function (granted) {
        if (!granted) { reject(new Error("Identity permission was not granted.")); return; }
        var redirect = "https://" + chrome.runtime.id + ".chromiumapp.org/";
        var url = "https://accounts.google.com/o/oauth2/v2/auth?client_id=" + encodeURIComponent(clientId) +
          "&response_type=token&redirect_uri=" + encodeURIComponent(redirect) +
          "&scope=" + encodeURIComponent("https://www.googleapis.com/auth/drive.file");
        chrome.identity.launchWebAuthFlow({ url: url, interactive: true }, function (responseUrl) {
          if (chrome.runtime.lastError || !responseUrl) {
            reject(new Error("Google sign-in cancelled or failed. Check Client ID + redirect URI."));
            return;
          }
          var match = /access_token=([^&]+)/.exec(responseUrl);
          if (!match) { reject(new Error("No access token returned by Google.")); return; }
          driveToken = decodeURIComponent(match[1]);
          resolve(driveToken);
        });
      });
    });
  }
  function driveUpload(token, filename, text) {
    var boundary = "msbm" + Date.now();
    var body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
      JSON.stringify({ name: filename, mimeType: "application/json" }) +
      "\r\n--" + boundary + "\r\nContent-Type: application/json\r\n\r\n" + text +
      "\r\n--" + boundary + "--";
    return fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "multipart/related; boundary=" + boundary },
      body: body
    }).then(function (r) {
      if (!r.ok) throw new Error("Drive upload failed (" + r.status + ")");
      return r.json();
    });
  }
  function driveLatest(token) {
    var q = encodeURIComponent("name contains 'makki-bookmarks-backup' and trashed=false");
    return fetch("https://www.googleapis.com/drive/v3/files?q=" + q +
        "&orderBy=createdTime desc&pageSize=1&fields=files(id,name,createdTime)", {
      headers: { Authorization: "Bearer " + token }
    }).then(function (r) {
      if (!r.ok) throw new Error("Drive list failed (" + r.status + ")");
      return r.json();
    }).then(function (data) {
      if (!data.files || !data.files.length) throw new Error("No Makki backup found in Drive (drive.file scope).");
      return fetch("https://www.googleapis.com/drive/v3/files/" + data.files[0].id + "?alt=media", {
        headers: { Authorization: "Bearer " + token }
      });
    }).then(function (r) {
      if (!r.ok) throw new Error("Drive download failed (" + r.status + ")");
      return r.text();
    });
  }
  function importChromeBookmarks() {
    if (typeof chrome === "undefined" || !chrome.bookmarks) { toast("Chrome bookmarks import needs the extension"); return; }
    chrome.bookmarks.getTree(function (tree) {
      var boards = [];
      function walk(node, boardName) {
        var links = (node.children || []).filter(function (c) { return c.url; });
        if (links.length) {
          boards.push({
            id: MSBM.uid(), name: boardName || node.title || "Chrome", icon: "bookmark",
            color: MSBM.pastelFor(boards.length),
            bookmarks: links.map(function (c) { return MSBM.makeBookmark({ title: c.title, url: c.url }); })
          });
        }
        (node.children || []).filter(function (c) { return !c.url; }).forEach(function (folder) { walk(folder, folder.title); });
      }
      tree.forEach(function (root) { walk(root, "Chrome"); });
      if (!boards.length) { toast("No Chrome bookmarks found"); return; }
      var page = { id: MSBM.uid(), name: "Chrome Import", color: "#7dd3c8", boards: boards };
      state.pages.push(page); state.activePageId = page.id; view = "home";
      save(); render(); closeModal(); toast(t("imported"));
    });
  }
  function stashTabs() {
    if (typeof chrome === "undefined" || !chrome.tabs) { toast("Tab stash needs the extension"); return; }
    chrome.tabs.query({ currentWindow: true }, function (tabs) {
      var links = tabs.filter(function (tab) { return /^https?:/.test(tab.url || ""); });
      if (!links.length) { toast("No web tabs to save"); return; }
      var board = {
        id: MSBM.uid(), icon: "layers", color: MSBM.pastelFor(activePage().boards.length),
        name: "Session " + new Date().toLocaleDateString() + " " +
          new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        bookmarks: links.map(function (tab) { return MSBM.makeBookmark({ title: tab.title, url: tab.url }); })
      };
      activePage().boards.unshift(board);
      view = "home"; save(); render(); closeModal(); toast(t("saved") + ": " + board.name);
    });
  }

  /* ---------- settings / PIN management ---------- */
  function changePasswordModal() {
    openModal("<h2>" + icon("lock") + esc(t("changePassword")) + "</h2>" +
      pwField("m-cur", t("currentPassword"), "current-password") +
      pwField("m-new", t("newPassword"), "new-password") +
      pwField("m-new2", t("confirmPassword"), "new-password") +
      '<div class="vault-error" id="m-error"></div>' +
      '<div class="modal-actions"><button class="btn" id="m-cancel">' + esc(t("cancel")) + "</button>" +
      '<button class="btn primary" id="m-change">' + esc(t("save")) + "</button></div>");
    bindPwToggles($("modal"));
    $("m-cur").focus();
    $("m-cancel").onclick = closeModal;
    $("m-change").onclick = function () {
      var cur = $("m-cur").value, next = $("m-new").value, next2 = $("m-new2").value, err = $("m-error");
      if (next.length < 6) { err.textContent = t("passwordTooShort"); return; }
      if (next !== next2) { err.textContent = t("passwordsNoMatch"); return; }
      err.textContent = ""; $("m-change").disabled = true; $("m-change").textContent = t("vaultBusy");
      MSBM_VAULT.changePassword(vaultRecord, cur, next).then(function (changed) {
        vaultRecord = changed.record; vaultLastIv = changed.record.iv;
        if (vaultUnlocked()) { vaultKey = changed.key; vaultMeta = changed.meta; vaultData = changed.data; armAutoLock(); }
        return MSBM_STORE.saveVault(changed.record);
      }).then(function () { closeModal(); render(); toast(t("passwordChanged")); })
        .catch(function () {
          setTimeout(function () {
            err.textContent = t("wrongPassword");
            $("m-change").disabled = false; $("m-change").textContent = t("save");
          }, 600);
        });
    };
  }
  function pinModal() {
    var has = MSBM_VAULT.hasPin(vaultRecord);
    openModal("<h2>" + icon("lock") + esc(t("pinTitle")) + "</h2><p>" + esc(t("pinHint")) + "</p>" +
      '<div class="vault-warn">' + icon("eye") + "<span>" + esc(t("pinWarn")) + "</span></div>" +
      pwField("m-vault-pass", t("currentPassword"), "current-password") +
      '<div class="pw-field"><label for="m-pin">' + esc(has ? t("changePin") : t("setPin")) + '</label>' +
      '<input type="password" id="m-pin" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"></div>' +
      '<div class="pw-field"><label for="m-pin2">' + esc(t("confirmPin")) + '</label>' +
      '<input type="password" id="m-pin2" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"></div>' +
      '<div class="vault-error" id="m-error"></div>' +
      '<div class="modal-actions">' +
      (has ? '<button class="btn danger-outline" id="m-pin-remove">' + esc(t("removePin")) + "</button>" : "") +
      '<button class="btn" id="m-cancel">' + esc(t("cancel")) + "</button>" +
      '<button class="btn primary" id="m-pin-save">' + esc(t("save")) + "</button></div>");
    bindPwToggles($("modal"));
    $("m-vault-pass").focus();
    $("m-cancel").onclick = closeModal;
    var verify = function () {
      return MSBM_VAULT.unlock(vaultRecord, $("m-vault-pass").value);
    };
    $("m-pin-save").onclick = function () {
      var pin = $("m-pin").value.trim(), pin2 = $("m-pin2").value.trim(), err = $("m-error");
      if (!MSBM_VAULT.validPin(pin)) { err.textContent = t("pinInvalid"); return; }
      if (pin !== pin2) { err.textContent = t("pinNoMatch"); return; }
      err.textContent = t("vaultBusy");
      verify().then(function (unlocked) {
        var record = unlocked.upgraded ? unlocked.record : vaultRecord;
        return MSBM_VAULT.setPin(record, unlocked.key, unlocked.data, pin).then(function (result) {
          vaultRecord = result.record; vaultLastIv = result.record.iv;
          if (vaultUnlocked()) { vaultKey = unlocked.key; vaultMeta = result.meta; vaultData = unlocked.data; }
          return MSBM_STORE.saveVault(result.record);
        });
      }).then(function () { closeModal(); render(); toast(t("pinSet")); })
        .catch(function () { err.textContent = t("wrongPassword"); });
    };
    if (has) $("m-pin-remove").onclick = function () {
      var err = $("m-error");
      err.textContent = t("vaultBusy");
      verify().then(function (unlocked) {
        return MSBM_VAULT.removePin(vaultRecord, unlocked.key, unlocked.data).then(function (result) {
          vaultRecord = result.record; vaultLastIv = result.record.iv;
          if (vaultUnlocked()) { vaultMeta = result.meta; }
          return MSBM_STORE.saveVault(result.record);
        });
      }).then(function () { closeModal(); render(); toast(t("pinRemoved")); })
        .catch(function () { err.textContent = t("wrongPassword"); });
    };
  }
  function settingsModal() {
    var s = state.settings;
    openModal("<h2>" + icon("gear") + esc(t("settings")) + "</h2>" +
      '<div class="set-row"><span class="lbl">' + esc(t("yourName")) + '</span><input type="text" id="s-name" value="' + esc(s.name || "") + '"></div>' +
      '<div class="set-row"><span class="lbl">' + esc(t("theme")) + '</span><select id="s-theme">' +
        '<option value="plum"' + (s.theme !== "light" ? " selected" : "") + ">" + esc(t("plum")) + "</option>" +
        '<option value="light"' + (s.theme === "light" ? " selected" : "") + ">" + esc(t("light")) + "</option></select></div>" +
      '<div class="set-row"><span class="lbl">' + esc(t("language")) + '</span><select id="s-lang">' +
        '<option value="en"' + (s.lang === "en" ? " selected" : "") + ">English</option>" +
        '<option value="bn"' + (s.lang === "bn" ? " selected" : "") + ">বাংলা</option></select></div>" +
      '<div class="set-row"><span class="lbl">' + esc(t("density")) + '</span><select id="s-density">' +
        [2,3].map(function (n) { return '<option value="' + n + '"' + (s.density === n ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select></div>" +
      '<div class="set-row"><span class="lbl">' + icon("grid") + esc(t("viewMode")) + '</span><select id="s-view">' +
        '<option value="list"' + (s.view !== "visual" ? " selected" : "") + ">" + esc(t("listView")) + "</option>" +
        '<option value="visual"' + (s.view === "visual" ? " selected" : "") + ">" + esc(t("visualView")) + "</option></select></div>" +
      '<div class="set-row"><span class="lbl">' + icon("layers") + esc(t("itemsPerBoard")) + '</span><select id="s-pagesize">' +
        [10, 15, 25].map(function (n) {
          return '<option value="' + n + '"' + (boardPageSize() === n ? " selected" : "") + ">" + n + "</option>";
        }).join("") +
        '<option value="0"' + (boardPageSize() === 0 ? " selected" : "") + ">" + esc(t("allItems")) + "</option></select></div>" +
      "<label>" + esc(t("wallpaper")) + '</label><input type="url" id="s-wall" value="' + esc(s.wallpaper || "") + '" placeholder="https://…">' +
      '<div class="set-row"><span class="lbl">' + esc(t("dim")) + '</span><input type="range" id="s-dim" min="0" max="80" value="' + (s.wallDim || 0) + '"></div>' +
      '<div class="set-row"><span class="lbl">' + esc(t("blur")) + '</span><input type="range" id="s-blur" min="0" max="20" value="' + (s.wallBlur || 0) + '"></div>' +
      "<h3>" + esc(t("privateTitle")) + "</h3>" +
      '<div class="set-row"><span class="lbl">' + icon(vaultUnlocked() ? "unlock" : "lock") +
        esc(vaultUnlocked() ? t("vaultUnlocked") : t("vaultLocked")) +
        (MSBM_VAULT.hasPin(vaultRecord) ? " · PIN ✓" : "") + "</span>" +
        (vaultUnlocked() ? '<button class="btn" id="s-lock-now">' + esc(t("lockNow")) + "</button>" : "") + "</div>" +
      '<div class="set-row"><span class="lbl">' + esc(t("autoLock")) + '</span><select id="s-autolock">' +
        [1,5,15,30].map(function (n) {
          return '<option value="' + n + '"' + (Number(s.autoLockMin) === n ? " selected" : "") + ">" + n + " " + esc(t("minutes")) + "</option>";
        }).join("") +
        '<option value="0"' + (Number(s.autoLockMin) === 0 ? " selected" : "") + ">" + esc(t("autoLockNever")) + "</option></select></div>" +
      '<div class="btn-wrap">' +
        '<button class="btn" id="s-pin">' + icon("lock") + esc(MSBM_VAULT.hasPin(vaultRecord) ? t("changePin") : t("setPin")) + "</button>" +
        '<button class="btn" id="s-change-pass">' + icon("lock") + esc(t("changePassword")) + "</button>" +
        '<button class="btn danger-outline" id="s-reset-vault">' + icon("trash") + esc(t("resetVault")) + "</button>" +
      "</div>" +
      "<h3>" + esc(t("backupCenter")) + "</h3>" +
      '<div class="btn-wrap"><button class="btn primary" id="s-backup">' + icon("backup") + esc(t("backupCenter")) + "</button>" +
      '<button class="btn" id="s-shortcuts">' + icon("command") + esc(t("shortcutsHelp")) + "</button></div>" +
      '<div class="about-credit"><img src="icons/icon128.png" width="72" height="72" alt="">' +
      "<h2 style='margin:10px 0 4px;justify-content:center'>Makki Smart Bookmark Manager</h2>" +
      "<div>Created by <a href=\"https://mdomarmakki.com\" target=\"_blank\" rel=\"noopener\"><strong>MD Omar Makki</strong></a></div>" +
      "<div>Maintained by <a href=\"https://techmakki.com\" target=\"_blank\" rel=\"noopener\"><strong>Tech Makki</strong></a></div>" +
      "<p style='font-size:12.5px'>Free &amp; open source (AGPL-3.0). No account. No tracking. Your bookmarks never leave this device unless you export a backup yourself.</p></div>" +
      '<div class="modal-actions"><button class="btn primary" id="m-close">' + esc(t("close")) + "</button></div>");
    function bind(id, key, parse) {
      $(id).onchange = function () { s[key] = parse ? parse(this.value) : this.value; save(); render(); };
    }
    bind("s-theme", "theme"); bind("s-density", "density", Number); bind("s-view", "view");
    $("s-pagesize").onchange = function () {
      s.boardPageSize = MSBM.normalizePageSize(this.value);
      resetBoardPages(); save(); render();
    };
    bind("s-wall", "wallpaper"); bind("s-dim", "wallDim", Number); bind("s-blur", "wallBlur", Number);
    $("s-name").onchange = function () { s.name = this.value.trim(); save(); renderChrome(); };
    $("s-lang").onchange = function () { s.lang = this.value; save(); render(); settingsModal(); };
    $("m-close").onclick = closeModal;
    $("s-autolock").onchange = function () { s.autoLockMin = Number(this.value); save(); armAutoLock(); };
    if ($("s-lock-now")) $("s-lock-now").onclick = function () { closeModal(); lockVault(false); };
    $("s-backup").onclick = backupModal;
    $("s-shortcuts").onclick = shortcutsModal;
    $("s-pin").onclick = function () {
      if (!vaultExists()) { closeModal(); view = "private"; render(); toast(t("setupVaultFirst")); return; }
      pinModal();
    };
    $("s-change-pass").onclick = function () {
      if (!vaultExists()) { closeModal(); view = "private"; render(); toast(t("setupVaultFirst")); return; }
      changePasswordModal();
    };
    $("s-reset-vault").onclick = function () {
      if (!vaultExists()) { toast(t("setupVaultFirst")); return; }
      resetVaultModal();
    };
  }

  /* Open/focus the dashboard tab (used by command palette; popup, side panel,
     context menu and Alt+D live in their own contexts). */
  function openDashboardTab() {
    if (typeof chrome !== "undefined" && chrome.tabs && chrome.runtime && chrome.runtime.getURL) {
      var url = chrome.runtime.getURL("newtab.html");
      chrome.tabs.query({}, function (tabs) {
        var existing = (tabs || []).find(function (tab) {
          return tab.url && tab.url.indexOf(url) === 0 && tab.id != null;
        });
        if (existing) {
          chrome.tabs.update(existing.id, { active: true });
          if (existing.windowId != null && chrome.windows) {
            chrome.windows.update(existing.windowId, { focused: true });
          }
        } else chrome.tabs.create({ url: url });
      });
    } else {
      window.open("newtab.html", "_blank");
    }
  }

  /* ---------- command palette ---------- */
  var paletteItems = [], paletteIndex = 0;
  function paletteActions() {
    return [
      { label: t("openDashboard"), hint: "Alt+D", icon: "grid", fn: openDashboardTab },
      { label: t("addBookmark"), hint: t("home"), icon: "plus", fn: function () { $("btn-add").click(); } },
      { label: t("addNote"), hint: activePage().name, icon: "note", fn: function () { noteModal(activePage(), ensureBoard(activePage()), null, "note"); } },
      { label: t("addTodo"), hint: activePage().name, icon: "checklist", fn: function () { noteModal(activePage(), ensureBoard(activePage()), null, "todo"); } },
      { label: t("addBoard"), hint: activePage().name, icon: "layers", fn: function () { boardModal(activePage(), null); } },
      { label: t("newPage"), hint: t("pages"), icon: "plus", fn: addPage },
      { label: t("privateTitle"), hint: vaultUnlocked() ? t("vaultUnlocked") : t("vaultLocked"), icon: "lock",
        fn: function () { view = "private"; render(); } },
      { label: t("backupCenter"), hint: t("lastBackup") + ": " + (state.settings.lastBackupAt ? new Date(state.settings.lastBackupAt).toLocaleDateString() : t("never")),
        icon: "backup", fn: backupModal },
      { label: t("stashTabs"), hint: t("quickSave"), icon: "layers", fn: stashTabs },
      { label: t("duplicates"), hint: t("library"), icon: "copy", fn: duplicatesModal },
      { label: t("starterPacks"), hint: t("features"), icon: "layers", fn: packsModal },
      { label: t("shareBoard"), hint: t("features"), icon: "share", fn: shareModal },
      { label: t("favorites"), hint: t("features"), icon: "star", fn: function () { view = "favorites"; render(); } },
      { label: t("readLater"), hint: t("features"), icon: "book", fn: function () { view = "readlater"; render(); } },
      { label: t("settings"), hint: "", icon: "gear", fn: settingsModal },
      { label: t("shortcutsHelp"), hint: "?", icon: "command", fn: shortcutsModal }
    ];
  }
  function ensureBoard(page) {
    if (!page.boards.length) {
      page.boards.push({ id: MSBM.uid(), name: "Bookmarks", icon: "bookmark", color: MSBM.pastelFor(0), bookmarks: [] });
    }
    return page.boards[0];
  }
  function openPalette() {
    $("palette-backdrop").hidden = false;
    $("palette-input").value = "";
    renderPalette("");
    setTimeout(function () { $("palette-input").focus(); }, 30);
  }
  function closePalette() { $("palette-backdrop").hidden = true; }
  function renderPalette(query) {
    var q = query.trim().toLowerCase();
    var actions = paletteActions().filter(function (a) { return !q || a.label.toLowerCase().indexOf(q) >= 0; })
      .map(function (a) { return { kind: "action", label: a.label, hint: a.hint, icon: a.icon, fn: a.fn }; });
    var searchState = view === "private" && vaultUnlocked() ? { pages: [privatePage()] } : state;
    var links = (q ? MSBM.searchBookmarks(searchState, q, "all", false) : MSBM.recentlyAdded(searchState, 8))
      .filter(function (e) { return !e.bm.kind || e.bm.kind === "link"; })
      .slice(0, 9)
      .map(function (e) {
        return { kind: "link", label: e.bm.title, hint: MSBM.hostOf(e.bm.url) + " · " + e.board.name, bm: e.bm, page: e.page,
                 fn: function () { markOpened(e.bm); persist(e.page); window.location.href = e.bm.url; } };
      });
    paletteItems = links.concat(actions);
    paletteIndex = 0;
    var list = $("palette-list");
    list.innerHTML = paletteItems.map(function (item, i) {
      return '<button class="palette-item' + (i === paletteIndex ? " on" : "") + '" data-i="' + i + '">' +
        (item.kind === "link" ? favTile(item.bm) : '<span class="fav-tile" style="background:rgba(217,79,112,.25)">' + icon(item.icon) + "</span>") +
        '<span class="pt"><b>' + esc(item.label) + "</b><span>" + esc(item.hint || "") + "</span></span></button>";
    }).join("") || '<p style="padding:16px;color:var(--muted);font-weight:700">' + esc(t("noResults")) + "</p>";
    list.querySelectorAll(".palette-item").forEach(function (btn) {
      btn.onclick = function () { closePalette(); paletteItems[Number(btn.dataset.i)].fn(); };
      btn.onmouseenter = function () { paletteIndex = Number(btn.dataset.i); highlightPalette(); };
    });
  }
  function highlightPalette() {
    $("palette-list").querySelectorAll(".palette-item").forEach(function (btn, i) {
      btn.classList.toggle("on", i === paletteIndex);
      if (i === paletteIndex) btn.scrollIntoView({ block: "nearest" });
    });
  }

  /* ---------- init ---------- */
  function init() {
    Promise.all([MSBM_STORE.load(), MSBM_STORE.loadVault()]).then(function (results) {
      state = results[0]; vaultRecord = results[1];
      if (!state.activePageId && state.pages[0]) state.activePageId = state.pages[0].id;
      if (window.location.hash === "#private") view = "private";
      render();
      setInterval(renderChrome, 60000);
      var s = state.settings;
      if (!s.lastBackupAt || Date.now() - s.lastBackupAt > 7 * 24 * 3600 * 1000) {
        setTimeout(function () { toast(t("backupDue"), t("backupCenter"), backupModal); }, 1800);
      }
    });
    MSBM_STORE.onVaultChange(function (record) {
      if (record && record.iv === vaultLastIv) return;
      vaultRecord = record;
      if (!record) { lockVault(true); render(); return; }
      if (vaultUnlocked()) {
        MSBM_VAULT.decryptWithKey(vaultKey, record).then(function (data) {
          vaultData = data; vaultLastIv = record.iv;
          vaultMeta = MSBM_VAULT.metaOf(record);
          render();
        }).catch(function () { lockVault(false); });
      } else renderChrome();
    });
    ["click", "keydown", "mousemove", "touchstart"].forEach(function (evt) {
      document.addEventListener(evt, noteActivity, { passive: true });
    });
    MSBM_STORE.onChange(function (newState) {
      if (JSON.stringify(newState) !== JSON.stringify(state)) { state = MSBM.migrateState(newState); render(); }
    });
    $("search").addEventListener("input", function () { searchQuery = this.value; resetBoardPages(); renderBoards(); });
    $("search-scope").addEventListener("change", function () { searchScope = this.value; resetBoardPages(); renderBoards(); });
    $("search-exact").addEventListener("change", function () { searchExact = this.checked; resetBoardPages(); renderBoards(); });
    $("btn-privacy").onclick = function () { state.settings.privacy = !state.settings.privacy; save(); renderChrome(); };
    $("btn-select").onclick = function () {
      selectMode = !selectMode;
      if (!selectMode) selected = {};
      render();
    };
    $("nav-home").onclick = function () { view = "home"; resetBoardPages(); render(); };
    $("btn-private").onclick = function () { view = "private"; resetBoardPages(); render(); };
    $("nav-favorites").onclick = function () { view = "favorites"; resetBoardPages(); render(); };
    $("nav-recent").onclick = function () { view = "recent"; resetBoardPages(); render(); };
    $("nav-most").onclick = function () { view = "most"; resetBoardPages(); render(); };
    $("nav-readlater").onclick = function () { view = "readlater"; resetBoardPages(); render(); };
    $("nav-search").onclick = function () { $("search").focus(); };
    $("nav-quick").onclick = function () { toast(t("quickSave") + ": Alt+B / Ctrl+Shift+Y", t("stashTabs"), stashTabs); };
    $("nav-packs").onclick = packsModal;
    $("nav-backup").onclick = backupModal;
    $("nav-import").onclick = backupModal;
    $("nav-share").onclick = shareModal;
    $("nav-duplicates").onclick = duplicatesModal;
    $("btn-trash").onclick = trashModal;
    $("btn-settings").onclick = settingsModal;
    $("view-list").onclick = function () { state.settings.view = "list"; save(); render(); };
    $("view-visual").onclick = function () { state.settings.view = "visual"; save(); render(); };
    $("btn-add").onclick = function () {
      if (view === "private") {
        if (!vaultUnlocked()) { render(); toast(vaultExists() ? t("unlockFirst") : t("setupVaultFirst")); return; }
        bookmarkModal(privatePage(), ensureBoard(privatePage()), null);
        return;
      }
      bookmarkModal(activePage(), ensureBoard(activePage()), null);
    };
    $("palette-backdrop").addEventListener("click", function (e) { if (e.target === this) closePalette(); });
    $("palette-input").addEventListener("input", function () { renderPalette(this.value); });
    $("palette-input").addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); paletteIndex = Math.min(paletteIndex + 1, paletteItems.length - 1); highlightPalette(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); paletteIndex = Math.max(paletteIndex - 1, 0); highlightPalette(); }
      else if (e.key === "Enter" && paletteItems[paletteIndex]) { closePalette(); paletteItems[paletteIndex].fn(); }
    });
    document.addEventListener("keydown", function (e) {
      var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); return; }
      if (e.key === "/" && !typing) { e.preventDefault(); $("search").focus(); }
      if (e.key === "?" && !typing) { e.preventDefault(); shortcutsModal(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); undoDelete(); }
      if (view !== "private" && !typing && /^[1-9]$/.test(e.key) && $("palette-backdrop").hidden) {
        var pins = MSBM.allBookmarks(state).filter(function (x) { return x.bm.pin && (!x.bm.kind || x.bm.kind === "link"); });
        var target = pins[Number(e.key) - 1];
        if (target) { markOpened(target.bm); save(); window.location.href = target.bm.url; }
      }
      if (e.key === "Escape") { closeModal(); closePalette(); $("context-menu").hidden = true; }
    });
  }
  document.addEventListener("DOMContentLoaded", init);
})();
