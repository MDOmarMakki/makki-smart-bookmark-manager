/* Private Vault crypto tests — run: node tests/vault.test.js
   Uses Node's WebCrypto (globalThis.crypto), same code path as the browser. */
"use strict";
const assert = require("assert");
const VAULT = require("../lib/vault.js");

const SECRET_TITLE = "আমার গোপন ব্যাংক লিংক 🔒";
const SECRET_URL = "https://secret-bank.example.com/account/12345";
const data = {
  boards: [{
    id: "pb1", name: "Private Vault", icon: "🔒", color: "#14213d",
    bookmarks: [
      { id: "x1", title: SECRET_TITLE, url: SECRET_URL, image: "", tags: ["bank"], note: "গোপন নোট", fav: true, pin: false, createdAt: 1, opens: 0 },
      { id: "x2", title: "Second secret", url: "https://example.com/private-doc", image: "", tags: [], note: "", fav: false, pin: false, createdAt: 2, opens: 0 }
    ]
  }]
};

(async function () {
  assert.ok(VAULT.ITERATIONS >= 310000, "PBKDF2 iterations >= 310,000");

  // create + record shape: salt/iv/ciphertext only, count badge, no plaintext
  const created = await VAULT.create("correct horse battery", data);
  const record = created.record;
  assert.ok(VAULT.isRecord(record), "record shape valid");
  assert.strictEqual(record.v, 2, "v2 wrapped-master-key record");
  assert.strictEqual(record.pwWrap.kdf, "PBKDF2-SHA256");
  assert.strictEqual(record.count, 2, "plaintext count for badge");
  assert.strictEqual(VAULT.b64ToBytes(record.pwWrap.salt).length, 16, "16-byte salt");
  assert.strictEqual(VAULT.b64ToBytes(record.iv).length, 12, "12-byte IV");
  const serialized = JSON.stringify(record);
  assert.ok(!serialized.includes(SECRET_TITLE), "ciphertext record must not contain title");
  assert.ok(!serialized.includes("secret-bank"), "ciphertext record must not contain URL host");
  assert.ok(!serialized.includes("correct horse"), "password never stored");
  assert.ok(!serialized.includes("গোপন নোট"), "ciphertext record must not contain note");

  // unlock roundtrip incl. Bangla + emoji
  const unlocked = await VAULT.unlock(record, "correct horse battery");
  assert.deepStrictEqual(unlocked.data, data, "decrypt roundtrip");
  assert.strictEqual(unlocked.data.boards[0].bookmarks[0].title, SECRET_TITLE);

  // wrong password rejects (AES-GCM auth failure)
  await assert.rejects(() => VAULT.unlock(record, "wrong password"), "wrong password must reject");
  await assert.rejects(() => VAULT.unlock(record, ""), "empty password must reject");

  // re-encrypt with same key: fresh IV, still decrypts
  const record2 = await VAULT.encryptWithKey(unlocked.key, unlocked.data, unlocked.meta);
  assert.notStrictEqual(record2.iv, record.iv, "random IV per save");
  assert.notStrictEqual(record2.data, record.data, "ciphertext changes with IV");
  const again = await VAULT.unlock(record2, "correct horse battery");
  assert.deepStrictEqual(again.data, data);

  // tampered ciphertext rejects
  const tampered = Object.assign({}, record, {
    data: (record.data[0] === "A" ? "B" : "A") + record.data.slice(1)
  });
  await assert.rejects(() => VAULT.unlock(tampered, "correct horse battery"), "tampered ciphertext must reject");

  // password change: old fails, new works, fresh salt, data intact
  const changed = await VAULT.changePassword(record, "correct horse battery", "new passphrase 42");
  assert.notStrictEqual(changed.record.pwWrap.salt, record.pwWrap.salt, "fresh salt on password change");
  await assert.rejects(() => VAULT.unlock(changed.record, "correct horse battery"), "old password must fail after change");
  const relogin = await VAULT.unlock(changed.record, "new passphrase 42");
  assert.deepStrictEqual(relogin.data, data, "data intact after password change");
  await assert.rejects(
    () => VAULT.changePassword(record, "not the password", "whatever123"),
    "change with wrong current password must reject"
  );

  // empty vault roundtrip
  const empty = await VAULT.create("demo1234", { boards: [] });
  assert.strictEqual(empty.record.count, 0);
  assert.deepStrictEqual((await VAULT.unlock(empty.record, "demo1234")).data, { boards: [] });

  console.log("All vault tests passed ✓");
})().catch(function (err) {
  console.error("Vault test FAILED:", err && err.message);
  process.exit(1);
});
