#!/usr/bin/env node
// Fails if any installed package (direct or indirect) has a licence the product cannot ship with.
// The rule carried over from the engine: Apache-2.0 / MIT and other permissive licences only;
// nothing AGPL. GPL, SSPL and other copyleft or "source available" licences are refused too.
// Run: npm run licences            (also part of npm run check)
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? ".");
const ALLOWED = new Set([
  "MIT", "MIT-0", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "Apache-2.0", "Unlicense",
  "CC0-1.0", "CC-BY-4.0", "BlueOak-1.0.0", "Python-2.0", "Zlib", "OFL-1.1", "WTFPL",
  // Weak copyleft limited to the file itself; fine for unmodified npm dependencies.
  "MPL-2.0",
  // sharp's prebuilt image library (used by next/image): LGPL, dynamically linked, unmodified.
  "LGPL-3.0-or-later",
]);
const REFUSED = /AGPL|(^|[^L])GPL|SSPL|BUSL|Commons-Clause|Elastic|CC-BY-NC/i;
// Packages whose licence field is missing or non-standard, checked by hand.
const REVIEWED = { };

function licenceOf(pkg) {
  let l = pkg.license ?? pkg.licenses;
  if (Array.isArray(l)) l = l.map((x) => (typeof x === "string" ? x : x.type)).join(" OR ");
  if (l && typeof l === "object") l = l.type;
  return typeof l === "string" ? l.trim() : "";
}

function acceptable(expr) {
  // "(MIT OR Apache-2.0)" is fine if any alternative is allowed; "A AND B" needs both.
  const clean = expr.replace(/[()]/g, " ").trim();
  if (/\sOR\s/i.test(clean)) return clean.split(/\s+OR\s+/i).some((p) => acceptable(p));
  if (/\sAND\s/i.test(clean)) return clean.split(/\s+AND\s+/i).every((p) => acceptable(p));
  return ALLOWED.has(clean);
}

const seen = new Map();
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith(".")) continue;
    const full = path.join(dir, name);
    if (name.startsWith("@")) { walk(full); continue; }
    const pj = path.join(full, "package.json");
    if (fs.existsSync(pj)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pj, "utf8"));
        if (pkg.name && pkg.version) seen.set(`${pkg.name}@${pkg.version}`, licenceOf(pkg));
      } catch { /* not a package */ }
    }
    walk(path.join(full, "node_modules"));
  }
}
walk(path.join(root, "node_modules"));

const bad = [];
const unknown = [];
for (const [id, lic] of [...seen].sort()) {
  const name = id.slice(0, id.lastIndexOf("@"));
  if (REVIEWED[name]) continue;
  if (!lic) unknown.push(id);
  else if (REFUSED.test(lic) && !acceptable(lic)) bad.push(`${id}: ${lic}`);
  else if (!acceptable(lic)) unknown.push(`${id}: ${lic}`);
}

console.log(`Checked ${seen.size} packages.`);
if (unknown.length) console.log(`\nNot on the allowed list (check by hand, then add to REVIEWED or ALLOWED):\n  ${unknown.join("\n  ")}`);
if (bad.length) {
  console.error(`\nRefused licences:\n  ${bad.join("\n  ")}`);
  process.exit(1);
}
if (unknown.length && process.env.STRICT_LICENCES === "1") process.exit(1);
console.log(bad.length || unknown.length ? "" : "All licences are on the allowed list.");
