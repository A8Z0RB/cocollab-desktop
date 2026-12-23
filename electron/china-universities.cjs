/**
 * Official China Higher Education Institutions Catalog (教育部全国普通高等学校名单 + 军队院校 + 港澳台主要高校)
 * Source data derived from roy-tian/cn-universities (MIT License).
 */

const fs = require("node:fs");
const path = require("node:path");

const RAW_ROWS = JSON.parse(
  fs.readFileSync(path.join(__dirname, "china-universities.json"), "utf8")
);

function canonKey(str) {
  return String(str || "")
    .trim()
    .replace(/\(/g, "（")
    .replace(/\)/g, "）")
    .replace(/\s+/g, "");
}

const CHINA_UNIVERSITIES = RAW_ROWS.map((r) => ({
  name: r[0],
  province: r[1] || "",
  city: r[2] || "",
  level: r[3] || "",
  py: (r[4] || "").toLowerCase(),
  aliases: r[5] || "",
  _key: canonKey(r[0]),
}));

const BY_CANON_KEY = new Map();
for (const item of CHINA_UNIVERSITIES) {
  BY_CANON_KEY.set(item._key, item.name);
}

function normalizeOfficialSchool(input) {
  const key = canonKey(input);
  if (!key) return "";
  return BY_CANON_KEY.get(key) || "";
}

function isOfficialChinaSchool(input) {
  return Boolean(normalizeOfficialSchool(input));
}

function getRawSchoolCatalogRows() {
  return RAW_ROWS;
}

module.exports = {
  CHINA_UNIVERSITIES,
  normalizeOfficialSchool,
  isOfficialChinaSchool,
  getRawSchoolCatalogRows,
};
