// Verificación de las fichas de proyecto: banda de ficha técnica, JSON-LD y navegación.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const page = (p) => (existsSync(join(dist, p)) ? readFileSync(join(dist, p), "utf8") : "");
const checks = [];
const add = (name, ok) => checks.push({ name, ok });

for (const [label, path] of [["ES", "proyectos/compra-alimentacion/index.html"], ["EN", "en/proyectos/compra-alimentacion/index.html"]]) {
  const html = page(path);
  add(`${label}: ficha construida`, html.length > 0);
  add(`${label}: banda de ficha técnica`, html.includes("ficha-tecnica"));
  add(`${label}: JSON-LD de proyecto`, html.includes('"@type":"CreativeWork"') || html.includes('"@type": "CreativeWork"'));
  add(`${label}: navegación a otro proyecto`, html.includes("project-next"));
  add(`${label}: stack dentro de la ficha`, html.includes("ficha-tecnica") && html.includes("FastAPI"));
}

const failed = checks.filter((c) => !c.ok);
for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
console.log(`\n${checks.length - failed.length}/${checks.length} comprobaciones`);
process.exit(failed.length === 0 ? 0 : 1);
