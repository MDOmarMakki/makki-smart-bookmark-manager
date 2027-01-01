/* Makki Smart Bookmark Manager — Private Vault cryptography.
   Created by MD Omar Makki · Maintained by Tech Makki

   Design (v2 record):
   - A random AES-GCM 256 "master key" encrypts the private boards
     (random 12-byte IV on every save). Only ciphertext is stored.
   - The master key itself is stored wrapped (AES-GCM encrypted) under a
     key derived from the vault password: PBKDF2-HMAC-SHA256, 310,000
     iterations, random 16-byte salt.
   - Optional quick-unlock PIN (4-6 digits): the same master key is also
     wrapped under a PIN-derived key (PBKDF2-HMAC-SHA256, 600,000
     iterations, separate salt). PIN attempts are rate-limited with a
     persisted failure counter and escalating lockout. A PIN is a
     convenience, not a replacement for a strong password.
   - Legacy v1 records still unlock and are upgraded to v2 on unlock.
   - Plaintext password/PIN are never stored. No recovery exists.
   - The record carries a plaintext bookmark *count* for the locked badge. */
(function (global) {
  "use strict";
  var ITERATIONS = 310000;
  var PIN_ITERATIONS = 600000;
  var SALT_BYTES = 16;
  var IV_BYTES = 12;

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
  function countOf(data) {
    var n = 0;
    ((data && data.boards) || []).forEach(function (b) { n += (b.bookmarks || []).length; });
    return n;
  }
  function isRecord(record) {
    if (!record || !record.iv || !record.data) return false;
    if (record.v === 1) return !!(record.salt && typeof record.iterations === "number" && record.iterations >= 100000);
    if (record.v === 2) return !!(record.pwWrap && record.pwWrap.salt && record.pwWrap.iv && record.pwWrap.data &&
      typeof record.pwWrap.iterations === "number" && record.pwWrap.iterations >= 100000);
    return false;
  }
  function hasPin(record) {
    return !!(record && record.v === 2 && record.pinWrap && record.pinWrap.salt && record.pinWrap.iv && record.pinWrap.data);
  }
  function validPin(pin) { return /^[0-9]{4,6}$/.test(String(pin || "")); }

  function deriveKey(secret, saltBytes, iterations) {
    var enc = new TextEncoder();
    return subtle().importKey("raw", enc.encode(String(secret)), "PBKDF2", false, ["deriveKey"])
      .then(function (baseKey) {
        return subtle().deriveKey(
          { name: "PBKDF2", salt: saltBytes, iterations: iterations, hash: "SHA-256" },
          baseKey, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      });
  }
  function generateMasterKey() {
    return subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }
  function importMasterKey(rawBytes) {
    return subtle().importKey("raw", rawBytes, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }
  function wrapMaster(masterKey, secret, iterations) {
    var salt = randomBytes(SALT_BYTES);
    var iv = randomBytes(IV_BYTES);
    return Promise.all([subtle().exportKey("raw", masterKey), deriveKey(secret, salt, iterations)])
      .then(function (parts) { return subtle().encrypt({ name: "AES-GCM", iv: iv }, parts[1], parts[0]); })
      .then(function (cipher) {
        return { kdf: "PBKDF2-SHA256", iterations: iterations, salt: bytesToB64(salt),
                 iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(cipher)) };
      });
  }
  function unwrapMaster(wrap, secret) {
    return deriveKey(secret, b64ToBytes(wrap.salt), wrap.iterations).then(function (kek) {
      return subtle().decrypt({ name: "AES-GCM", iv: b64ToBytes(wrap.iv) }, kek, b64ToBytes(wrap.data));
    }).then(function (raw) { return importMasterKey(new Uint8Array(raw)); });
  }
  function metaOf(record) {
    if (record.v === 2) return { pwWrap: record.pwWrap, pinWrap: record.pinWrap || null, pinMeta: record.pinMeta || null };
    return { salt: record.salt, iterations: record.iterations };
  }
  function encryptWithKey(key, data, meta) {
    var iv = randomBytes(IV_BYTES);
    var plain = new TextEncoder().encode(JSON.stringify(data || { boards: [] }));
    return subtle().encrypt({ name: "AES-GCM", iv: iv }, key, plain).then(function (cipher) {
      var record = { iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(cipher)),
                     count: countOf(data), updatedAt: Date.now() };
      if (meta && meta.pwWrap) {
        record.v = 2; record.pwWrap = meta.pwWrap;
        if (meta.pinWrap) { record.pinWrap = meta.pinWrap; record.pinMeta = meta.pinMeta || { fails: 0, lockUntil: 0 }; }
      } else {
        record.v = 1; record.kdf = "PBKDF2-SHA256"; record.iterations = meta.iterations; record.salt = meta.salt;
      }
      return record;
    });
  }
  function decryptWithKey(key, record) {
    return subtle().decrypt({ name: "AES-GCM", iv: b64ToBytes(record.iv) }, key, b64ToBytes(record.data))
      .then(function (plain) {
        var data = JSON.parse(new TextDecoder().decode(plain));
        if (!data || !Array.isArray(data.boards)) throw new Error("Vault data is corrupted");
        return data;
      });
  }
  function create(password, data, pin) {
    data = data || { boards: [] };
    if (pin && !validPin(pin)) return Promise.reject(new Error("PIN must be 4-6 digits"));
    return generateMasterKey().then(function (master) {
      return wrapMaster(master, password, ITERATIONS).then(function (pwWrap) {
        var meta = { pwWrap: pwWrap, pinWrap: null, pinMeta: null };
        var finish = function () {
          return encryptWithKey(master, data, meta).then(function (record) {
            return { record: record, key: master, data: data, meta: meta };
          });
        };
        if (!pin) return finish();
        return wrapMaster(master, pin, PIN_ITERATIONS).then(function (pinWrap) {
          meta.pinWrap = pinWrap; meta.pinMeta = { fails: 0, lockUntil: 0 };
          return finish();
        });
      });
    });
  }
  function unlock(record, password) {
    if (!isRecord(record)) return Promise.reject(new Error("No private vault found"));
    if (record.v === 2) {
      return unwrapMaster(record.pwWrap, password).then(function (master) {
        return decryptWithKey(master, record).then(function (data) {
          return { key: master, data: data, meta: metaOf(record), record: record, upgraded: false };
        });
      });
    }
    return deriveKey(password, b64ToBytes(record.salt), record.iterations).then(function (key) {
      return decryptWithKey(key, record).then(function (data) {
        return create(password, data).then(function (created) { created.upgraded = true; return created; });
      });
    });
  }
  function lockoutMs(fails) {
    if (fails >= 14) return 60 * 60 * 1000;
    if (fails >= 11) return 15 * 60 * 1000;
    if (fails >= 8) return 5 * 60 * 1000;
    if (fails >= 5) return 60 * 1000;
    return 0;
  }
  function attemptPin(record, pin, now) {
    now = now || Date.now();
    if (!hasPin(record)) return Promise.resolve({ ok: false, record: record, fails: 0, lockUntil: 0, locked: false, noPin: true });
    var meta = record.pinMeta || { fails: 0, lockUntil: 0 };
    if (meta.lockUntil && meta.lockUntil > now) {
      return Promise.resolve({ ok: false, record: record, fails: meta.fails, lockUntil: meta.lockUntil, locked: true });
    }
    return unwrapMaster(record.pinWrap, pin).then(function (master) {
      return decryptWithKey(master, record).then(function (data) {
        var clean = Object.assign({}, record, { pinMeta: { fails: 0, lockUntil: 0 } });
        return { ok: true, key: master, data: data, meta: metaOf(clean), record: clean };
      });
    }).catch(function () {
      var fails = (meta.fails || 0) + 1;
      var wait = lockoutMs(fails);
      var lockUntil = wait ? now + wait : 0;
      var updated = Object.assign({}, record, { pinMeta: { fails: fails, lockUntil: lockUntil } });
      return { ok: false, record: updated, fails: fails, lockUntil: lockUntil, locked: !!wait };
    });
  }
  function setPin(record, masterKey, data, pin) {
    if (!validPin(pin)) return Promise.reject(new Error("PIN must be 4-6 digits"));
    if (!record || record.v !== 2) return Promise.reject(new Error("Unlock with password first"));
    return wrapMaster(masterKey, pin, PIN_ITERATIONS).then(function (pinWrap) {
      var meta = { pwWrap: record.pwWrap, pinWrap: pinWrap, pinMeta: { fails: 0, lockUntil: 0 } };
      return encryptWithKey(masterKey, data, meta).then(function (newRecord) {
        return { record: newRecord, meta: meta };
      });
    });
  }
  function removePin(record, masterKey, data) {
    var meta = { pwWrap: record.pwWrap, pinWrap: null, pinMeta: null };
    return encryptWithKey(masterKey, data, meta).then(function (newRecord) {
      return { record: newRecord, meta: meta };
    });
  }
  function changePassword(record, currentPassword, newPassword) {
    return unlock(record, currentPassword).then(function (unlocked) {
      return wrapMaster(unlocked.key, newPassword, ITERATIONS).then(function (pwWrap) {
        var meta = { pwWrap: pwWrap, pinWrap: unlocked.meta.pinWrap || null, pinMeta: unlocked.meta.pinMeta || null };
        return encryptWithKey(unlocked.key, unlocked.data, meta).then(function (newRecord) {
          return { record: newRecord, key: unlocked.key, data: unlocked.data, meta: meta };
        });
      });
    });
  }
  var api = {
    ITERATIONS: ITERATIONS, PIN_ITERATIONS: PIN_ITERATIONS,
    create: create, unlock: unlock, changePassword: changePassword,
    attemptPin: attemptPin, setPin: setPin, removePin: removePin,
    hasPin: hasPin, validPin: validPin, lockoutMs: lockoutMs,
    encryptWithKey: encryptWithKey, decryptWithKey: decryptWithKey,
    deriveKey: deriveKey, isRecord: isRecord, countOf: countOf, metaOf: metaOf,
    bytesToB64: bytesToB64, b64ToBytes: b64ToBytes
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.MSBM_VAULT = api;
})(typeof window !== "undefined" ? window : globalThis);
