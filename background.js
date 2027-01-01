/* Makki Smart Bookmark Manager — background service worker.
   Created by MD Omar Makki · Maintained by Tech Makki
   No tracking, no network requests. */
importScripts("lib/core.js", "lib/packs.js", "lib/i18n.js", "lib/store.js");

function lastBoard(state) {
  var last = state.settings && state.settings.lastBoard;
  if (last) {
    var page = state.pages.find(function (p) { return p.id === last.pageId; });
    var board = page && page.boards.find(function (b) { return b.id === last.boardId; });
    if (board) return { page: page, board: board };
  }
  var firstPage = state.pages[0];
  return { page: firstPage, board: firstPage && firstPage.boards[0] };
}

function quickSave(title, url, image, extra) {
  if (!/^https?:/.test(url || "")) return Promise.resolve(false);
  return MSBM_STORE.load().then(function (state) {
    var target = lastBoard(state);
    if (!target.board) return false;
    if (MSBM.findDuplicate(state, url)) return "duplicate";
    target.board.bookmarks.unshift(MSBM.makeBookmark(Object.assign({ title: title, url: url, image: image || "" }, extra || {})));
    state.settings.lastBoard = { pageId: target.page.id, boardId: target.board.id };
    return MSBM_STORE.save(state).then(function () { return target.board.name; });
  });
}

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

function badge(text, color) {
  chrome.action.setBadgeText({ text: text });
  chrome.action.setBadgeBackgroundColor({ color: color });
  setTimeout(function () { chrome.action.setBadgeText({ text: "" }); }, 2200);
}

function saveTab(tab) {
  if (!tab || !/^https?:/.test(tab.url || "")) { badge("!", "#ef4444"); return; }
  var finish = function (image) {
    quickSave(tab.title, tab.url, image).then(function (result) {
      if (result === "duplicate") badge("=", "#f59e0b");
      else if (result) badge("✓", "#10b981");
      else badge("!", "#ef4444");
    });
  };
  if (chrome.scripting) {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: function () {
        var meta = document.querySelector('meta[property="og:image"]') ||
                   document.querySelector('meta[name="twitter:image"]');
        return meta ? meta.content : "";
      }
    }).then(function (r) { finish(r && r[0] && r[0].result); })
      .catch(function () { finish(""); });
  } else finish("");
}

function ensureMenus() {
  /* "Save to Private" appears only when a vault exists. Clicking it opens the
     Private page to unlock — page data is never stored as a plaintext
     pending item, and the vault key never leaves the new-tab page memory. */
  Promise.all([MSBM_STORE.loadVault(), MSBM_STORE.load()]).then(function (results) {
    var record = results[0], state = results[1];
    var lang = (state.settings && state.settings.lang) || "en";
    var dashTitle = (MSBM_I18N[lang] && MSBM_I18N[lang].openDashboard) || "Open Makki Dashboard";
    var hasVault = !!(record && record.data && (record.v === 1 || record.v === 2));
    chrome.contextMenus.removeAll(function () {
      chrome.contextMenus.create({ id: "msbm-save-page", title: "Save page to Makki Bookmarks", contexts: ["page"] });
      chrome.contextMenus.create({ id: "msbm-save-link", title: "Save link to Makki Bookmarks", contexts: ["link"] });
      chrome.contextMenus.create({ id: "msbm-read-later", title: "Read later (Makki Bookmarks)", contexts: ["page", "link"] });
      chrome.contextMenus.create({ id: "msbm-stash-tabs", title: "Stash all tabs (Makki Bookmarks)", contexts: ["action"] });
      if (hasVault) {
        chrome.contextMenus.create({ id: "msbm-save-private", title: "Save to Private Vault (unlock first)", contexts: ["page", "link"] });
      }
      chrome.contextMenus.create({ id: "msbm-open-dashboard", title: dashTitle, contexts: ["action", "page"] });
      chrome.contextMenus.create({ id: "msbm-open-panel", title: "Open Makki Bookmarks side panel", contexts: ["action"] });
    });
  });
}
chrome.runtime.onInstalled.addListener(function () {
  ensureMenus();
  MSBM_STORE.load().then(function (state) { return MSBM_STORE.save(state); }); // seed on install
});
if (chrome.runtime.onStartup) chrome.runtime.onStartup.addListener(ensureMenus);
if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === "local" && (changes[MSBM_STORE.VAULT_KEY] || changes[MSBM_STORE.KEY])) ensureMenus();
  });
}

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId === "msbm-save-page") saveTab(tab);
  else if (info.menuItemId === "msbm-save-link") {
    quickSave(info.linkUrl, info.linkUrl, "").then(function (result) {
      badge(result === "duplicate" ? "=" : result ? "✓" : "!", result ? "#10b981" : "#ef4444");
    });
  } else if (info.menuItemId === "msbm-read-later") {
    var rlUrl = info.linkUrl || (tab && tab.url);
    var rlTitle = info.linkUrl ? info.linkUrl : (tab && tab.title);
    quickSave(rlTitle, rlUrl, "", { readLater: true }).then(function (result) {
      badge(result === "duplicate" ? "=" : result ? "✓" : "!", result ? "#d94f70" : "#ef4444");
    });
  } else if (info.menuItemId === "msbm-stash-tabs") {
    chrome.tabs.query({ currentWindow: true }, function (tabs) {
      var links = (tabs || []).filter(function (x) { return /^https?:/.test(x.url || ""); });
      if (!links.length) { badge("!", "#ef4444"); return; }
      MSBM_STORE.load().then(function (state) {
        var page = state.pages.find(function (p) { return p.id === state.activePageId; }) || state.pages[0];
        page.boards.unshift({
          id: MSBM.uid(), icon: "layers", color: MSBM.pastelFor(page.boards.length),
          name: "Session " + new Date().toLocaleDateString() + " " +
            new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          bookmarks: links.map(function (x) { return MSBM.makeBookmark({ title: x.title, url: x.url }); })
        });
        return MSBM_STORE.save(state);
      }).then(function () { badge("✓", "#d94f70"); });
    });
  } else if (info.menuItemId === "msbm-save-private") {
    chrome.tabs.create({ url: chrome.runtime.getURL("newtab.html#private") });
    badge("🔒", "#d94f70");
  } else if (info.menuItemId === "msbm-open-dashboard") {
    openDashboard();
  } else if (info.menuItemId === "msbm-open-panel" && tab && chrome.sidePanel) {
    chrome.sidePanel.open({ windowId: tab.windowId });
  }
});

chrome.commands.onCommand.addListener(function (command) {
  if (command === "open-dashboard") {
    openDashboard();
  } else if (command === "quick-save" || command === "quick-save-alt") {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) { saveTab(tabs && tabs[0]); });
  }
});

/* Omnibox: type "mk" + Tab, then search your bookmarks. */
chrome.omnibox.setDefaultSuggestion({ description: "Search Makki bookmarks for %s" });
chrome.omnibox.onInputChanged.addListener(function (text, suggest) {
  MSBM_STORE.load().then(function (state) {
    var results = MSBM.searchBookmarks(state, text, "all", false).slice(0, 6);
    suggest(results.map(function (entry) {
      return {
        content: entry.bm.url,
        description: entry.bm.title.replace(/[<>&]/g, "") + " — <url>" + entry.bm.url + "</url> (" + entry.board.name.replace(/[<>&]/g, "") + ")"
      };
    }));
  });
});
chrome.omnibox.onInputEntered.addListener(function (text, disposition) {
  var url = /^https?:\/\//.test(text) ? text : null;
  var open = function (target) {
    if (!target) return;
    if (disposition === "currentTab") chrome.tabs.update({ url: target });
    else chrome.tabs.create({ url: target, active: disposition !== "backgroundTab" });
  };
  if (url) { open(url); return; }
  MSBM_STORE.load().then(function (state) {
    var results = MSBM.searchBookmarks(state, text, "all", false);
    open(results.length ? results[0].bm.url : null);
  });
});
