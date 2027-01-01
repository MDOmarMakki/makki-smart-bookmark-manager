/* Quick-save popup v2.2. Created by MD Omar Makki · Maintained by Tech Makki */
(function () {
  "use strict";
  var state = null, ogImage = "";
  var vaultRecord = null, vaultKey = null, vaultMeta = null, vaultData = null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = MSBM.escapeHtml;

  function chipOn(id) { return $(id).getAttribute("aria-pressed") === "true"; }
  function setChip(id, on) { $(id).setAttribute("aria-pressed", on ? "true" : "false"); }
  ["chip-fav", "chip-pin", "chip-readlater"].forEach(function (id) {
    $(id).onclick = function () { setChip(id, !chipOn(id)); };
  });
  $("chip-private").onclick = function () {
    var on = !chipOn("chip-private");
    if (on && !(typeof MSBM_VAULT !== "undefined" && MSBM_VAULT.isRecord(vaultRecord))) {
      $("msg").textContent = "Set up your Private Vault in the dashboard first.";
      return;
    }
    setChip("chip-private", on);
    $("private-box").hidden = !on;
    $("btn-save").textContent = on ? "Save to Private Vault" : "Save Bookmark";
    if (on && !vaultData) setTimeout(function () { $("f-vault-pass").focus(); }, 50);
  };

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
      window.close();
    });
  }
  $("btn-dashboard").onclick = openDashboard;

  $("btn-sidepanel").onclick = function () {
    if (!chrome.sidePanel || !chrome.sidePanel.open) {
      $("msg").textContent = "Side Panel is not available in this browser.";
      return;
    }
    chrome.windows.getCurrent(function (win) {
      var p = chrome.sidePanel.open({ windowId: win.id });
      if (p && p.then) {
        p.then(function () { window.close(); }).catch(function () {
          $("msg").textContent = "Could not open Side Panel — use Chrome's side panel icon.";
        });
      } else {
        window.close();
      }
    });
  };

  function fillPages(selectId) {
    $("f-page").innerHTML = state.pages.map(function (p) {
      return '<option value="' + p.id + '">' + esc(p.name) + "</option>";
    }).join("");
    if (selectId) $("f-page").value = selectId;
  }
  function fillBoards(selectId) {
    var page = state.pages.find(function (p) { return p.id === $("f-page").value; }) || state.pages[0];
    $("f-board").innerHTML = (page ? page.boards : []).map(function (b) {
      return '<option value="' + b.id + '">' + esc(b.name) + "</option>";
    }).join("");
    if (selectId) $("f-board").value = selectId;
    else {
      var last = state.settings.lastBoard;
      if (last && page && page.id === last.pageId) $("f-board").value = last.boardId;
    }
  }

  function checkDuplicate() {
    var dup = MSBM.findDuplicate(state, $("f-url").value);
    $("dup").hidden = !dup;
    if (dup) $("dup").textContent = "Already saved in “" + dup.board.name + "” (" + dup.page.name + ")";
  }

  function faviconUrl(url) {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL && /^https?:/.test(url || "")) {
      return chrome.runtime.getURL("/_favicon/?pageUrl=" + encodeURIComponent(url) + "&size=64");
    }
    return "icons/icon48.png";
  }

  function renderRecent() {
    var q = $("f-search").value.trim();
    var entries = q
      ? MSBM.searchBookmarks(state, q, "all", false).slice(0, 5)
      : MSBM.recentlyAdded(state, 5);
    $("recent-title").textContent = q ? "Search results" : "Recently saved";
    if (!entries.length) {
      $("recent-list").innerHTML = '<div class="recent-empty">' +
        (q ? "No bookmarks match." : "Nothing saved yet.") + "</div>";
      return;
    }
    $("recent-list").innerHTML = entries.map(function (e) {
      return '<button type="button" class="recent-item" data-url="' + esc(e.bm.url) + '">' +
        '<img alt="" src="' + esc(faviconUrl(e.bm.url)) + '">' +
        '<span class="rt"><b>' + esc(e.bm.title) + "</b><small>" +
        esc(MSBM.hostOf(e.bm.url)) + " · " + esc(e.board.name) + "</small></span></button>";
    }).join("");
    $("recent-list").querySelectorAll(".recent-item").forEach(function (btn) {
      btn.onclick = function () {
        if (typeof chrome !== "undefined" && chrome.tabs) chrome.tabs.create({ url: btn.dataset.url });
        window.close();
      };
    });
  }
  $("f-search").oninput = function () { if (state) renderRecent(); };

  function extractOg(tabId) {
    if (!chrome.scripting || !tabId) return;
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: function () {
        var meta = document.querySelector('meta[property="og:image"]') ||
                   document.querySelector('meta[name="twitter:image"]');
        return meta ? meta.content : "";
      }
    }).then(function (results) {
      ogImage = (results && results[0] && results[0].result) || "";
      if (ogImage) { $("preview-img").src = ogImage; $("preview").hidden = false; }
    }).catch(function () { /* restricted page — save without image */ });
  }

  Promise.all([MSBM_STORE.load(), MSBM_STORE.loadVault()]).then(function (results) {
    state = results[0]; vaultRecord = results[1];
    var lang = (state.settings && state.settings.lang) || "en";
    var strings = MSBM_I18N[lang] || MSBM_I18N.en;
    $("btn-dashboard-text").textContent = strings.openDashboard || "Open Dashboard";
    $("btn-sidepanel-text").textContent = strings.openSidePanel || "Open Side Panel";
    fillPages(state.settings.lastBoard ? state.settings.lastBoard.pageId : null);
    fillBoards();
    $("f-page").onchange = function () { fillBoards(); };
    $("f-url").oninput = checkDuplicate;
    renderRecent();
    if (typeof chrome !== "undefined" && chrome.tabs) {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        var tab = tabs && tabs[0];
        if (!tab) return;
        $("f-title").value = tab.title || "";
        $("f-url").value = tab.url || "";
        $("page-host").textContent = MSBM.hostOf(tab.url || "") || "Current page";
        $("page-fav").src = faviconUrl(tab.url || "");
        checkDuplicate();
        if (/^https?:/.test(tab.url || "")) extractOg(tab.id);
      });
    }
  });

  /* Create Page / Board inline */
  $("btn-new-page").onclick = function () {
    $("create-page-row").hidden = !$("create-page-row").hidden;
    if (!$("create-page-row").hidden) $("new-page-name").focus();
  };
  $("btn-new-board").onclick = function () {
    $("create-board-row").hidden = !$("create-board-row").hidden;
    if (!$("create-board-row").hidden) $("new-board-name").focus();
  };
  function doCreatePage() {
    var page = MSBM.createPage(state, $("new-page-name").value);
    if (!page) { $("msg").textContent = "Type a page name first."; return; }
    var board = MSBM.createBoard(state, page.id, "Bookmarks");
    MSBM_STORE.save(state).then(function () {
      fillPages(page.id); fillBoards(board.id);
      $("create-page-row").hidden = true; $("new-page-name").value = "";
      $("msg").textContent = "Page “" + page.name + "” created.";
    });
  }
  function doCreateBoard() {
    var board = MSBM.createBoard(state, $("f-page").value, $("new-board-name").value);
    if (!board) { $("msg").textContent = "Type a board name first."; return; }
    MSBM_STORE.save(state).then(function () {
      fillBoards(board.id);
      $("create-board-row").hidden = true; $("new-board-name").value = "";
      $("msg").textContent = "Board “" + board.name + "” created.";
    });
  }
  $("btn-create-page").onclick = doCreatePage;
  $("btn-create-board").onclick = doCreateBoard;
  $("new-page-name").onkeydown = function (e) { if (e.key === "Enter") doCreatePage(); };
  $("new-board-name").onkeydown = function (e) { if (e.key === "Enter") doCreateBoard(); };

  $("btn-vault-unlock").onclick = function () {
    var pw = $("f-vault-pass").value;
    if (!pw) return;
    var btn = this, msg = $("vault-msg");
    btn.disabled = true; btn.textContent = "…"; msg.className = ""; msg.textContent = "";
    var attempt = (MSBM_VAULT.hasPin(vaultRecord) && MSBM_VAULT.validPin(pw))
      ? MSBM_VAULT.attemptPin(vaultRecord, pw).then(function (r) {
          if (!r.ok) { vaultRecord = r.record; MSBM_STORE.saveVault(r.record); throw new Error("pin"); }
          return r;
        })
      : MSBM_VAULT.unlock(vaultRecord, pw);
    attempt.then(function (unlocked) {
      vaultKey = unlocked.key; vaultMeta = unlocked.meta; vaultData = unlocked.data;
      if (!vaultData.boards.length) {
        vaultData.boards.push({ id: MSBM.uid(), name: "Private Vault", icon: "shield", color: "#e4dcff", bookmarks: [] });
      }
      $("f-private-board").innerHTML = vaultData.boards.map(function (b) {
        return '<option value="' + b.id + '">' + esc(b.name) + "</option>";
      }).join("");
      $("private-board-wrap").hidden = false;
      msg.className = "ok"; msg.textContent = "Vault unlocked for this save.";
      btn.textContent = "Unlocked";
    }).catch(function () {
      setTimeout(function () {
        msg.className = ""; msg.textContent = "Wrong password/PIN — try again.";
        btn.disabled = false; btn.textContent = "Unlock";
        $("f-vault-pass").select();
      }, 600);
    });
  };
  $("f-vault-pass").onkeydown = function (e) {
    if (e.key === "Enter") { e.preventDefault(); $("btn-vault-unlock").click(); }
  };

  function formBookmark() {
    var url = MSBM.normalizeUrl($("f-url").value);
    return {
      url: url,
      bm: MSBM.makeBookmark({
        title: $("f-title").value.trim() || MSBM.hostOf(url), url: url, image: ogImage,
        tags: $("f-tags").value.split(",").map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean),
        note: $("f-note").value.trim(),
        fav: chipOn("chip-fav"), pin: chipOn("chip-pin"), readLater: chipOn("chip-readlater")
      })
    };
  }

  $("btn-save").onclick = function () {
    if (chipOn("chip-private")) { saveToPrivate(); return; }
    var page = state.pages.find(function (p) { return p.id === $("f-page").value; });
    var board = page && page.boards.find(function (b) { return b.id === $("f-board").value; });
    var form = formBookmark();
    if (!board || !form.url || form.url === "https://") { $("msg").textContent = "Add a valid URL first"; return; }
    board.bookmarks.unshift(form.bm);
    state.settings.lastBoard = { pageId: page.id, boardId: board.id };
    MSBM_STORE.save(state).then(function () {
      $("msg").textContent = "Saved to " + board.name;
      renderRecent();
      setTimeout(function () { window.close(); }, 700);
    });
  };

  $("btn-quick").onclick = function () {
    var form = formBookmark();
    if (!form.url || form.url === "https://") { $("msg").textContent = "Add a valid URL first"; return; }
    var page = null, board = null, last = state.settings.lastBoard;
    if (last) {
      page = state.pages.find(function (p) { return p.id === last.pageId; });
      board = page && page.boards.find(function (b) { return b.id === last.boardId; });
    }
    if (!board) { page = state.pages[0]; board = page && page.boards[0]; }
    if (!board) { $("msg").textContent = "Create a board first."; return; }
    board.bookmarks.unshift(form.bm);
    state.settings.lastBoard = { pageId: page.id, boardId: board.id };
    MSBM_STORE.save(state).then(function () {
      $("msg").textContent = "Quick saved to " + board.name;
      renderRecent();
      setTimeout(function () { window.close(); }, 700);
    });
  };

  $("btn-stash").onclick = function () {
    if (typeof chrome === "undefined" || !chrome.tabs) return;
    chrome.tabs.query({ currentWindow: true }, function (tabs) {
      var links = tabs.filter(function (tab) { return /^https?:/.test(tab.url || ""); });
      if (!links.length) { $("msg").textContent = "No web tabs to stash"; return; }
      var page = state.pages.find(function (p) { return p.id === state.activePageId; }) || state.pages[0];
      page.boards.unshift({
        id: MSBM.uid(), icon: "layers", color: MSBM.pastelFor(page.boards.length),
        name: "Session " + new Date().toLocaleDateString("en-GB") + " " +
          new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
        bookmarks: links.map(function (tab) { return MSBM.makeBookmark({ title: tab.title, url: tab.url }); })
      });
      MSBM_STORE.save(state).then(function () {
        $("msg").textContent = "Stashed " + links.length + " tabs";
        setTimeout(function () { window.close(); }, 800);
      });
    });
  };

  function saveToPrivate() {
    var form = formBookmark();
    if (!form.url || form.url === "https://") { $("msg").textContent = "Add a valid URL first"; return; }
    if (!vaultData || !vaultKey) {
      $("vault-msg").className = "";
      $("vault-msg").textContent = "Unlock the vault above, or open a new tab → Private.";
      $("f-vault-pass").focus();
      return;
    }
    var board = vaultData.boards.find(function (b) { return b.id === $("f-private-board").value; }) || vaultData.boards[0];
    form.bm.pin = false;
    board.bookmarks.unshift(form.bm);
    MSBM_VAULT.encryptWithKey(vaultKey, vaultData, vaultMeta).then(function (record) {
      return MSBM_STORE.saveVault(record);
    }).then(function () {
      vaultKey = null; vaultData = null;
      $("msg").textContent = "Saved to Private Vault";
      setTimeout(function () { window.close(); }, 800);
    }).catch(function () { $("msg").textContent = "Could not save to vault"; });
  }
})();
