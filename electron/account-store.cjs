const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function accountStore(file, storage) {
  function requireEncryption() {
    if (!storage.isEncryptionAvailable() || storage.getSelectedStorageBackend?.() === "basic_text") {
      throw new Error("系统安全存储不可用，未保存登录信息");
    }
  }
  function save(account) {
    requireEncryption();
    const {apiKeyEnc, ...payload} = account;
    const ciphertext = storage.encryptString(JSON.stringify(payload)).toString("base64");
    fs.mkdirSync(path.dirname(file), {recursive:true});
    const tmp = file + "." + randomUUID() + ".tmp";
    try {
      fs.writeFileSync(tmp, JSON.stringify({version:2, ciphertext}), {mode:0o600, flag:"wx"});
      fs.renameSync(tmp, file);
    } finally {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    }
  }
  function read() {
    if (!fs.existsSync(file)) return null;
    requireEncryption();
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    const decrypt = value => storage.decryptString(Buffer.from(value, "base64"));
    if (data.version === 2) return JSON.parse(decrypt(data.ciphertext));
    if (data.apiKeyEnc) data.apiKey = decrypt(data.apiKeyEnc);
    if (!data.apiKey) throw new Error("无法迁移登录信息");
    delete data.apiKeyEnc;
    // Old desktop versions also stored individual free channel credentials.
    if (data.groupKeys?.["free-auto"]) {
      for (const id of Object.keys(data.groupKeys)) {
        if (id === "web-proxy" || (id.startsWith("free-") && id !== "free-auto")) delete data.groupKeys[id];
      }
    }
    save(data);
    return data;
  }
  return {read,save};
}
module.exports = { accountStore };
