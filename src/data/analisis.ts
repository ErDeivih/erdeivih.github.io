// Análisis de la página «Datos y análisis». Todos los números salen de analisis-resultados.json, que escribe
// scripts/analisis-datos.py, y el código que se enseña son tramos reales de ese mismo script
// (los marcados con «# ficha: nombre»). Aquí no hay ninguna cifra escrita a mano: si el JSON
// cambia, cambia la página; si una frase deja de ser cierta con los datos nuevos, afirmar() rompe
// la construcción en vez de publicar un texto falso.
import resultados from "./analisis-resultados.json";
import script from "../../scripts/analisis-datos.py?raw";

export type Idioma = "es" | "en";

export const scriptUrl = "https://github.com/ErDeivih/erdeivih.github.io/blob/main/scripts/analisis-datos.py";
export const comandoScript = "python scripts/analisis-datos.py";

export type AnalisisTexto = {
  titulo: string;
  pregunta: string;
  dato: { valor: string; etiqueta: string };
  alt: string;
  pie: string;
  datos: string;
  metodo: string;
  conclusion: string;
  limites: string[];
};

export type Analisis = {
  slug: string;
  imagen: string;
  stack: string[];
  codigo: string;
  es: AnalisisTexto;
  en: AnalisisTexto;
};

export type ProyectoDatos = {
  slug: string;
  es: { titulo: string; linea: string };
  en: { titulo: string; linea: string };
};

export const proyectosDatos: ProyectoDatos[] = [
  {
    slug: "facylf",
    es: { titulo: "Fondo Popular", linea: "Base de datos y web del fútbol federado de Castilla y León: recolección, modelo canónico y cobertura medida." },
    en: { titulo: "Fondo Popular", linea: "Database and web front end for federated football in Castile and León: collection, canonical model and measured coverage." },
  },
  {
    slug: "compra-alimentacion",
    es: { titulo: "Cesta", linea: "Comparador de la compra semanal entre supermercados con precio por unidad y calidad del dato medida." },
    en: { titulo: "Cesta", linea: "Weekly grocery comparison across supermarkets with unit price and measured data quality." },
  },
  {
    slug: "data-school",
    es: { titulo: "Data School", linea: "Portal de datos e IA con datasets con licencia, figuras con procedencia y pruebas detrás de cada cifra." },
    en: { titulo: "Data School", linea: "Data and AI portal with licensed datasets, sourced figures and a test behind every number." },
  },
];

// --- Código real: tramos del script entre «# ficha: nombre» y «# fin ficha» ---

const lineas = script.split(/\r?\n/);

export function fragmento(nombre: string): string {
  const inicio = lineas.findIndex((l) => l.trim() === `# ficha: ${nombre}`);
  if (inicio < 0) throw new Error(`No hay fragmento «${nombre}» en scripts/analisis-datos.py`);
  const fin = lineas.findIndex((l, i) => i > inicio && l.trim() === "# fin ficha");
  const cuerpo = lineas.slice(inicio + 1, fin);
  const sangria = Math.min(...cuerpo.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return cuerpo.map((l) => l.slice(sangria)).join("\n").trim();
}

// --- Formato de cifras por idioma ---

export function formato(idioma: Idioma) {
  const local = idioma === "es" ? "es-ES" : "en-GB";
  const num = (x: number, decimales = 0) =>
    new Intl.NumberFormat(local, { minimumFractionDigits: decimales, maximumFractionDigits: decimales, useGrouping: "always" })
      .format(x)
      .replace("-", "−");
  const pct = (x: number, decimales = 1) => `${num(x, decimales)} %`;
  const signo = (x: number, decimales = 2) => `${x >= 0 ? "+" : ""}${num(x, decimales)}`;
  const rango = (par: number[], decimales = 2) => `${num(par[0], decimales)}–${num(par[1], decimales)}`;
  const fecha = (iso: string) =>
    new Intl.DateTimeFormat(local, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  return { num, pct, signo, rango, fecha };
}

function afirmar(condicion: boolean, mensaje: string) {
  if (!condicion) throw new Error(`analisis.ts: una frase publicada ya no es cierta con los datos nuevos: ${mensaje}`);
}

// --- Datos ---

const { cobertura: c, ventaja: v, futbol } = resultados;
const iso = (dmy: string) => dmy.split("/").reverse().join("-");
const temporada = (nombre: string) => {
  const fila = c.temporadas.find((t) => t.temporada === nombre);
  if (!fila) throw new Error(`Falta la temporada ${nombre} en la tabla de cobertura`);
  return fila;
};
const cl = v.regiones["castilla-leon"];
const ex = v.regiones.extremadura;

afirmar(c.mejor.temporada === "2024-25" && c.peor.temporada === "2019-20", "la mejor o la peor temporada de cobertura ha cambiado");
afirmar(temporada("2012-13").ediciones < c.muestra_minima, "2012-13 ya no es una muestra pequeña");
afirmar(c.en_curso === "2026-27", "la temporada en curso ya no es 2026-27");
afirmar(cl.intervalo[0] > 0 && ex.intervalo[0] > 0, "el intervalo de la ventaja local toca el cero");
afirmar(futbol.modalidades.sala.ventaja > futbol.modalidades.desconocida.ventaja, "la sala ya no tiene más ventaja local que el fútbol");
afirmar(v.resta.intervalo[0] > -0.01 && v.resta.intervalo[1] > 0.15, "la resta ha dejado de estar en el borde");

function cobertura(idioma: Idioma): AnalisisTexto {
  const f = formato(idioma);
  const mejor = c.mejor;
  const otra = temporada("2020-21");
  const chica = temporada("2012-13");
  const peor = c.peor;
  const curso = temporada(c.en_curso);
  const fecha = f.fecha(iso(c.fecha));
  const total = `${f.num(c.completas)} / ${f.num(c.ediciones)}`;
  const fraccion = (t: { completas: number; ediciones: number }) => `${f.num(t.completas)} / ${f.num(t.ediciones)}`;
  const grupo = idioma === "es"
    ? {
        titulo: `Solo el ${f.pct(c.porcentaje)} del catálogo de Fondo Popular está completo`,
        pregunta: `De las ${f.num(c.ediciones)} competiciones (ediciones) del catálogo de Castilla y León, ¿cuántas tienen todos sus grupos completos y es parecida la falta en todas las temporadas?`,
        dato: {
          valor: f.pct(c.porcentaje),
          etiqueta: `${total} ediciones completas · censo del ${fecha}: no hay error de muestreo`,
        },
        alt: "Gráfico de barras con el porcentaje de ediciones completas por temporada en Fondo Popular, con la media global marcada",
        pie: `Ediciones completas sobre ediciones del catálogo, por temporada (etiqueta: completas / ediciones). Línea discontinua: media global ponderada, ${f.pct(c.porcentaje)}. En gris, 2012-13 (${chica.ediciones} ediciones, no comparable) y ${c.en_curso} (en curso). Fuente: tabla canónica de Fondo Popular, ${fecha}.`,
        datos: `Datos reales y propios: la tabla por temporada de la base canónica de Fondo Popular (Castilla y León), foto del ${fecha}. Es un censo del catálogo, no una muestra, así que no hay error de muestreo; la incertidumbre es de definición: una edición cuenta como completa cuando todos sus grupos tienen calendario, jornadas con resultado y actas correctas.`,
        metodo: `Cargo la tabla por temporada, calculo el porcentaje de cada una y la media ponderada por ediciones (no la media de porcentajes). Para no confundir «falta» con «no se puede», repito el cálculo con tres denominadores: todo el catálogo (${f.num(c.ediciones)}), solo lo recuperable (${f.num(c.recuperables)}, quitando ${f.num(c.no_recuperables)} ediciones que las fuentes actuales no permiten completar) y solo las temporadas cerradas (${f.num(c.ediciones_cerradas)}, sin la de ${c.en_curso}). Para comparar temporadas, ignoro las de menos de ${c.muestra_minima} ediciones.`,
        conclusion: `La cobertura es del ${f.pct(c.porcentaje)} del catálogo, del ${f.pct(c.porcentaje_recuperables)} de lo recuperable y del ${f.pct(c.porcentaje_cerradas)} de las temporadas cerradas. Entre las temporadas con ${c.muestra_minima} ediciones o más, la mejor es ${mejor.temporada} (${fraccion(mejor)}, ${f.pct(mejor.porcentaje)}), casi empatada con ${otra.temporada} (${fraccion(otra)}, ${f.pct(otra.porcentaje)}): ninguna llega al 52 %. ${chica.temporada} marca ${fraccion(chica)} (${f.pct(chica.porcentaje)}), pero con ${chica.ediciones} ediciones no es comparable, y ${peor.temporada} queda en ${fraccion(peor)} (${f.pct(peor.porcentaje)}). Por tanto, cualquier media de goles o de actas calculada sobre «todos los partidos» puede heredar este hueco si lo que falta difiere de lo que hay; por eso hay que filtrar ediciones completas o declarar el sesgo.`,
        limites: [
          `Es una foto del ${fecha}: la recolección sigue y el porcentaje sube. Una medición posterior parte de un catálogo mayor, así que las cifras de dos fechas no son comparables.`,
          `Lo que falta no falta al azar (en la foto, ${peor.temporada} tiene pendiente la recolección de calendario y clasificación), por lo que la cobertura no se puede leer como una muestra aleatoria del fútbol federado.`,
          `«Completa» es una definición mía; con otra, el porcentaje cambiaría. ${c.en_curso} (${fraccion(curso)}) está en curso y no puede cerrar ediciones.`,
        ],
      }
    : {
        titulo: `Only ${f.pct(c.porcentaje)} of the Fondo Popular catalogue is complete`,
        pregunta: `Of the ${f.num(c.ediciones)} competitions (editions) in the Castile and León catalogue, how many have all their groups complete, and is the gap similar in every season?`,
        dato: {
          valor: f.pct(c.porcentaje),
          etiqueta: `${total} editions complete · census of ${fecha}: no sampling error`,
        },
        alt: "Bar chart with the percentage of complete editions per season in Fondo Popular, with the overall average marked",
        pie: `Complete editions over catalogue editions, by season (label: complete / editions). Dashed line: weighted overall average, ${f.pct(c.porcentaje)}. In grey, 2012-13 (${chica.ediciones} editions, not comparable) and ${c.en_curso} (in progress). Source: canonical Fondo Popular table, ${fecha}.`,
        datos: `Real data, my own: the per-season table of the canonical Fondo Popular database (Castile and León), snapshot of ${fecha}. It is a census of the catalogue, not a sample, so there is no sampling error; the uncertainty is about definition: an edition counts as complete when all its groups have a fixture list, matchdays with results and correct match reports.`,
        metodo: `I load the per-season table, compute each season's percentage and the average weighted by editions (not the average of percentages). To avoid mixing "missing" with "cannot be done", I repeat the calculation with three denominators: the whole catalogue (${f.num(c.ediciones)}), only what is recoverable (${f.num(c.recuperables)}, removing ${f.num(c.no_recuperables)} editions the current sources cannot complete) and only closed seasons (${f.num(c.ediciones_cerradas)}, without ${c.en_curso}). To compare seasons I ignore those with fewer than ${c.muestra_minima} editions.`,
        conclusion: `Coverage is ${f.pct(c.porcentaje)} of the catalogue, ${f.pct(c.porcentaje_recuperables)} of what is recoverable and ${f.pct(c.porcentaje_cerradas)} of closed seasons. Among seasons with ${c.muestra_minima} editions or more, the best is ${mejor.temporada} (${fraccion(mejor)}, ${f.pct(mejor.porcentaje)}), almost tied with ${otra.temporada} (${fraccion(otra)}, ${f.pct(otra.porcentaje)}): none reaches 52 %. ${chica.temporada} scores ${fraccion(chica)} (${f.pct(chica.porcentaje)}), but with ${chica.ediciones} editions it is not comparable, and ${peor.temporada} stands at ${fraccion(peor)} (${f.pct(peor.porcentaje)}). So any average of goals or match reports computed over "all matches" may inherit this gap if what is missing differs from what is there; either filter to complete editions or state the bias.`,
        limites: [
          `It is a snapshot of ${fecha}: collection continues and the percentage rises. A later measurement starts from a larger catalogue, so figures from two dates are not comparable.`,
          `What is missing is not missing at random (in the snapshot, ${peor.temporada} still has its fixtures and standings pending), so coverage cannot be read as a random sample of federated football.`,
          `"Complete" is my own definition; with another one the percentage would change. ${c.en_curso} (${fraccion(curso)}) is in progress and cannot close editions.`,
        ],
      };
  return grupo;
}

function ventajaLocal(idioma: Idioma): AnalisisTexto {
  const f = formato(idioma);
  const fecha = f.fecha(v.fecha);
  const region = (r: typeof cl) => `${f.signo(r.ventaja)} (${f.rango(r.intervalo)})`;
  const [bajo, alto] = v.resta.intervalo.map((x) => f.num(x, 2));
  const resta = idioma === "es"
    ? `${f.signo(v.resta.valor)} (IC ${v.confianza} %: de ${bajo} a ${alto})`
    : `${f.signo(v.resta.valor)} (${v.confianza} % CI: ${bajo} to ${alto})`;
  const excluidosTotal = v.excluidos.programados + v.excluidos.desconocido;
  if (idioma === "es") {
    return {
      titulo: `Ventaja de local: ${f.signo(cl.ventaja)} goles por partido en Castilla y León y ${f.signo(ex.ventaja)} en Extremadura`,
      pregunta: "En una temporada cerrada, ¿cuántos goles más marca de media el equipo local que el visitante en el fútbol aficionado de Castilla y León y de Extremadura, y se distinguen las dos federaciones?",
      dato: {
        valor: f.signo(cl.ventaja),
        etiqueta: `goles de ventaja del local en Castilla y León, IC ${v.confianza} % ${f.rango(cl.intervalo)} (${f.num(cl.partidos)} partidos, ${cl.grupos} grupos, ${v.temporada}). Extremadura: ${region(ex)}, ${f.num(ex.partidos)} partidos, ${ex.grupos} grupos`,
      },
      alt: "Ventaja de local en goles por partido, con su intervalo de confianza, para Castilla y León y Extremadura",
      pie: `Goles del local menos goles del visitante, media por partido (punto) e intervalo de confianza del ${v.confianza} % (barra) por bootstrap de grupos. Temporada ${v.temporada}, categorías de aficionados, sin fútbol sala; ${f.num(cl.partidos)} partidos en Castilla y León y ${f.num(ex.partidos)} en Extremadura. La línea vertical marca cero (sin ventaja). Fuente: base de FACYLF, extraída el ${fecha}.`,
      datos: `Datos reales: partidos con marcador de la temporada ${v.temporada}, ya cerrada, de las categorías de aficionados y sin fútbol sala, en las bases de Castilla y León (${f.num(cl.partidos)} partidos en ${cl.grupos} grupos) y Extremadura (${f.num(ex.partidos)} en ${ex.grupos}). Salen de la base de FACYLF con una consulta de solo lectura que devuelve un agregado por grupo (partidos y suma de la diferencia de goles), extraído el ${fecha}. Ningún dato personal ni la base están en este sitio ni en el repositorio.`,
      metodo: `Para cada grupo sumo los partidos y la diferencia de goles. La ventaja de cada federación es la suma de diferencias entre la suma de partidos. El intervalo sale de un bootstrap percentil con ${f.num(v.replicas)} remuestreos de grupos enteros, no de partidos sueltos, porque los partidos de un grupo comparten equipos y nivel y no son independientes. La referencia es ventaja cero: que jugar en casa no cambie nada. Para comparar las federaciones remuestreo cada una por separado con su propio generador (semilla ${v.semilla} dividida en dos) y resto, con ${f.num(v.replicas_resta)} réplicas para que el borde junto al cero no dependa del ruido Monte Carlo; como contraste calculo además el intervalo por método delta con clúster.`,
      conclusion: `En las dos federaciones el local marca más y el intervalo no llega a cero: ${region(cl)} en Castilla y León y ${region(ex)} en Extremadura, en goles por partido. La diferencia entre federaciones es ${resta}: queda justo en el borde del cero, así que no es prudente afirmar que una federación tenga más ventaja local que la otra. Por tanto, para un partido de este nivel conviene partir de unos ${f.signo(v.conjunta.ventaja)} goles de ventaja del local (las dos federaciones juntas, ${f.num(v.conjunta.partidos)} partidos), no de cero.`,
      limites: [
        `Una sola temporada (${v.temporada}): no sé si la ventaja es estable entre años.`,
        `Solo categorías de aficionados y sin fútbol sala, en ${cl.grupos} y ${ex.grupos} grupos de tamaño muy desigual (de ${f.num(v.tamano_grupos.min)} a ${f.num(v.tamano_grupos.max)} partidos): en base o en sala la ventaja puede ser otra (en los totales de la ficha de fútbol de Data School, la sala sale algo mayor).`,
        `Quedan fuera ${f.num(excluidosTotal)} partidos sin jugar de ese ámbito (${f.num(v.excluidos.programados)} programados y ${f.num(v.excluidos.desconocido)} de estado desconocido). Uso el marcador publicado en el acta; no separo incomparecencias ni resultados por sanción, que pueden mover la media.`,
        "Es una asociación, no una causa: el análisis no distingue campo, viaje, árbitro o calidad de los equipos.",
      ],
    };
  }
  return {
    titulo: `Home advantage: ${f.signo(cl.ventaja)} goals per match in Castile and León and ${f.signo(ex.ventaja)} in Extremadura`,
    pregunta: "In a closed season, how many more goals does the home side score on average than the visitor in amateur football in Castile and León and Extremadura, and can the two federations be told apart?",
    dato: {
      valor: f.signo(cl.ventaja),
      etiqueta: `goals of home advantage in Castile and León, ${v.confianza} % CI ${f.rango(cl.intervalo)} (${f.num(cl.partidos)} matches, ${cl.grupos} groups, ${v.temporada}). Extremadura: ${region(ex)}, ${f.num(ex.partidos)} matches, ${ex.grupos} groups`,
    },
    alt: "Home advantage in goals per match, with its confidence interval, for Castile and León and Extremadura",
    pie: `Home goals minus away goals, mean per match (dot) and ${v.confianza} % confidence interval (bar) by group bootstrap. Season ${v.temporada}, amateur categories, no futsal; ${f.num(cl.partidos)} matches in Castile and León and ${f.num(ex.partidos)} in Extremadura. The vertical line marks zero (no advantage). Source: FACYLF database, extracted on ${fecha}.`,
    datos: `Real data: matches with a scoreline from the ${v.temporada} season, already closed, in the amateur categories and without futsal, from the Castile and León (${f.num(cl.partidos)} matches in ${cl.grupos} groups) and Extremadura (${f.num(ex.partidos)} in ${ex.grupos}) databases. They come from the FACYLF database through a read-only query that returns one aggregate per group (matches and the sum of the goal difference), extracted on ${fecha}. No personal data and not the database itself are on this site or in the repository.`,
    metodo: `For each group I add up the matches and the goal difference. Each federation's advantage is the sum of differences divided by the sum of matches. The interval comes from a percentile bootstrap with ${f.num(v.replicas)} resamples of whole groups, not single matches, because matches in a group share teams and level and are not independent. The baseline is zero advantage: playing at home changing nothing. To compare federations I resample each one separately with its own generator (seed ${v.semilla} split in two) and subtract, with ${f.num(v.replicas_resta)} resamples so the edge next to zero does not depend on Monte Carlo noise; as a cross-check I also compute the cluster delta-method interval.`,
    conclusion: `In both federations the home side scores more and the interval does not reach zero: ${region(cl)} in Castile and León and ${region(ex)} in Extremadura, in goals per match. The difference between federations is ${resta}: it sits right on the edge of zero, so it is not prudent to claim one federation has more home advantage than the other. So for a match at this level it makes sense to start from about ${f.signo(v.conjunta.ventaja)} goals of home advantage (both federations together, ${f.num(v.conjunta.partidos)} matches), not from zero.`,
    limites: [
      `A single season (${v.temporada}): I do not know whether the advantage is stable across years.`,
      `Only amateur categories and no futsal, in ${cl.grupos} and ${ex.grupos} groups of very unequal size (${f.num(v.tamano_grupos.min)} to ${f.num(v.tamano_grupos.max)} matches): in youth football or futsal the advantage may differ (in the totals of the Data School football sheet, futsal comes out somewhat higher).`,
      `Out of scope are ${f.num(excluidosTotal)} unplayed matches in that area (${f.num(v.excluidos.programados)} scheduled and ${f.num(v.excluidos.desconocido)} with unknown status). I use the published scoreline; I do not separate no-shows or results awarded by sanction, which can move the mean.`,
      "It is an association, not a cause: the analysis does not separate pitch, travel, referee or team quality.",
    ],
  };
}

export const analisis: Analisis[] = [
  {
    slug: "cobertura-fondo-popular",
    imagen: "/analisis/cobertura-fondo-popular.png",
    stack: ["Python", "pandas", "NumPy", "matplotlib"],
    codigo: fragmento("cobertura"),
    es: cobertura("es"),
    en: cobertura("en"),
  },
  {
    slug: "ventaja-local-facylf",
    imagen: "/analisis/ventaja-local-facylf.png",
    stack: ["Python", "pandas", "NumPy", "PostgreSQL", "matplotlib"],
    codigo: `${fragmento("bootstrap")}\n\n${fragmento("ventaja")}`,
    es: ventajaLocal("es"),
    en: ventajaLocal("en"),
  },
];
