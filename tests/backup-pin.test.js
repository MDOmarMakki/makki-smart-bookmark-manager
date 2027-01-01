/* PIN + encrypted backup + pro core tests — run: node tests/backup-pin.test.js */
"use strict";
const assert = require("assert");
const VAULT = require("../lib/vault.js");
const BACKUP = require("../lib/backup.js");
const MSBM = require("../lib/core.js");

const data = { boards: [{ id: "pb1", name: "Private", icon: "shield", color: "#e4dcff",
  bookmarks: [{ id: "x1", title: "গোপন ব্যাংক", url: "https://secret.example.com/", tags: [], fav: false, pin: false, createdAt: 1, opens: 0 }] }] };

(async function () {
  /* PIN create + unlock */
  assert.ok(VAULT.PIN_ITERATIONS >= 600000, "PIN KDF iterations");
  assert.ok(VAULT.validPin("1234") && VAULT.validPin("123456"));
  assert.ok(!VAULT.validPin("123") && !VAULT.validPin("1234567") && !VAULT.validPin("12a4"));
  const created = await VAULT.create("master password 1", data, "2468");
  assert.ok(VAULT.hasPin(created.record), "pin wrap stored");
  assert.ok(!JSON.stringify(created.record).includes("2468"), "PIN never stored plain");
  const pinOk = await VAULT.attemptPin(created.record, "2468");
  assert.ok(pinOk.ok, "correct PIN unlocks");
  assert.deepStrictEqual(pinOk.data, data);
  assert.strictEqual(pinOk.record.pinMeta.fails, 0, "fails reset on success");

  /* wrong PIN counts + lockout */
  let rec = created.record;
  for (let i = 0; i < 5; i++) {
    const r = await VAULT.attemptPin(rec, "0000");
    assert.ok(!r.ok, "wrong PIN rejected");
    rec = r.record;
  }
  assert.strictEqual(rec.pinMeta.fails, 5);
  assert.ok(rec.pinMeta.lockUntil > Date.now(), "lockout after 5 fails");
  const lockedTry = await VAULT.attemptPin(rec, "2468");
  assert.ok(!lockedTry.ok && lockedTry.locked, "even correct PIN blocked during lockout");
  assert.strictEqual(VAULT.lockoutMs(4), 0);
  assert.strictEqual(VAULT.lockoutMs(5), 60000);
  assert.strictEqual(VAULT.lockoutMs(8), 300000);
  assert.strictEqual(VAULT.lockoutMs(14), 3600000);
  /* password still unlocks during PIN lockout, and PIN survives pw change */
  const pwUnlock = await VAULT.unlock(rec, "master password 1");
  assert.deepStrictEqual(pwUnlock.data, data);
  const changed = await VAULT.changePassword(rec, "master password 1", "master password 2");
  const pinAfter = await VAULT.attemptPin(
    Object.assign({}, changed.record, { pinMeta: { fails: 0, lockUntil: 0 } }), "2468");
  assert.ok(pinAfter.ok, "PIN still works after password change (same master key)");

  /* setPin / removePin */
  const noPin = await VAULT.create("pw number three", data);
  assert.ok(!VAULT.hasPin(noPin.record));
  const withPin = await VAULT.setPin(noPin.record, noPin.key, data, "135790");
  assert.ok(VAULT.hasPin(withPin.record));
  assert.ok((await VAULT.attemptPin(withPin.record, "135790")).ok);
  const removed = await VAULT.removePin(withPin.record, noPin.key, data);
  assert.ok(!VAULT.hasPin(removed.record));
  assert.ok(!(await VAULT.attemptPin(removed.record, "135790")).ok);

  /* legacy v1 record upgrades on unlock */
  const legacyKey = await VAULT.deriveKey("legacy pass", VAULT.b64ToBytes(
    Buffer.from(new Uint8Array(16).fill(7)).toString("base64")), 310000);
  const legacyRecord = await VAULT.encryptWithKey(legacyKey, data, {
    salt: Buffer.from(new Uint8Array(16).fill(7)).toString("base64"), iterations: 310000
  });
  assert.strictEqual(legacyRecord.v, 1);
  const upgraded = await VAULT.unlock(legacyRecord, "legacy pass");
  assert.ok(upgraded.upgraded && upgraded.record.v === 2, "v1 upgraded to v2");
  assert.deepStrictEqual(upgraded.data, data);

  /* encrypted backup roundtrip; vault stays ciphertext inside */
  const state = { version: 2, pages: [{ id: "p1", name: "Work", boards: [
    { id: "b1", name: "Tools", icon: "briefcase", color: "#c9f2dd",
      bookmarks: [MSBM.makeBookmark({ title: "YouTube", url: "https://youtube.com" })] }] }],
    trash: [], activePageId: "p1", settings: { theme: "plum", name: "Omar Makki" } };
  const backupText = await BACKUP.encryptBackup(state, created.record, "backup pass 9");
  assert.ok(BACKUP.isBackupFile(backupText));
  assert.ok(!backupText.includes("youtube.com"), "backup ciphertext hides URLs");
  assert.ok(!backupText.includes("গোপন"), "backup hides private titles");
  assert.ok(!backupText.includes("backup pass"), "backup password not stored");
  const payload = await BACKUP.decryptBackup(backupText, "backup pass 9");
  assert.strictEqual(payload.state.pages[0].boards[0].bookmarks[0].title, "YouTube");
  assert.ok(VAULT.isRecord(payload.vault), "vault record restored as ciphertext");
  assert.ok((await VAULT.attemptPin(payload.vault, "2468")).ok, "restored vault PIN works");
  await assert.rejects(() => BACKUP.decryptBackup(backupText, "wrong pass"), "wrong backup password rejects");
  await assert.rejects(() => BACKUP.encryptBackup(state, null, "short"), "short backup password rejects");

  /* merge logic */
  const current = JSON.parse(JSON.stringify(state));
  const incoming = JSON.parse(JSON.stringify(state));
  incoming.pages[0].boards[0].bookmarks.push(MSBM.makeBookmark({ title: "Gmail", url: "https://mail.google.com" }));
  incoming.pages.push({ id: "p2", name: "Personal", boards: [] });
  let n = 0;
  const merged = BACKUP.mergeState(current, incoming, () => "new" + (++n));
  assert.strictEqual(merged.addedBookmarks, 1, "only new bookmark merged");
  assert.strictEqual(merged.addedPages, 1);
  assert.strictEqual(current.pages[0].boards[0].bookmarks.length, 2);

  /* pro core: duplicates, smart views, migration, notes */
  const pro = { version: 1, pages: [{ id: "p1", name: "Work", boards: [
    { id: "b1", name: "A", color: "#3b82f6", bookmarks: [
      MSBM.makeBookmark({ title: "YT", url: "https://www.youtube.com/", opens: 5, createdAt: 100 }),
      MSBM.makeBookmark({ title: "YouTube again", url: "http://youtube.com", opens: 1, createdAt: 300 }),
      MSBM.makeBookmark({ title: "Plan", kind: "todo", items: [{ text: "call client", done: false }], createdAt: 200 })
    ] }] }], trash: [], settings: { theme: "light" } };
  const dups = MSBM.findDuplicates(pro);
  assert.strictEqual(dups.length, 1, "duplicate group found");
  assert.strictEqual(dups[0].entries.length, 2);
  assert.strictEqual(MSBM.recentlyAdded(pro, 1)[0].bm.title, "YouTube again");
  assert.strictEqual(MSBM.mostOpened(pro, 1)[0].bm.title, "YT");
  assert.strictEqual(MSBM.stats(pro, 3).privateCount, 3);
  assert.strictEqual(MSBM.stats(pro, 3).notes, 1);
  const migrated = MSBM.migrateState(JSON.parse(JSON.stringify(pro)));
  assert.strictEqual(migrated.version, 2);
  assert.strictEqual(migrated.settings.theme, "plum", "v1.2 light theme migrates to plum");
  assert.ok(MSBM.PASTELS.includes(migrated.pages[0].boards[0].color), "board color becomes pastel");
  assert.strictEqual(migrated.settings.lastBackupAt, 0);
  const md = MSBM.exportMarkdown(pro);
  assert.ok(md.includes("**Plan**") && md.includes("- [ ] call client"), "todo in markdown export");
  assert.ok(!MSBM.exportHTML(pro).includes("Plan"), "notes excluded from HTML bookmark export");

  console.log("All PIN + backup + pro tests passed ✓");
})().catch(function (err) {
  console.error("backup-pin test FAILED:", err && err.message);
  process.exit(1);
});
