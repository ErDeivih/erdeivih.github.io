// Verificación del rediseño: tema oscuro, tipografía nueva, motion y estructura.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const read = (p) => (existsSync(join(dist, p)) ? readFileSync(join(dist, p), "utf8") : "");
const checks = [];
const add = (name, ok) => checks.push({ name, ok });

const home = read("index.html");
const enHome = read("en/index.html");

const cssDir = join(dist, "_astro");
const css = existsSync(cssDir)
  ? readdirSync(cssDir).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(cssDir, f), "utf8")).join("\n")
  : "";

add("tema: fondo oscuro en los tokens", css.includes("#08090c"));
add("tema: acento lima", css.toLowerCase().includes("#c6f24e"));
add("tema: fuera Arial Black", !css.includes("Arial Black"));
add("tipografía: Space Grotesk cargada", css.includes("Space Grotesk"));
add("layout: theme-color oscuro", home.includes('name="theme-color" content="#08090c"'));
add("home: capa aurora", home.includes("aurora"));
add("home: titular con revelado por líneas", home.includes("hero-line"));
add("home: barra de progreso de scroll", home.includes("progress-bar"));
add("home: rejilla bento de proyectos", home.includes("bento"));
add("home: foco de luz con el puntero", home.includes("spotlight"));
add("EN: mismo rediseño", enHome.includes("aurora") && enHome.includes("bento"));
add("a11y: motion respeta prefers-reduced-motion", css.includes("prefers-reduced-motion"));

const failed = checks.filter((c) => !c.ok);
for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
console.log(`\n${checks.length - failed.length}/${checks.length} comprobaciones`);
process.exit(failed.length === 0 ? 0 : 1);
