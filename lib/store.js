/* State storage: chrome.storage.local in the extension, localStorage in preview. */
(function (global) {
  "use strict";
  var KEY = "msbm_state_v1";
  var VAULT_KEY = "msbm_vault_v1"; // ciphertext only — see lib/vault.js
  var hasChrome = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

  function seedState() {
    var packs = global.MSBM_PACKS || [];
    var page = {
      id: MSBM.uid(), name: "Home",
      boards: packs.map(function (pack) {
        return {
          id: MSBM.uid(), name: pack.name, icon: pack.icon, color: pack.color,
          bookmarks: pack.bookmarks.map(function (item) { return MSBM.makeBookmark(item); })
        };
      })
    };
    page.name = "Work"; page.color = "#ffe08a";
    page.boards.unshift(MSBM.makeCreatorBoard());
    return {
      version: 2, seeded: true, creatorBoardSeeded: true, pages: [page], trash: [], activePageId: page.id,
      settings: {
        theme: "plum", accent: "#d94f70", wallpaper: "", wallDim: 0, wallBlur: 0,
        density: 3, view: "list", lang: "en", privacy: false, lastBoard: null, autoLockMin: 5,
        name: "", lastBackupAt: 0, backupHistory: [], driveClientId: "", boardPageSize: 15
      }
    };
  }

  function load() {
    return new Promise(function (resolve) {
      if (hasChrome) {
        chrome.storage.local.get(KEY, function (data) {
          resolve(MSBM.migrateState(data && data[KEY] ? data[KEY] : seedState()));
        });
      } else {
        try {
          var raw = localStorage.getItem(KEY);
          resolve(MSBM.migrateState(raw ? JSON.parse(raw) : seedState()));
        } catch (e) { resolve(seedState()); }
      }
    });
  }

  function save(state) {
    return new Promise(function (resolve) {
      if (hasChrome) {
        var obj = {}; obj[KEY] = state;
        chrome.storage.local.set(obj, function () { resolve(); });
      } else {
        try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
        resolve();
      }
    });
  }

  function onChange(callback) {
    if (hasChrome && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === "local" && changes[KEY] && changes[KEY].newValue) callback(changes[KEY].newValue);
      });
    }
  }

  /* Private Vault record (ciphertext only) lives under its own key so it can
     never leak into normal state, search, export or share codes. */
  function loadVault() {
    return new Promise(function (resolve) {
      if (hasChrome) {
        chrome.storage.local.get(VAULT_KEY, function (data) {
          resolve(data && data[VAULT_KEY] ? data[VAULT_KEY] : null);
        });
      } else {
        try {
          var raw = localStorage.getItem(VAULT_KEY);
          resolve(raw ? JSON.parse(raw) : null);
        } catch (e) { resolve(null); }
      }
    });
  }
  function saveVault(record) {
    return new Promise(function (resolve) {
      if (hasChrome) {
        var obj = {}; obj[VAULT_KEY] = record;
        chrome.storage.local.set(obj, function () { resolve(); });
      } else {
        try { localStorage.setItem(VAULT_KEY, JSON.stringify(record)); } catch (e) {}
        resolve();
      }
    });
  }
  function removeVault() {
    return new Promise(function (resolve) {
      if (hasChrome) chrome.storage.local.remove(VAULT_KEY, function () { resolve(); });
      else { try { localStorage.removeItem(VAULT_KEY); } catch (e) {} resolve(); }
    });
  }
  function onVaultChange(callback) {
    if (hasChrome && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === "local" && changes[VAULT_KEY]) callback(changes[VAULT_KEY].newValue || null);
      });
    }
  }

  global.MSBM_STORE = {
    load: load, save: save, onChange: onChange, seedState: seedState, KEY: KEY,
    loadVault: loadVault, saveVault: saveVault, removeVault: removeVault,
    onVaultChange: onVaultChange, VAULT_KEY: VAULT_KEY
  };
})(typeof window !== "undefined" ? window : globalThis);
