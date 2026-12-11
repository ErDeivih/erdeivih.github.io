// Utilidades compartidas por los tests de datos: lectura del HTML construido, JSON de resultados,
// formato de cifras idéntico al de la web y tramos de código del script.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const dist = join(root, "dist");
export const page = (p) => (existsSync(join(dist, p)) ? readFileSync(join(dist, p), "utf8") : "");
export const resultados = JSON.parse(readFileSync(join(root, "src/data/analisis-resultados.json"), "utf8"));
export const script = readFileSync(join(root, "scripts/analisis-datos.py"), "utf8");
export const scriptUrl = "https://github.com/ErDeivih/erdeivih.github.io/blob/main/scripts/analisis-datos.py";

export function formato(idioma) {
  const local = idioma === "es" ? "es-ES" : "en-GB";
  const num = (x, d = 0) =>
    new Intl.NumberFormat(local, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" })
      .format(x).replace("-", "−");
  return {
    num,
    pct: (x, d = 1) => `${num(x, d)} %`,
    signo: (x, d = 2) => `${x >= 0 ? "+" : ""}${num(x, d)}`,
    rango: (par, d = 2) => `${num(par[0], d)}–${num(par[1], d)}`,
  };
}

// Tramos «# ficha: nombre» … «# fin ficha» del script, sin la sangría común.
export function fragmento(nombre) {
  const lineas = script.split(/\r?\n/);
  const inicio = lineas.findIndex((l) => l.trim() === `# ficha: ${nombre}`);
  if (inicio < 0) throw new Error(`sin fragmento ${nombre}`);
  const fin = lineas.findIndex((l, i) => i > inicio && l.trim() === "# fin ficha");
  const cuerpo = lineas.slice(inicio + 1, fin);
  const sangria = Math.min(...cuerpo.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return cuerpo.map((l) => l.slice(sangria)).join("\n").trim();
}

export const sinEntidades = (html) =>
  html.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;|&#34;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&");

// Texto visible, sin etiquetas, con espacios normalizados.
export const texto = (html) => sinEntidades(html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");

export function informe(checks) {
  const failed = checks.filter((c) => !c.ok);
  for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
  console.log(`\n${checks.length - failed.length}/${checks.length} comprobaciones`);
  process.exit(failed.length === 0 ? 0 : 1);
}
