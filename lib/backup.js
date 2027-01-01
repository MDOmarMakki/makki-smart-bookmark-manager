/* Makki Smart Bookmark Manager — encrypted backup.
   Created by MD Omar Makki · Maintained by Tech Makki

   Backup file (.msbm-backup.json): the whole payload is AES-GCM 256
   encrypted under a key derived from a user-chosen backup password
   (PBKDF2-HMAC-SHA256, 310,000 iterations, random salt/IV).
   Payload: normal state (pages/trash/settings) + the Private Vault
   record AS-IS (already ciphertext — private bookmarks are never
   written in plaintext into a backup). Restoring the vault still needs
   the vault password/PIN afterwards. No server is involved; the user
   keeps the file wherever they like (disk, Google Drive, email...). */
(function (global) {
  "use strict";
  var ITERATIONS = 310000;

  function subtle() {
    var c = global.crypto || (typeof crypto !== "undefined" ? crypto : null);
    if (!c || !c.subtle) throw new Error("WebCrypto is not available in this browser");
    return c.subtle;
  }
  function randomBytes(n) {
    var c = global.crypto || crypto;
    var bytes = new Uint8Array(n);
    c.getRandomValues(bytes);
    return bytes;
  }
  function bytesToB64(bytes) {
    if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
    var bin = "";
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(String(b64), "base64"));
    var bin = atob(String(b64));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function deriveKey(secret, saltBytes, iterations) {
    var enc = new TextEncoder();
    return subtle().importKey("raw", enc.encode(String(secret)), "PBKDF2", false, ["deriveKey"])
      .then(function (baseKey) {
        return subtle().deriveKey(
          { name: "PBKDF2", salt: saltBytes, iterations: iterations, hash: "SHA-256" },
          baseKey, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      });
  }

  function buildPayload(state, vaultRecord) {
    return {
      app: "makki-smart-bookmark", type: "backup", v: 2,
      exportedAt: new Date().toISOString(),
      state: state,
      vault: vaultRecord || null
    };
  }
  function validatePayload(payload) {
    if (!payload || payload.app !== "makki-smart-bookmark" || payload.type !== "backup") {
      throw new Error("Not a Makki backup file");
    }
    if (!payload.state || !Array.isArray(payload.state.pages)) throw new Error("Backup has no pages");
    return payload;
  }
  function isBackupFile(text) {
    try {
      var obj = JSON.parse(text);
      return !!(obj && obj.app === "makki-smart-bookmark" && obj.type === "encrypted-backup" && obj.data);
    } catch (e) { return false; }
  }

  /* Resolves to the backup file text. */
  function encryptBackup(state, vaultRecord, backupPassword) {
    if (!backupPassword || String(backupPassword).length < 6) {
      return Promise.reject(new Error("Backup password must be at least 6 characters"));
    }
    var salt = randomBytes(16);
    var iv = randomBytes(12);
    var payload = buildPayload(state, vaultRecord);
    return deriveKey(backupPassword, salt, ITERATIONS).then(function (key) {
      return subtle().encrypt({ name: "AES-GCM", iv: iv }, key,
        new TextEncoder().encode(JSON.stringify(payload)));
    }).then(function (cipher) {
      return JSON.stringify({
        app: "makki-smart-bookmark", type: "encrypted-backup", v: 2,
        kdf: "PBKDF2-SHA256", iterations: ITERATIONS,
        salt: bytesToB64(salt), iv: bytesToB64(iv),
        data: bytesToB64(new Uint8Array(cipher)),
        exportedAt: payload.exportedAt,
        note: "Encrypted backup. Restore from Makki Smart Bookmark Manager > Backup Center. Created by MD Omar Makki, maintained by Tech Makki."
      }, null, 2);
    });
  }

  /* Resolves to the validated payload. Wrong password rejects. */
  function decryptBackup(text, backupPassword) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return Promise.reject(new Error("Not a backup file")); }
    if (!obj || obj.type !== "encrypted-backup" || !obj.salt || !obj.iv || !obj.data) {
      return Promise.reject(new Error("Not a Makki encrypted backup"));
    }
    return deriveKey(backupPassword, b64ToBytes(obj.salt), obj.iterations || ITERATIONS)
      .then(function (key) {
        return subtle().decrypt({ name: "AES-GCM", iv: b64ToBytes(obj.iv) }, key, b64ToBytes(obj.data));
      })
      .then(function (plain) { return validatePayload(JSON.parse(new TextDecoder().decode(plain))); });
  }

  /* Merge backup pages into current state: match page/board by name,
     append bookmarks whose URL is not already in that board. Pure —
     returns counts. Caller persists. */
  function mergeState(current, incoming, uidFn) {
    var addedPages = 0, addedBoards = 0, addedBookmarks = 0;
    (incoming.pages || []).forEach(function (inPage) {
      var page = current.pages.find(function (p) { return p.name.toLowerCase() === String(inPage.name).toLowerCase(); });
      if (!page) {
        page = { id: uidFn(), name: inPage.name, color: inPage.color || "", boards: [] };
        current.pages.push(page); addedPages++;
      }
      (inPage.boards || []).forEach(function (inBoard) {
        var board = page.boards.find(function (b) { return b.name.toLowerCase() === String(inBoard.name).toLowerCase(); });
        if (!board) {
          board = { id: uidFn(), name: inBoard.name, icon: inBoard.icon || "", color: inBoard.color || "", bookmarks: [] };
          page.boards.push(board); addedBoards++;
        }
        var seen = {};
        board.bookmarks.forEach(function (bm) { seen[(bm.url || "").toLowerCase() + "|" + (bm.title || "").toLowerCase()] = true; });
        (inBoard.bookmarks || []).forEach(function (bm) {
          var key = (bm.url || "").toLowerCase() + "|" + (bm.title || "").toLowerCase();
          if (seen[key]) return;
          seen[key] = true;
          var copy = JSON.parse(JSON.stringify(bm));
          copy.id = uidFn();
          board.bookmarks.push(copy); addedBookmarks++;
        });
      });
    });
    return { addedPages: addedPages, addedBoards: addedBoards, addedBookmarks: addedBookmarks };
  }

  var api = {
    ITERATIONS: ITERATIONS, encryptBackup: encryptBackup, decryptBackup: decryptBackup,
    isBackupFile: isBackupFile, buildPayload: buildPayload, validatePayload: validatePayload,
    mergeState: mergeState
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.MSBM_BACKUP = api;
})(typeof window !== "undefined" ? window : globalThis);
