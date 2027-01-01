/* Side panel library + session stash.
   Created by MD Omar Makki · Maintained by Tech Makki */
(function () {
  "use strict";
  var state = null;
  var $ = function (id) { return document.getElementById(id); };
  /* Open the Design E dashboard tab; focus it instead of duplicating. */
  function openDashboard() {
    var url = chrome.runtime.getURL("newtab.html");
    chrome.tabs.query({}, function (tabs) {
      var existing = (tabs || []).find(function (tab) {
        return tab.url && tab.url.indexOf(url) === 0;
      });
      if (existing) {
        chrome.tabs.update(existing.id, { active: true });
        if (existing.windowId != null && chrome.windows) {
          chrome.windows.update(existing.windowId, { focused: true });
        }
      } else {
        chrome.tabs.create({ url: url });
      }
    });
  }
  $("sp-dashboard").onclick = openDashboard;
  var esc = MSBM.escapeHtml;

  function faviconUrl(url) {
    return chrome.runtime.getURL("/_favicon/?pageUrl=" + encodeURIComponent(url) + "&size=32");
  }
  var TILE_COLORS = ["#e8b13c", "#7c6bd9", "#2f9e8f", "#e0709a", "#4a7dd4", "#e08a3c", "#5aa469", "#c2557a", "#3aa6b9", "#8a6d4b"];
  function tileColor(url) {
    var host = MSBM.hostOf(url), h = 0;
    for (var i = 0; i < host.length; i++) h = (h * 31 + host.charCodeAt(i)) >>> 0;
    return TILE_COLORS[h % TILE_COLORS.length];
  }
  var STAR = '<svg class="star" viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8L12 3Z"/></svg>';

  /* v2.1.1: bare favicon, letter tile only as fallback (MV3 CSP-safe delegation) */
  document.addEventListener("load", function (e) {
    var img = e.target;
    if (img && img.classList && img.classList.contains("fav-img") && img.parentElement) img.parentElement.classList.add("has-fav");
  }, true);
  document.addEventListener("error", function (e) {
    var img = e.target;
    if (img && img.classList && img.classList.contains("fav-img")) img.remove();
  }, true);

  function render(query) {
    var list = $("sp-list");
    list.innerHTML = "";
    var matches = query ? MSBM.searchBookmarks(state, query, "all", false) : null;
    var matchIds = matches ? new Set(matches.map(function (e) { return e.bm.id; })) : null;
    state.pages.forEach(function (page) {
      page.boards.forEach(function (board) {
        var visible = board.bookmarks.filter(function (bm) { return !matchIds || matchIds.has(bm.id); });
        if (!visible.length) return;
        var head = document.createElement("div");
        head.className = "board-title";
        head.innerHTML = '<span class="dot" style="background:' + esc(/^#[0-9a-f]{6}$/i.test(board.color || "") ? board.color : "#7c6bd9") + '"></span>' +
          esc(board.name) + ' <span class="in">· ' + esc(page.name) + "</span>";
        list.appendChild(head);
        visible.filter(function (bm) { return !bm.kind || bm.kind === "link"; }).forEach(function (bm) {
          var a = document.createElement("a");
          a.className = "item"; a.href = bm.url; a.target = "_blank"; a.rel = "noopener";
          a.innerHTML = '<span class="fav-tile">' +
            '<img class="fav-mark" alt="" src="icons/icon48.png">' +
            '<img class="fav-img" alt="" src="' + esc(faviconUrl(bm.url)) + '"></span>' +
            '<div style="min-width:0"><div class="t">' + (bm.fav ? STAR : "") + esc(bm.title) + '</div>' +
            '<div class="h">' + esc(MSBM.hostOf(bm.url)) + "</div></div>";
          a.onclick = function () { bm.opens = (bm.opens || 0) + 1; bm.lastOpenedAt = Date.now(); MSBM_STORE.save(state); };
          list.appendChild(a);
        });
      });
    });
    if (!list.children.length) list.innerHTML = '<p class="empty">No bookmarks found.</p>';
  }

  MSBM_STORE.load().then(function (loaded) {
    state = loaded;
    var lang = (state.settings && state.settings.lang) || "en";
    $("sp-dashboard-text").textContent =
      (MSBM_I18N[lang] && MSBM_I18N[lang].openDashboard) || "Open Dashboard";
    render("");
  });
  MSBM_STORE.onChange(function (s) { state = s; render($("sp-search").value); });
  $("sp-search").addEventListener("input", function () { render(this.value); });

  $("sp-session").onclick = function () {
    chrome.tabs.query({ currentWindow: true }, function (tabs) {
      var links = tabs.filter(function (tab) { return /^https?:/.test(tab.url || ""); });
      if (!links.length) return;
      var page = state.pages.find(function (p) { return p.id === state.activePageId; }) || state.pages[0];
      page.boards.unshift({
        id: MSBM.uid(), icon: "layers", color: MSBM.pastelFor(page.boards.length),
        name: "Session " + new Date().toLocaleDateString() + " " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        bookmarks: links.map(function (tab) { return MSBM.makeBookmark({ title: tab.title, url: tab.url }); })
      });
      MSBM_STORE.save(state).then(function () { render($("sp-search").value); });
    });
  };
})();
