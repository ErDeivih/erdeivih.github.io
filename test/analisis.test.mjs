// Verificación de /analisis/: las cifras de la página salen del JSON que escribe el script,
// el código mostrado es un tramo real del script y el script está enlazado.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { page, resultados as R, root, script, scriptUrl, formato, fragmento, sinEntidades, texto, informe } from "./_comun.mjs";

const checks = [];
const add = (name, ok) => checks.push({ name, ok: Boolean(ok) });

const html = { es: page("analisis/index.html"), en: page("en/analisis/index.html") };
const c = R.cobertura;
const v = R.ventaja;
const cl = v.regiones["castilla-leon"];
const ex = v.regiones.extremadura;
const t = (nombre) => c.temporadas.find((x) => x.temporada === nombre);

for (const idioma of ["es", "en"]) {
  const L = idioma.toUpperCase();
  const f = formato(idioma);
  const h = html[idioma];
  const visible = texto(h);
  const fr = (x) => `${f.num(x.completas)} / ${f.num(x.ediciones)}`;
  const tiene = (nombre, cadena) => add(`${L}: ${nombre}`, visible.includes(cadena));

  add(`${L}: página construida`, h.length > 0);
  add(`${L}: dos análisis con datos reales`, (h.match(/class="analisis-item/g) || []).length === 2);
  add(`${L}: dato destacado, límites y código por análisis`,
    (h.match(/class="analisis-dato /g) || []).length === 2 && (h.match(/class="analisis-limites /g) || []).length === 2 && (h.match(/class="analisis-codigo /g) || []).length === 2);
  add(`${L}: pie de figura con n y fuente`, (h.match(/<figcaption class="mt-3/g) || []).length === 2);
  add(`${L}: JSON-LD ItemList`, h.includes('"@type":"ItemList"') || h.includes('"@type": "ItemList"'));

  // Cobertura: cifras del JSON con su denominador.
  tiene("cobertura global", `${f.pct(c.porcentaje)}`);
  tiene("206 / 867", fr({ completas: c.completas, ediciones: c.ediciones }));
  tiene("sobre lo recuperable", f.pct(c.porcentaje_recuperables));
  tiene("sobre temporadas cerradas", f.pct(c.porcentaje_cerradas));
  tiene("mejor temporada (n ≥ 30)", `${c.mejor.temporada} (${fr(c.mejor)}, ${f.pct(c.mejor.porcentaje)})`);
  tiene("2020-21 casi empatada", `${fr(t("2020-21"))}, ${f.pct(t("2020-21").porcentaje)}`);
  tiene("2012-13 con n pequeña", `${fr(t("2012-13"))} (${f.pct(t("2012-13").porcentaje)})`);
  tiene("2019-20 la peor", `${fr(c.peor)} (${f.pct(c.peor.porcentaje)})`);

  // Ventaja de local: estimación, intervalo y n.
  tiene("ventaja CyL con intervalo", `${f.signo(cl.ventaja)} (${f.rango(cl.intervalo)})`);
  tiene("ventaja Extremadura con intervalo", `${f.signo(ex.ventaja)} (${f.rango(ex.intervalo)})`);
  tiene("diferencia entre federaciones con intervalo", `${f.signo(v.resta.valor)} (${idioma === "es" ? "IC 95 %: de" : "95 % CI:"} ${f.num(v.resta.intervalo[0], 2)} ${idioma === "es" ? "a" : "to"} ${f.num(v.resta.intervalo[1], 2)})`);
  tiene("n de partidos", `${f.num(cl.partidos)} `);
  tiene("n de grupos", `${cl.grupos} `);

  // Nada de lo retirado.
  add(`${L}: sin análisis sintéticos como conclusiones`, !/1[,.]89|1[.,]331|xG explica|goles, xG/.test(visible));
  add(`${L}: bloque de ejercicios sintéticos aparte`, h.includes("analisis-sinteticos"));
  add(`${L}: sin la conclusión falsa de cobertura`, !/(la 2020-21 es la más completa|2020-21 is the most complete|temporadas recientes bajan|Recent seasons are lower)/.test(visible));
  add(`${L}: sin «No es mi especialidad»`, !/No es mi especialidad|not my speciality/i.test(visible));

  // Código: cada tramo mostrado es un fragmento del script, tal cual.
  const bloques = [...h.matchAll(/<figure class="analisis-codigo[\s\S]*?<code>([\s\S]*?)<\/code>/g)].map((m) => sinEntidades(m[1]));
  add(`${L}: dos bloques de código`, bloques.length === 2);
  add(`${L}: código de cobertura = fragmento del script`, bloques[0]?.trim() === fragmento("cobertura"));
  add(`${L}: código de ventaja = fragmentos del script`, bloques[1]?.trim() === `${fragmento("bootstrap")}\n\n${fragmento("ventaja")}`);
  add(`${L}: enlaza el script completo`, h.includes(`href="${scriptUrl}"`));
  add(`${L}: muestra el comando`, visible.includes("python scripts/analisis-datos.py"));
}

add("ES: cifra 23,8 %", html.es.includes("23,8 %"));
add("EN: cifra 23.8 %", html.en.includes("23.8 %"));

// Móvil 390 px: tablas con scroll interno y rejilla sin mínimo impuesto.
const css = readFileSync(join(root, "src/styles/global.css"), "utf8");
const lista = readFileSync(join(root, "src/components/AnalisisLista.astro"), "utf8");
add("CSS: tablas de .prose-content con scroll interno", /\.prose-content table \{[^}]*overflow-x:\s*auto/.test(css));
add("CSS: rejilla de AnalisisLista con minmax(0,…)", lista.includes("minmax(0,1.05fr)") && lista.includes("minmax(0,0.95fr)"));

// El JSON es coherente y el script lo reproduce (si no hay datos locales, reutiliza lo guardado).
add("JSON: temporadas suman el total declarado", c.temporadas.reduce((s, x) => s + x.completas, 0) === c.completas && c.temporadas.reduce((s, x) => s + x.ediciones, 0) === c.ediciones);
add("JSON: ninguna temporada con n ≥ 30 supera la mejor", c.temporadas.filter((x) => x.ediciones >= c.muestra_minima).every((x) => x.porcentaje <= c.mejor.porcentaje));
add("JSON: intervalos de ventaja sin cero y resta en el borde", cl.intervalo[0] > 0 && ex.intervalo[0] > 0 && v.resta.intervalo[0] > -0.01 && v.resta.intervalo[1] > 0.15);
add("JSON: resta con 100.000 réplicas, semilla fija y contraste delta", v.replicas_resta === 100000 && v.semilla === 2026 && v.resta.delta[0] > -0.01 && v.resta.delta[1] > 0.15);
add("JSON: conjunta y excluidos de la ventaja", v.conjunta.partidos === cl.partidos + ex.partidos && v.excluidos.programados + v.excluidos.desconocido > 0);
add("script: sin rutas absolutas de disco", !/[A-Za-z]:[\\/]/.test(script));
const comprobar = spawnSync("python", [join(root, "scripts/analisis-datos.py"), "--comprobar"], { cwd: root, encoding: "utf8" });
const sinPython = comprobar.error !== undefined || /ModuleNotFoundError/.test(comprobar.stderr ?? "");
if (sinPython) console.log("AVISO  python o sus librerías (numpy, pandas, matplotlib) no disponibles: se omite --comprobar");
add("script --comprobar: reproduce el JSON publicado", sinPython || comprobar.status === 0);

informe(checks);
