// Verificación de la portada: posicionamiento de IA, sin telemetría decorativa y Fondo Popular al frente.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const page = (p) => (existsSync(join(dist, p)) ? readFileSync(join(dist, p), "utf8") : "");
const checks = [];
const add = (name, ok) => checks.push({ name, ok });

const home = page("index.html");
const en = page("en/index.html");

add("home construida", home.length > 0);
add("hero: marquesina", home.includes("marquee-track"));
add("hero: perfil IA y datos, sin hablar de empleo", home.includes("Ingeniero de IA y datos") && !home.includes("Buscando primera oportunidad") && !/freelance/i.test(home));
add("hero: OpoFuente destacado", home.includes("Proyecto principal") && home.includes("OpoFuente"));
add("hero: sin banda de telemetría", !home.includes("PROYECTOS DOCUMENTADOS") && !home.includes("proyectos documentados"));
add("portada: sin sección Método genérica", !home.includes('id="metodo"'));
add("portada: sección de IA en el trabajo", home.includes('id="ia"'));
add("portada: cuatro capítulos", (home.match(/class="capitulo/g) || []).length === 4);
add("portada: orden OpoFuente, CDMPLab, Fondo Popular, Merke", (() => { const c = home.split('id="capitulos"')[1] ?? ""; const i = ["Opofuente", "CDMPLab", "Fondo Popular", "Merke"].map((n) => c.indexOf(n)); return i.every((x) => x >= 0) && i.every((x, k) => k === 0 || x > i[k - 1]); })());
add("portada: sin proyectos retirados", !/airport|RadioPV|chollos|genealog/i.test(home));
add("agent-first: llms.txt", existsSync(join(dist, "llms.txt")));
add("agent-first: JSON-LD", home.includes("application/ld+json"));
add("EN: hero traducido", en.includes("Main project") && en.includes("OpoFuente") && en.includes("How I use AI"));

const failed = checks.filter((c) => !c.ok);
for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
console.log(`\n${checks.length - failed.length}/${checks.length} comprobaciones`);
process.exit(failed.length === 0 ? 0 : 1);