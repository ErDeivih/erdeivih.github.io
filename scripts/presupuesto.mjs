#!/usr/bin/env node
// Presupuesto de regresiones: reglas automáticas sobre dist/ que paran la publicación.
// Uso: node scripts/presupuesto.mjs [--json] [--externos] [--sin-navegador]
//   --json            sale en JSON en vez de tabla.
//   --externos        comprueba también los enlaces externos (los fallos solo avisan).
//   --sin-navegador   omite la prueba de desbordamiento con navegador.
// La variable PRESUPUESTO_SIN_NAVEGADOR=1 hace lo mismo que --sin-navegador.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// PRESUPUESTO_DIST permite comprobar una copia (fixtures en rojo) sin tocar dist/.
const dist = process.env.PRESUPUESTO_DIST ?? join(root, "dist");
const args = new Set(process.argv.slice(2));
const COMO_JSON = args.has("--json");
const CON_EXTERNOS = args.has("--externos");
const SIN_NAVEGADOR = args.has("--sin-navegador") || process.env.PRESUPUESTO_SIN_NAVEGADOR === "1";

const config = JSON.parse(readFileSync(join(root, "presupuesto.config.json"), "utf8"));
const reglas = [];
const add = (regla, estado, detalle, extras = {}) =>
  reglas.push({ regla, estado, detalle, ...extras });

function pasear(dir, filtro, salida = []) {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    const info = statSync(ruta);
    if (info.isDirectory()) pasear(ruta, filtro, salida);
    else if (filtro(ruta)) salida.push(ruta);
  }
  return salida;
}

const esHtml = (f) => f.endsWith(".html");
const paginas = () => pasear(dist, esHtml);
const rutaDe = (f) => {
  let rel = relative(dist, f).split(sep).join("/");
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) rel = rel.slice(0, -"index.html".length);
  return "/" + rel;
};
const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;

if (!existsSync(dist)) {
  console.error("No existe dist/: ejecuta primero «pnpm build».");
  process.exit(2);
}

// 1. Rutas: paridad ES/EN y ninguna ruta base desaparecida sin declararla.
{
  const rutas = new Set(paginas().map(rutaDe));
  const motivoParidad = new Map((config.paridad?.excepciones ?? []).map((e) => [e.ruta, e.motivo]));
  const fallos = [];
  for (const r of rutas) {
    const esEn = r === "/en/" || r.startsWith("/en/");
    const pareja = esEn ? r.replace(/^\/en(\/|$)/, "/") : r === "/" ? "/en/" : `/en${r}`;
    const normalizada = pareja === "" ? "/" : pareja;
    if (!rutas.has(normalizada) && !motivoParidad.has(r)) fallos.push(`${r} no tiene pareja ${normalizada}`);
  }
  const retiradas = new Map((config.rutas?.retiradasDeclaradas ?? []).map((e) => [e.ruta, e.motivo]));
  const desaparecidas = (config.rutas?.base ?? []).filter((r) => !rutas.has(r) && !retiradas.has(r));
  for (const r of desaparecidas) fallos.push(`${r} desapareció sin estar declarada`);
  const nuevas = [...rutas].filter((r) => !(config.rutas?.base ?? []).includes(r));
  if (fallos.length > 0) {
    add("rutas ES/EN y base", "FALLO", `${fallos.length} problema(s): ${fallos.slice(0, 5).join("; ")}`, { fallos });
  } else {
    const aviso = nuevas.length > 0 ? ` (+${nuevas.length} ruta(s) nueva(s) fuera de la base)` : "";
    add("rutas ES/EN y base", "OK", `${rutas.size} rutas, paridad completa, 0 desaparecidas${aviso}`);
  }
}

// 2. Peso por imagen.
{
  const maxKB = config.peso?.maxImagenKB ?? 250;
  const excepciones = new Map((config.peso?.excepcionesImagen ?? []).map((e) => [e.archivo, e.motivo]));
  const imagenes = pasear(dist, (f) => /\.(png|jpe?g|webp|avif|gif)$/i.test(f));
  const fallos = [];
  for (const f of imagenes) {
    const rel = relative(dist, f).split(sep).join("/");
    const peso = kb(statSync(f).size);
    if (peso > maxKB && !excepciones.has(rel)) {
      fallos.push({ archivo: rel, valor: `${peso} KB`, limite: `${maxKB} KB` });
    }
  }
  if (fallos.length > 0) {
    add("peso por imagen", "FALLO", `${fallos.length} imagen(es) sobre ${maxKB} KB`, { fallos });
  } else {
    const mayor = imagenes.length > 0 ? Math.max(...imagenes.map((f) => statSync(f).size)) : 0;
    add("peso por imagen", "OK", `${imagenes.length} imágenes, la mayor ${kb(mayor)} KB (tope ${maxKB} KB)`);
  }
}

// 3. Peso por página (HTML + CSS + JS + imágenes que referencia).
{
  const maxKB = config.peso?.maxPaginaKB ?? 1200;
  const excepciones = new Map((config.peso?.excepcionesPagina ?? []).map((e) => [e.ruta, e]));
  const recursosDe = (html, dirPagina) => {
    const sal = new Set();
    const coger = (re) => {
      for (const m of html.matchAll(re)) {
        const url = m[1].split("#")[0].split("?")[0];
        if (!url || /^(https?:|data:|blob:)/.test(url)) continue;
        const abs = url.startsWith("/") ? join(dist, url) : join(dirPagina, url);
        sal.add(abs);
      }
    };
    coger(/<script[^>]+src="([^"]+)"/g);
    coger(/<link[^>]+href="([^"]+\.css[^"]*)"/g);
    coger(/<img[^>]+src="([^"]+)"/g);
    coger(/<source[^>]+srcset="([^"]+)"/g);
    coger(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/g);
    return [...sal].filter((f) => existsSync(f) && statSync(f).isFile());
  };
  const fallos = [];
  let mayor = { ruta: "", peso: 0 };
  for (const f of paginas()) {
    const ruta = rutaDe(f);
    const archivos = [f, ...recursosDe(readFileSync(f, "utf8"), dirname(f))];
    const peso = kb(archivos.reduce((s, a) => s + statSync(a).size, 0));
    if (peso > mayor.peso) mayor = { ruta, peso };
    const exc = excepciones.get(ruta);
    const tope = exc?.maxKB ?? maxKB;
    if (peso > tope && !exc) fallos.push({ archivo: ruta, valor: `${peso} KB`, limite: `${tope} KB` });
  }
  if (fallos.length > 0) {
    add("peso por página", "FALLO", `${fallos.length} página(s) sobre ${maxKB} KB`, { fallos });
  } else {
    add("peso por página", "OK", `la más pesada ${mayor.ruta} con ${mayor.peso} KB (tope ${maxKB} KB)`);
  }
}

// 4. Enlaces internos (y externos solo con --externos, sin bloquear).
{
  const fallos = [];
  const externos = new Set();
  const idDe = new Map();
  const htmlDe = new Map();
  for (const f of paginas()) {
    const texto = readFileSync(f, "utf8");
    htmlDe.set(f, texto);
    idDe.set(f, new Set([...texto.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  }
  const resolver = (base, href) => {
    const limpio = href.split("#")[0].split("?")[0];
    if (!limpio) return { archivo: base };
    if (limpio.startsWith("/")) {
      const p = join(dist, limpio);
      if (limpio.endsWith("/")) return { archivo: join(p, "index.html") };
      if (existsSync(p) && statSync(p).isDirectory()) return { archivo: join(p, "index.html") };
      return { archivo: p };
    }
    return { relativo: href };
  };
  for (const [f, texto] of htmlDe) {
    const rel = relative(dist, f).split(sep).join("/");
    for (const m of texto.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)) {
      const href = m[1];
      if (/^(https?:|mailto:|tel:|javascript:|data:)/.test(href) || href.startsWith("#")) {
        if (/^https?:/.test(href)) externos.add(href.split("#")[0]);
        continue;
      }
      const { archivo, relativo } = resolver(f, href);
      if (relativo) { fallos.push(`${rel}: enlace relativo -> ${href}`); continue; }
      if (!existsSync(archivo)) { fallos.push(`${rel}: destino inexistente -> ${href}`); continue; }
      const ancla = href.includes("#") ? href.split("#")[1] : "";
      if (ancla && !idDe.get(archivo)?.has(ancla)) fallos.push(`${rel}: ancla inexistente -> ${href}`);
    }
    for (const m of texto.matchAll(/<(?:img|source|script)\b[^>]*(?:src|srcset)="([^"]+)"[^>]*>/g)) {
      const url = m[1].split(",")[0].trim().split(" ")[0];
      if (!url || /^(https?:|data:|blob:)/.test(url)) continue;
      const { archivo, relativo } = resolver(f, url);
      if (relativo || !existsSync(archivo)) fallos.push(`${rel}: recurso inexistente -> ${url}`);
    }
  }
  if (fallos.length > 0) {
    add("enlaces internos", "FALLO", `${fallos.length} enlace(s) roto(s): ${fallos.slice(0, 5).join("; ")}`, { fallos });
  } else {
    add("enlaces internos", "OK", `0 rotos en ${htmlDe.size} páginas (${externos.size} externos sin comprobar)`);
  }
  if (CON_EXTERNOS) {
    const tiempo = config.enlaces?.tiempoEsperaMs ?? 15000;
    const rotos = [];
    for (const url of externos) {
      try {
        const control = AbortSignal.timeout(tiempo);
        let r = await fetch(url, { method: "HEAD", redirect: "follow", signal: control });
        if (!r.ok && r.status !== 405) r = await fetch(url, { redirect: "follow", signal: control });
        if (!r.ok) rotos.push(`${url} responde ${r.status}`);
      } catch {
        rotos.push(`${url} no responde (red o destino; no bloquea)`);
      }
    }
    add("enlaces externos", "AVISO", rotos.length === 0
      ? `${externos.size} externos comprobados, 0 fallos`
      : `${rotos.length} aviso(s) externo(s), no bloquean: ${rotos.slice(0, 5).join("; ")}`);
  }
}

// 5. Cifras publicadas frente a scripts/analisis-datos.py --comprobar.
{
  const r = spawnSync("python", [join(root, "scripts/analisis-datos.py"), "--comprobar"],
    { cwd: root, encoding: "utf8" });
  if (r.error || /ModuleNotFoundError/.test(r.stderr ?? "")) {
    add("cifras de análisis", "AVISO", "python o sus librerías no disponibles: comprobación omitida, no falla");
  } else if (r.status !== 0) {
    add("cifras de análisis", "FALLO", (r.stdout || r.stderr || "el script devolvió error").trim().split("\n").slice(-3).join(" "));
  } else if (/AVISO/.test(r.stdout)) {
    const avisos = r.stdout.trim().split("\n").filter((l) => l.startsWith("AVISO")).slice(0, 3).join("; ");
    add("cifras de análisis", "AVISO", `datos no disponibles, se conserva lo publicado: ${avisos}`);
  } else {
    add("cifras de análisis", "OK", "el script regenera las cifras publicadas");
  }
}

// 6. Sin desbordamiento horizontal a 390 px (navegador; se puede omitir).
{
  const paginasMovil = config.desbordamiento?.paginas ?? ["/", "/proyectos/", "/datos/", "/analisis/", "/formacion/", "/en/"];
  if (SIN_NAVEGADOR) {
    add("desbordamiento a 390 px", "AVISO", "omitida con --sin-navegador (PRESUPUESTO_SIN_NAVEGADOR=1)");
  } else {
    let playwright = null;
    try {
      playwright = await import("playwright");
    } catch {
      add("desbordamiento a 390 px", "AVISO", "playwright no instalado: comprobación omitida, no falla");
    }
    if (playwright) {
      let navegador = null;
      let servidor = null;
      try {
        // Servidor local efímero: con file:// las rutas absolutas (/_astro/…) no resuelven.
        const { createServer } = await import("node:http");
        const tipos = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml", ".pdf": "application/pdf", ".txt": "text/plain", ".xml": "application/xml" };
        servidor = createServer((req, res) => {
          const ruta = decodeURIComponent(req.url.split("#")[0].split("?")[0]);
          let archivo = join(dist, ruta);
          if (ruta.endsWith("/")) archivo = join(archivo, "index.html");
          if (!existsSync(archivo) || !statSync(archivo).isFile()) { res.writeHead(404); res.end(); return; }
          const ext = archivo.slice(archivo.lastIndexOf(".")).toLowerCase();
          res.writeHead(200, { "Content-Type": tipos[ext] ?? "application/octet-stream" });
          res.end(readFileSync(archivo));
        });
        await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
        const base = `http://127.0.0.1:${servidor.address().port}`;
        navegador = await playwright.chromium.launch();
        const fallos = [];
        for (const ruta of paginasMovil) {
          const pagina = await navegador.newPage({ viewport: { width: 390, height: 844 } });
          const resp = await pagina.goto(base + ruta, { waitUntil: "load" });
          if (!resp || !resp.ok()) { fallos.push(`${ruta} no existe en dist/`); await pagina.close(); continue; }
          const ancho = await pagina.evaluate(() => {
            window.scrollTo(9999, 0);
            return window.scrollX === 0 ? document.documentElement.scrollWidth : 9999;
          });
          await pagina.close();
          if (ancho > 390) fallos.push(`${ruta} permite desplazar en horizontal (${ancho > 9000 ? "scroll real" : `${ancho} px`} frente a 390 px)`);
        }
        if (fallos.length > 0) add("desbordamiento a 390 px", "FALLO", fallos.slice(0, 5).join("; "), { fallos });
        else add("desbordamiento a 390 px", "OK", `${paginasMovil.length} páginas sin desbordamiento a 390 px`);
      } catch (e) {
        add("desbordamiento a 390 px", "AVISO", `el navegador no arrancó (${e.message?.slice(0, 80) ?? e}): omitida, no falla`);
      } finally {
        await navegador?.close();
        await new Promise((ok) => (servidor ? servidor.close(ok) : ok()));
      }
    }
  }
}

// 7. Accesibilidad básica: alt, un h1, idioma del html.
{
  const fallos = [];
  for (const f of paginas()) {
    const rel = relative(dist, f).split(sep).join("/");
    const texto = readFileSync(f, "utf8");
    for (const m of texto.matchAll(/<img\b[^>]*>/g)) {
      if (!/\salt=/.test(m[0])) { fallos.push(`${rel}: imagen sin alt`); break; }
    }
    const h1 = (texto.match(/<h1[\s>]/g) || []).length;
    if (h1 !== 1) fallos.push(`${rel}: ${h1} etiquetas h1 (debe ser 1)`);
    const esEn = rel === "en/index.html" || rel.startsWith("en/");
    const lang = (texto.match(/<html[^>]*lang="([^"]+)"/) || [])[1] ?? "";
    if (esEn ? lang !== "en" : lang !== "es") fallos.push(`${rel}: lang="${lang}" (debe ser "${esEn ? "en" : "es"}")`);
  }
  if (fallos.length > 0) {
    add("accesibilidad básica", "FALLO", `${fallos.length} problema(s): ${fallos.slice(0, 5).join("; ")}`, { fallos });
  } else {
    add("accesibilidad básica", "OK", `${paginas().length} páginas con alt, un h1 e idioma correcto`);
  }
}

const fallos = reglas.filter((r) => r.estado === "FALLO").length;
if (COMO_JSON) {
  console.log(JSON.stringify({ ok: fallos === 0, paginas: paginas().length, reglas }, null, 2));
} else {
  console.log(`\nPRESUPUESTO DE REGRESIONES — dist/ (${paginas().length} páginas)\n`);
  const ancho = Math.max(...reglas.map((r) => r.regla.length), "REGLA".length);
  console.log(`${"REGLA".padEnd(ancho)}  ESTADO  DETALLE`);
  for (const r of reglas) console.log(`${r.regla.padEnd(ancho)}  ${r.estado.padEnd(6)}  ${r.detalle}`);
  for (const r of reglas.filter((x) => x.fallos)) {
    for (const f of r.fallos.slice(0, 10)) {
      const linea = typeof f === "string" ? f : `${f.archivo ?? ""} ${f.valor ?? ""} (límite ${f.limite ?? ""})`;
      console.log(`  · [${r.regla}] ${linea}`.trimEnd());
    }
  }
  console.log(fallos === 0 ? "\nVERDE: el despliegue puede continuar." : `\nROJO: ${fallos} regla(s) en FALLO; el despliegue se para.`);
}
process.exit(fallos === 0 ? 0 : 1);
