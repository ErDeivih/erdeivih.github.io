// QA estático del sitio construido: enlaces internos, anclas, alt, h1 único y JSON-LD válido.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) out.push(...walk(p));
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
}

const pages = walk(dist);
const problems = [];
const ids = new Map();
const html = new Map();

for (const path of pages) {
  const text = readFileSync(path, "utf8");
  html.set(path, text);
  const set = new Set();
  for (const m of text.matchAll(/\sid="([^"]+)"/g)) set.add(m[1]);
  ids.set(path, set);
}

const resolve = (from, href) => {
  const clean = href.split("#")[0].split("?")[0];
  if (!clean) return from;
  if (clean.startsWith("/")) {
    const p = join(dist, clean);
    return clean.endsWith("/") ? join(p, "index.html") : existsSync(p) && statSync(p).isDirectory() ? join(p, "index.html") : p;
  }
  return null;
};

for (const [path, text] of html) {
  const rel = relative(dist, path).replace(/\\/g, "/");
  const h1 = (text.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) problems.push(`${rel}: ${h1} etiquetas h1`);

  for (const m of text.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt="/.test(m[0])) problems.push(`${rel}: imagen sin alt -> ${m[0].slice(0, 70)}`);
  }

  for (const m of text.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)) {
    const href = m[1];
    if (/^(https?:|mailto:|javascript:)/.test(href)) continue;
    const target = resolve(path, href);
    if (target === null) { problems.push(`${rel}: enlace relativo -> ${href}`); continue; }
    if (!existsSync(target)) { problems.push(`${rel}: destino inexistente -> ${href}`); continue; }
    const anchor = href.includes("#") ? href.split("#")[1] : "";
    if (anchor) {
      const targetIds = ids.get(target);
      if (targetIds && !targetIds.has(anchor)) problems.push(`${rel}: ancla inexistente -> ${href}`);
    }
  }

  for (const m of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { problems.push(`${rel}: JSON-LD inválido`); }
  }
}

console.log(`páginas: ${pages.length}`);
for (const p of problems.slice(0, 25)) console.log("FALLO " + p);
console.log(`\nproblemas: ${problems.length}`);
process.exit(problems.length === 0 ? 0 : 1);
