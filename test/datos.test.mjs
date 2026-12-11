// Verificación de las fichas de datos: estructura, aviso de datos reales y cifras que coinciden
// con el JSON que escribe scripts/analisis-datos.py. Nada de literales: si el script cambia, cambia lo esperado.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { page, resultados as R, root, scriptUrl, formato, fragmento, sinEntidades, texto, informe } from "./_comun.mjs";

const checks = [];
const add = (name, ok) => checks.push({ name, ok: Boolean(ok) });

const secciones = {
  es: ["La pregunta", "Los datos", "Cómo se calcula", "El resultado", "La conclusión", "Qué no puedo afirmar", "Cómo repetirlo"],
  en: ["The question", "The data", "How it is computed", "The result", "The conclusion", "What I cannot claim", "How to repeat it"],
};
// Fragmentos válidos del script, para comparar con el código que enseña cada ficha.
const fragmentos = Object.fromEntries(["pvpc", "f1", "f1-llegan", "futbol"].map((n) => [n, fragmento(n)]));
const fichas = ["data-school-01", "data-school-02", "data-school-03"];
const ruta = (idioma, slug) => `${idioma === "en" ? "en/" : ""}datos/${slug}/index.html`;

for (const idioma of ["es", "en"]) {
  const L = idioma.toUpperCase();
  for (const slug of fichas) {
    const h = page(ruta(idioma, slug));
    const visible = texto(h);
    add(`${L} ${slug}: construida con banda e índice`, h.includes("datos-ficha") && h.includes("ficha-indice"));
    add(`${L} ${slug}: marcada como datos reales`, h.includes("datos-tipo-reales") && visible.includes(idioma === "es" ? "Reales" : "Real"));
    add(`${L} ${slug}: sin aviso de datos sintéticos`, !h.includes("datos-aviso"));
    for (const s of secciones[idioma]) add(`${L} ${slug}: sección «${s}»`, h.includes(`>${s}</h2>`));
    add(`${L} ${slug}: enlaza el script completo`, h.includes(`href="${scriptUrl}"`));
    add(`${L} ${slug}: sin cuerpo en el otro idioma`, idioma === "es" ? !h.includes("The question") : !h.includes("La pregunta"));
    const codigos = [...h.matchAll(/<pre class="fragmento-codigo[\s\S]*?<code>([\s\S]*?)<\/code>/g)].map((m) => sinEntidades(m[1]).trim());
    add(`${L} ${slug}: código mostrado es fragmento del script`, codigos.length > 0 && codigos.every((x) => Object.keys(fragmentos).some((n) => x === fragmentos[n])));
  }
}

function esperadas(idioma) {
  const f = formato(idioma);
  const p = R.pvpc, b = p.barata, c = p.cara, x = R.f1, u = R.futbol, m = u.modalidades, cob = R.cobertura;
  const g = (k, g2) => f.num(u.tramos[k][g2].goles_por_partido, 2);
  return {
    "data-school-01": [
      f.num(p.filas_trimestre), f.num(p.filas), String(p.fechas), f.num(b.media, 2), f.rango(b.intervalo), f.num(p.media, 2),
      f.num(c.media, 2), f.rango(c.intervalo), f.pct(p.diferencia_pct), f.pct(p.sobre_media_pct), f.num(b.cuartiles[1], 2), f.num(b.cuartiles[0], 2),
      `${p.n_por_hora.minimo}`,
      R.sha256.pvpc.slice(0, 12),
    ],
    "data-school-02": [
      f.num(x.filas), f.num(x.unicas), f.num(x.evaluadas), f.num(x.carreras), f.num(x.total), f.num(x.no_clasificados),
      f.pct(x.cuota), f.rango(x.intervalo, 1), f.pct(x.peso_en_parrilla), f.num(x.media_bruta, 2), f.num(x.media_reordenados, 2),
      String(x.duplicadas), String(x.sin_parrilla),
    ],
    "data-school-03": [
      f.num(u.partidos), f.num(u.registrados), f.num(u.fuera), f.pct(u.cobertura_partidos),
      f.num(m.desconocida.partidos), f.num(m.desconocida.goles_por_partido, 2), f.signo(m.desconocida.ventaja),
      f.num(m.sala.partidos), f.num(m.sala.goles_por_partido, 2), f.signo(m.sala.ventaja),
      f.num(m.total.goles_por_partido, 2), f.signo(m.total.ventaja), f.pct(cob.porcentaje), `${f.num(cob.completas)} ${idioma === "es" ? "de" : "of"} ${f.num(cob.ediciones)}`,
      g("base", "inicio"), g("base", "medio"), g("base", "final"), g("aficionados", "inicio"), g("aficionados", "medio"), g("aficionados", "final"),
      f.num(u.tramos.base.final.partidos), f.num(u.tramos.aficionados.final.partidos),
    ],
  };
}

for (const idioma of ["es", "en"]) {
  const L = idioma.toUpperCase();
  const esp = esperadas(idioma);
  for (const slug of fichas) {
    const visible = texto(page(ruta(idioma, slug)));
    const faltan = esp[slug].filter((cadena) => !visible.includes(cadena));
    add(`${L} ${slug}: ${esp[slug].length} cifras del JSON presentes${faltan.length ? ` (faltan: ${faltan.join(" | ")})` : ""}`, faltan.length === 0);
  }
}

// Las cifras erróneas anteriores ya no aparecen (ni como titular ni como cuerpo).
const prohibidas = {
  "data-school-01": [/91 días × 24|91 days × 24/, /270 kWh/, /24 grupos, cada uno con 91|24 groups, each with 91/, /mayor que la que se consigue bajando|larger than what you save/],
  "data-school-02": [/52[,.]3\s?%/, /26\.313 filas tras quitar|26,313 rows after removing/],
  "data-school-03": [/\+0[,.]435/, /se explica, sobre todo, por la mezcla|mostly explained by mixing/],
};
for (const idioma of ["es", "en"]) {
  for (const slug of fichas) {
    const visible = texto(page(ruta(idioma, slug)));
    const malas = prohibidas[slug].filter((re) => re.test(visible));
    add(`${idioma.toUpperCase()} ${slug}: sin cifras erróneas anteriores`, malas.length === 0);
  }
}

// Comprobaciones de fondo sobre el JSON que sostienen frases de las fichas.
const p = R.pvpc, x = R.f1, u = R.futbol;
add("PVPC: los intervalos de 4:00 y 20:00 no incluyen la media del trimestre", p.barata.intervalo[1] < p.media && p.cara.intervalo[0] > p.media);
add("F1: la cuota queda por encima del peso de los no clasificados, con intervalo", x.intervalo[0] > x.peso_en_parrilla);
add("F1: reordenando solo a los que llegan, el movimiento baja", x.media_reordenados < x.media_bruta);
add("Fútbol: el último tercio supera al segundo en los dos grupos (no hay caída al final)",
  ["base", "aficionados"].every((g) => u.tramos[g].final.goles_por_partido > u.tramos[g].medio.goles_por_partido));
add("Fútbol: el total mezcla dos modalidades (sala ≠ resto)", u.modalidades.sala.goles_por_partido > u.modalidades.desconocida.goles_por_partido + 1);
add("Fútbol: modalidades suman el total", u.modalidades.sala.partidos + u.modalidades.desconocida.partidos === u.modalidades.total.partidos);

// Móvil 390 px: la rejilla de la ficha no impone mínimo a la columna de contenido.
const fichaEs = readFileSync(join(root, "src/pages/datos/[slug].astro"), "utf8");
const fichaEn = readFileSync(join(root, "src/pages/[locale]/datos/[slug].astro"), "utf8");
add("fichas: rejilla ES con minmax(0,…)", fichaEs.includes("minmax(0,47rem)") && fichaEs.includes("minmax(0,1fr)"));
add("fichas: rejilla EN con minmax(0,…)", fichaEn.includes("minmax(0,47rem)") && fichaEn.includes("minmax(0,1fr)"));

// Listas: tres fichas, sin duplicar.
const cuenta = (h) => (h.match(/<article class="block border/g) || []).length;
add("EN lista: tres fichas, sin duplicar", cuenta(page("en/datos/index.html")) === 3);
add("ES lista: tres fichas, sin duplicar", cuenta(page("datos/index.html")) === 3);
add("ES lista: muestra datos reales y n", texto(page("datos/index.html")).includes(`Reales · ${formato("es").num(u.partidos)} partidos`));

informe(checks);
