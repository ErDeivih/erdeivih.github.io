#!/usr/bin/env python
"""Calcula los números y dibuja los gráficos de /analisis/ y de las fichas de /datos/.

    python scripts/analisis-datos.py              # recalcula, escribe el JSON y los PNG
    python scripts/analisis-datos.py --comprobar  # recalcula y compara con el JSON publicado

Todo número que publica el sitio sale de src/data/analisis-resultados.json, que escribe
este script. Las páginas leen ese JSON al construirse y los tests comparan el HTML con él.
Los fragmentos de código que enseña /analisis/ son los tramos de este fichero marcados con
«# ficha: nombre» y «# fin ficha».

Orígenes (rutas relativas al portfolio; se pueden cambiar con variables de entorno):
  FACYLF_DIR        tabla de cobertura de Fondo Popular (por defecto ../../facylf)
  DATA_SCHOOL_DIR   PVPC, F1 y fútbol de Castilla y León (por defecto ../../data-school)
  FACYLF_CONTAINER, FACYLF_DATABASE, FACYLF_USER, FACYLF_DOCKER_CONTEXT
                    PostgreSQL local de FACYLF, solo para la ventaja de local: una
                    transacción de solo lectura que devuelve un agregado por grupo
                    (partidos y suma de la diferencia de goles). No sale ningún dato
                    personal ni la base.

Si falta un origen (o no hay Docker), esa parte conserva el valor ya guardado en el JSON y
el script lo dice. Si tampoco hay JSON, se detiene.
"""

import argparse
import hashlib
import io
import json
import math
import os
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
FACYLF = Path(os.environ.get("FACYLF_DIR", ROOT.parent.parent / "facylf"))
DATA_SCHOOL = Path(os.environ.get("DATA_SCHOOL_DIR", ROOT.parent.parent / "data-school"))
OUT = ROOT / "public" / "analisis"
RESULTADOS = ROOT / "src" / "data" / "analisis-resultados.json"

SEMILLA = 2026  # semilla fija y documentada de todos los remuestreos de este script
REPLICAS = 10_000
REPLICAS_RESTA = 100_000  # la resta CyL−Ext roza el cero: 100.000 para que el borde no baile
BLOQUE_PVPC_DIAS = 7  # bootstrap por bloques circulares: la serie de las 4:00 tiene autocorrelación lag-1 ≈ 0,68
CONFIANZA = 95
TEMPORADA_VENTAJA = 2025
MUESTRA_MINIMA = 30
FONDO, TINTA, PRIMARIO, SECUNDARIO, APAGADO = "#f2efe7", "#181814", "#f0522d", "#3655f5", "#615f58"


# ficha: bootstrap
def intervalo_por_grupos(numerador, denominador):
    """Bootstrap percentil de una razón, remuestreando grupos enteros (semilla fija 2026)."""
    rng = np.random.default_rng(SEMILLA)
    muestra = rng.integers(len(numerador), size=(REPLICAS, len(numerador)))
    razones = numerador[muestra].sum(axis=1) / denominador[muestra].sum(axis=1)
    cola = (100 - CONFIANZA) / 2
    return np.percentile(razones, [cola, 100 - cola]).tolist()


def intervalo_delta(diferencia, partidos, z=1.96):
    """Intervalo por método delta con clúster: contraste sin remuestreo de una razón."""
    diferencia = np.asarray(diferencia, dtype=float)
    partidos = np.asarray(partidos, dtype=float)
    n = len(partidos)
    razon = diferencia.sum() / partidos.sum()
    residuos = diferencia - razon * partidos
    varianza = n / (n - 1) * (residuos ** 2).sum() / partidos.sum() ** 2
    error = math.sqrt(varianza)
    return [razon - z * error, razon + z * error]
# fin ficha


def huella(ruta):
    return hashlib.sha256(ruta.read_bytes()).hexdigest()


def cobertura(ruta):
    documento = ruta.read_text(encoding="utf-8")
    esperado = re.search(r"^\| \*\*Total\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\*", documento, re.MULTILINE)
    if esperado is None:
        raise ValueError(f"No se encontró el total de ediciones en {ruta.name}")
    filas = re.findall(
        r"^\| (\d{4}-\d{2}) \| \**(\d+)\** \| \**(\d+)\** \|",
        documento[:esperado.start()],
        re.MULTILINE,
    )
    tabla = pd.DataFrame(filas, columns=["temporada", "ediciones", "completas"])
    tabla[["ediciones", "completas"]] = tabla[["ediciones", "completas"]].astype(int)

    # ficha: cobertura
    tabla["porcentaje"] = 100 * tabla.completas / tabla.ediciones
    ediciones = int(tabla.ediciones.sum())
    completas = int(tabla.completas.sum())
    porcentaje = 100 * completas / ediciones
    cerradas = tabla.iloc[:-1]  # la última fila es la temporada en curso
    comparables = tabla.loc[tabla.ediciones >= MUESTRA_MINIMA]
    mejor = comparables.loc[comparables.porcentaje.idxmax()]
    peor = cerradas.loc[cerradas.porcentaje.idxmin()]
    # fin ficha

    if tabla.temporada.duplicated().any() or (tabla.completas > tabla.ediciones).any():
        raise ValueError(f"Temporadas repetidas o recuentos incoherentes en {ruta.name}")
    if (ediciones, completas) != tuple(map(int, esperado.groups())):
        raise ValueError(f"Las temporadas no suman el total declarado en {ruta.name}")
    # «Identidad o calendario (22 ediciones)» y «Sin origen conocido (156 ediciones)».
    no_recuperables = sum(
        int(n) for n in re.findall(r"^- \*\*(?:Identidad o calendario|Sin origen conocido) \((\d+) ediciones\)", documento, re.MULTILINE)
    )
    if no_recuperables == 0:
        raise ValueError(f"No se encontraron las ediciones no recuperables en {ruta.name}")

    def temporada(fila):
        return {"temporada": str(fila.temporada), "ediciones": int(fila.ediciones),
                "completas": int(fila.completas), "porcentaje": float(fila.porcentaje)}

    return {
        "fecha": re.search(r"Foto del \*\*(\d{2}/\d{2}/\d{4})", documento)[1],
        "ediciones": ediciones,
        "completas": completas,
        "porcentaje": porcentaje,
        "no_recuperables": no_recuperables,
        "recuperables": ediciones - no_recuperables,
        "porcentaje_recuperables": 100 * completas / (ediciones - no_recuperables),
        "en_curso": str(tabla.temporada.iloc[-1]),
        "ediciones_cerradas": int(cerradas.ediciones.sum()),
        "completas_cerradas": int(cerradas.completas.sum()),
        "porcentaje_cerradas": 100 * cerradas.completas.sum() / cerradas.ediciones.sum(),
        "muestra_minima": MUESTRA_MINIMA,
        "mejor": temporada(mejor),
        "peor": temporada(peor),
        "temporadas": tabla.to_dict("records"),
    }


def grupos_facylf():
    sql = f"""
        BEGIN READ ONLY;
        COPY (
            SELECT f.codigo AS region,
                   count(*) AS partidos,
                   sum(m.goles_local - m.goles_visitante) AS diferencia
              FROM core.match m
              JOIN core.phase_group pg ON pg.id = m.phase_group_id
              JOIN core.competition_edition ce ON ce.id = pg.competition_edition_id
              JOIN core.season s ON s.id = ce.season_id
              JOIN core.federation f ON f.id = ce.federation_id
             WHERE f.codigo IN ('castilla-leon', 'extremadura')
               AND s.anio_inicio = {TEMPORADA_VENTAJA}
               AND ce.categoria = 'aficionados'
               AND ce.modalidad IS DISTINCT FROM 'sala'
               AND ce.reemplazada_por IS NULL
               AND m.official_status = 'played'
               AND m.goles_local IS NOT NULL AND m.goles_visitante IS NOT NULL
             GROUP BY f.codigo, pg.id
             ORDER BY f.codigo, partidos, diferencia
        ) TO STDOUT WITH (FORMAT CSV, HEADER);
        ROLLBACK;
    """
    comando = [
        "docker", "--context", os.environ.get("FACYLF_DOCKER_CONTEXT", "desktop-linux"), "exec", "-i",
        os.environ.get("FACYLF_CONTAINER", "facylf-postgres"),
        "psql", "-Xq", "-v", "ON_ERROR_STOP=1",
        "-U", os.environ.get("FACYLF_USER", "facylf_admin"),
        "-d", os.environ.get("FACYLF_DATABASE", "facylf"),
    ]
    salida = subprocess.run(comando, input=sql, capture_output=True, text=True, encoding="utf-8")
    if salida.returncode:
        raise RuntimeError(f"No se pudo leer el PostgreSQL local de FACYLF: {salida.stderr.strip()}")
    grupos = pd.read_csv(io.StringIO(salida.stdout))
    if set(grupos.region) != {"castilla-leon", "extremadura"}:
        raise ValueError("Se necesitan grupos con marcador en las dos federaciones")
    huella = hashlib.sha256(salida.stdout.encode("utf-8")).hexdigest()

    # Partidos del mismo ámbito sin jugar: programados y de estado desconocido (no entran al cálculo).
    excluidos_sql = f"""
        BEGIN READ ONLY;
        COPY (
            SELECT m.official_status AS estado, count(*) AS partidos
              FROM core.match m
              JOIN core.phase_group pg ON pg.id = m.phase_group_id
              JOIN core.competition_edition ce ON ce.id = pg.competition_edition_id
              JOIN core.season s ON s.id = ce.season_id
              JOIN core.federation f ON f.id = ce.federation_id
             WHERE f.codigo IN ('castilla-leon', 'extremadura')
               AND s.anio_inicio = {TEMPORADA_VENTAJA}
               AND ce.categoria = 'aficionados'
               AND ce.modalidad IS DISTINCT FROM 'sala'
               AND ce.reemplazada_por IS NULL
               AND m.official_status IN ('scheduled', 'unknown')
             GROUP BY m.official_status
        ) TO STDOUT WITH (FORMAT CSV, HEADER);
        ROLLBACK;
    """
    excluidos_salida = subprocess.run(comando, input=excluidos_sql, capture_output=True, text=True, encoding="utf-8")
    excluidos = {"programados": 0, "desconocido": 0}
    if excluidos_salida.returncode == 0 and excluidos_salida.stdout.strip():
        for fila in pd.read_csv(io.StringIO(excluidos_salida.stdout)).itertuples():
            if fila.estado == "scheduled":
                excluidos["programados"] = int(fila.partidos)
            elif fila.estado == "unknown":
                excluidos["desconocido"] = int(fila.partidos)
    return grupos, huella, excluidos


def ventaja_local(grupos, excluidos=None):
    regiones, series = {}, {}
    for region, filas in grupos.groupby("region"):
        # ficha: ventaja
        partidos = filas.partidos.to_numpy()
        diferencia = filas.diferencia.to_numpy()
        ventaja = diferencia.sum() / partidos.sum()
        intervalo = intervalo_por_grupos(diferencia, partidos)
        delta = intervalo_delta(diferencia, partidos)
        # fin ficha

        series[region] = (partidos, diferencia)
        regiones[region] = {
            "partidos": int(partidos.sum()),
            "grupos": len(filas),
            "grupo_min": int(filas.partidos.min()),
            "grupo_max": int(filas.partidos.max()),
            "ventaja": ventaja,
            "intervalo": intervalo,
            "delta": delta,
        }

    # Diferencia entre federaciones: cada una se remuestrea por separado con su propio
    # generador (semilla fija 2026 dividida en dos) y 100.000 réplicas para que el borde
    # junto al cero no dependa del ruido Monte Carlo. Contraste sin remuestreo por delta.
    semillas = np.random.SeedSequence(SEMILLA).spawn(2)
    generadores = [np.random.default_rng(s) for s in semillas]
    replicas = []
    for generador, (partidos, diferencia) in zip(generadores, (series["castilla-leon"], series["extremadura"])):
        muestra = generador.integers(len(partidos), size=(REPLICAS_RESTA, len(partidos)))
        replicas.append(diferencia[muestra].sum(axis=1) / partidos[muestra].sum(axis=1))
    cola = (100 - CONFIANZA) / 2
    resta = replicas[0] - replicas[1]
    valor_resta = regiones["castilla-leon"]["ventaja"] - regiones["extremadura"]["ventaja"]
    d_cyl = np.asarray(series["castilla-leon"][1], dtype=float)
    p_cyl = np.asarray(series["castilla-leon"][0], dtype=float)
    d_ext = np.asarray(series["extremadura"][1], dtype=float)
    p_ext = np.asarray(series["extremadura"][0], dtype=float)
    n_cyl, n_ext = len(p_cyl), len(p_ext)
    r_cyl = d_cyl.sum() / p_cyl.sum()
    r_ext = d_ext.sum() / p_ext.sum()
    var_cyl = n_cyl / (n_cyl - 1) * ((d_cyl - r_cyl * p_cyl) ** 2).sum() / p_cyl.sum() ** 2
    var_ext = n_ext / (n_ext - 1) * ((d_ext - r_ext * p_ext) ** 2).sum() / p_ext.sum() ** 2
    error_delta = math.sqrt(var_cyl + var_ext)
    total_diferencia = d_cyl.sum() + d_ext.sum()
    total_partidos = p_cyl.sum() + p_ext.sum()
    return {
        "fecha": date.today().isoformat(),
        "temporada": f"{TEMPORADA_VENTAJA}-{(TEMPORADA_VENTAJA + 1) % 100:02d}",
        "confianza": CONFIANZA,
        "replicas": REPLICAS,
        "replicas_resta": REPLICAS_RESTA,
        "semilla": SEMILLA,
        "regiones": regiones,
        "conjunta": {
            "partidos": int(total_partidos),
            "ventaja": float(total_diferencia / total_partidos),
        },
        "excluidos": excluidos or {"programados": 0, "desconocido": 0},
        "tamano_grupos": {"min": int(grupos.partidos.min()), "max": int(grupos.partidos.max())},
        "resta": {
            "valor": valor_resta,
            "intervalo": np.percentile(resta, [cola, 100 - cola]).tolist(),
            "delta": [valor_resta - 1.96 * error_delta, valor_resta + 1.96 * error_delta],
        },
    }


def pvpc(ruta):
    precios = pd.read_csv(ruta, parse_dates=["fecha"])
    if precios.duplicated(["fecha", "hora"]).any() or precios.precio_eur_mwh.isna().any():
        raise ValueError("El export de PVPC contiene horas repetidas o precios vacíos")
    por_fecha = precios.groupby("fecha").size()
    dias_atipicos = [
        {"fecha": fecha.date().isoformat(), "horas": int(horas)}
        for fecha, horas in por_fecha.items() if horas != 24
    ]

    # ficha: pvpc
    trimestre = precios.loc[precios.fecha.lt("2024-04-01")]
    por_hora = trimestre.groupby("hora").precio_eur_mwh
    medias = por_hora.mean()
    barata = int(medias.idxmin())
    cara = int(medias.idxmax())
    media = trimestre.precio_eur_mwh.mean()
    diferencia_pct = 100 * (1 - medias.loc[barata] / media)
    sobre_media_pct = 100 * (medias.loc[cara] / media - 1)
    # fin ficha

    # Intervalos por bloques circulares de 7 días sobre la matriz día×hora: los días
    # consecutivos están correlados (lag-1 ≈ 0,68 en la hora barata) y remuestrear días
    # sueltos estrecha el intervalo a la mitad. La misma muestra de días vale para las
    # 24 horas. Semilla fija 2026.
    dias_orden = sorted(trimestre.fecha.dt.date.unique())
    n_dias = len(dias_orden)
    posicion = {dia: i for i, dia in enumerate(dias_orden)}
    matriz = np.full((n_dias, 24), np.nan)
    for fecha, hora_col, precio in zip(trimestre.fecha.dt.date, trimestre.hora, trimestre.precio_eur_mwh):
        matriz[posicion[fecha], int(hora_col)] = precio
    serie_barata = matriz[:, barata]
    serie_barata = serie_barata[~np.isnan(serie_barata)]
    autocorr_lag1 = float(np.corrcoef(serie_barata[:-1], serie_barata[1:])[0, 1])
    generador = np.random.default_rng(SEMILLA)
    n_bloques = math.ceil(n_dias / BLOQUE_PVPC_DIAS)
    inicios = generador.integers(n_dias, size=(REPLICAS, n_bloques))
    paso = np.arange(BLOQUE_PVPC_DIAS)
    cola = (100 - CONFIANZA) / 2
    remuestreos = np.empty((REPLICAS, 24))
    for i in range(REPLICAS):
        filas = ((inicios[i][:, None] + paso[None, :]) % n_dias).reshape(-1)[:n_dias]
        remuestreos[i] = np.nanmean(matriz[filas], axis=0)
    intervalos_bloque = {
        h: np.percentile(remuestreos[:, h], [cola, 100 - cola]).tolist() for h in range(24)
    }

    def hora(h):
        dia = trimestre.loc[trimestre.hora == h, "precio_eur_mwh"].to_numpy()
        return {
            "hora": h, "media": medias.loc[h], "n": len(dia),
            "intervalo": intervalos_bloque[h],
            "cuartiles": por_hora.quantile([0.25, 0.75]).loc[h].tolist(),
        }

    return {
        "filas": len(precios),
        "fechas": len(por_fecha),
        "primera_fecha": por_fecha.index.min().date().isoformat(),
        "dias_atipicos": dias_atipicos,
        "filas_trimestre": len(trimestre),
        "media": media,
        "confianza": CONFIANZA,
        "replicas": REPLICAS,
        "semilla": SEMILLA,
        "bloque_dias": BLOQUE_PVPC_DIAS,
        "autocorr_lag1_barata": autocorr_lag1,
        "n_por_hora": {"minimo": int(por_hora.size().min()), "maximo": int(por_hora.size().max())},
        "barata": hora(barata),
        "cara": hora(cara),
        "diferencia_pct": diferencia_pct,
        "sobre_media_pct": sobre_media_pct,
    }


def formula_uno(ruta):
    crudo = pd.read_csv(ruta)
    carrera = ["temporada", "ronda"]
    unicas = crudo.drop_duplicates([*carrera, "piloto_id"])
    parrilla = unicas.loc[unicas.parrilla.gt(0)].copy()

    # ficha: f1
    parrilla["movimiento"] = (parrilla.orden_meta - parrilla.parrilla).abs()
    parrilla["mov_no_clasificados"] = parrilla.movimiento.where(~parrilla.clasificado, 0)
    por_carrera = parrilla.groupby(carrera)[["movimiento", "mov_no_clasificados"]].sum()
    total = int(por_carrera.movimiento.sum())
    no_clasificados = int(por_carrera.mov_no_clasificados.sum())
    cuota = 100 * no_clasificados / total
    peso_en_parrilla = 100 * (~parrilla.clasificado).mean()  # referencia: su peso entre los que salen
    # fin ficha

    intervalo = [
        100 * x for x in intervalo_por_grupos(
            por_carrera.mov_no_clasificados.to_numpy(), por_carrera.movimiento.to_numpy())
    ]
    # ficha: f1-llegan
    clasificados = parrilla.loc[parrilla.clasificado]
    por_clasificados = clasificados.groupby(carrera)
    orden_salida = por_clasificados.parrilla.rank(method="first")
    orden_meta = por_clasificados.orden_meta.rank(method="first")
    varias_salidas = por_clasificados.piloto_id.transform("size").ge(2)
    media_reordenados = (orden_meta - orden_salida).abs()[varias_salidas].mean()
    # fin ficha
    return {
        "fecha": json.loads(ruta.with_name("validacion.json").read_text(encoding="utf-8"))["generado"],
        "filas": len(crudo),
        "unicas": len(unicas),
        "duplicadas": len(crudo) - len(unicas),
        "sin_parrilla": len(unicas) - len(parrilla),
        "evaluadas": len(parrilla),
        "carreras": len(por_carrera),
        "temporadas": int(crudo.temporada.nunique()),
        "primera": int(crudo.temporada.min()),
        "ultima": int(crudo.temporada.max()),
        "total": total,
        "no_clasificados": no_clasificados,
        "cuota": cuota,
        "peso_en_parrilla": peso_en_parrilla,
        "intervalo": intervalo,
        "confianza": CONFIANZA,
        "media_bruta": total / len(parrilla),
        "media_reordenados": media_reordenados,
    }


def futbol(totales_ruta, tramos_ruta, ficha_ruta):
    totales = pd.read_csv(totales_ruta, sep=";").set_index("grupo")
    modalidades = totales.drop(index="TOTAL").copy()
    for columna in ["partidos", "goles_local", "goles_visitante"]:
        if modalidades[columna].sum() != totales.loc["TOTAL", columna]:
            raise ValueError(f"No cuadran los totales de fútbol: {columna}")

    # ficha: futbol
    modalidades.loc["total"] = modalidades.sum()
    modalidades[["partidos", "goles_local", "goles_visitante"]] = (
        modalidades[["partidos", "goles_local", "goles_visitante"]].astype(int)
    )
    modalidades["goles_por_partido"] = (
        (modalidades.goles_local + modalidades.goles_visitante) / modalidades.partidos
    )
    modalidades["ventaja"] = (
        (modalidades.goles_local - modalidades.goles_visitante) / modalidades.partidos
    )
    # Suelo del intervalo: con goles de Poisson, var(goles) = var(local - visitante) = media.
    modalidades["suelo_poisson"] = 1.96 * np.sqrt(modalidades.goles_por_partido / modalidades.partidos)
    tramos = pd.read_csv(tramos_ruta, sep=";")
    tramos["suelo_poisson"] = 1.96 * np.sqrt(tramos.goles_por_partido / tramos.partidos)
    # fin ficha

    documentacion = ficha_ruta.read_text(encoding="utf-8")
    inventario = re.search(r"^\| \*\*Total\*\* \| \*\*([\d.]+)\*\* \|", documentacion, re.MULTILINE)[1]
    registrados = int(inventario.replace(".", ""))
    partidos = int(modalidades.loc["total", "partidos"])
    tramos_partidos = int(tramos.partidos.sum())
    if tramos_partidos != partidos:
        raise ValueError(f"Los tramos ({tramos_partidos}) no suman los partidos con marcador ({partidos})")
    columnas = ["partidos", "goles_por_partido", "ventaja", "suelo_poisson"]
    return {
        "fecha": re.search(r"medidas el \*\*(\d{4}-\d{2}-\d{2})", documentacion)[1],
        "periodo": list(re.search(r"de (\d{4}-\d{2}) a (\d{4}-\d{2})", documentacion).groups()),
        "registrados": registrados,
        "partidos": partidos,
        "fuera": registrados - partidos,
        "cobertura_partidos": 100 * partidos / registrados,
        "tramos_partidos": tramos_partidos,
        "modalidades": modalidades[columnas].to_dict("index"),
        "tramos": {
            grupo: filas.set_index("tramo")[["partidos", "goles_por_partido", "suelo_poisson"]].to_dict("index")
            for grupo, filas in tramos.groupby("tramo_grupo")
        },
    }


def diferencias(nuevo, guardado, ruta=""):
    """Rutas de los valores que cambian entre dos resultados (floats con tolerancia)."""
    if isinstance(nuevo, dict) and isinstance(guardado, dict):
        claves = set(nuevo) | set(guardado)
        return [d for k in sorted(claves) for d in diferencias(nuevo.get(k), guardado.get(k), f"{ruta}/{k}")]
    if isinstance(nuevo, list) and isinstance(guardado, list) and len(nuevo) == len(guardado):
        return [d for i, (a, b) in enumerate(zip(nuevo, guardado)) for d in diferencias(a, b, f"{ruta}[{i}]")]
    if isinstance(nuevo, (int, float)) and isinstance(guardado, (int, float)):
        return [] if math.isclose(nuevo, guardado, rel_tol=1e-9, abs_tol=1e-12) else [ruta]
    return [] if nuevo == guardado else [ruta]


def guardar(fig, nombre):
    ruta = OUT / nombre
    fig.savefig(ruta, dpi=170, bbox_inches="tight")
    plt.close(fig)
    print(ruta.relative_to(ROOT))


def figura_cobertura(datos):
    tabla = pd.DataFrame(datos["temporadas"])
    fig, ax = plt.subplots(figsize=(11, 5))
    colores = [SECUNDARIO if n >= 4 else APAGADO for n in tabla.ediciones]
    colores[-1] = APAGADO
    barras = ax.bar(tabla.temporada, tabla.porcentaje, color=colores)
    ax.axhline(datos["porcentaje"], color=TINTA, linestyle="--")
    ax.bar_label(
        barras, [f"{c}/{n}" for c, n in zip(tabla.completas, tabla.ediciones)],
        padding=4, fontsize=9,
    )
    ax.set_ylim(0, 76)
    ax.set_yticks(range(0, 71, 10), [f"{n}%" for n in range(0, 71, 10)])
    ax.tick_params(axis="x", labelrotation=48)
    guardar(fig, "cobertura-fondo-popular.png")


def figura_ventaja(datos):
    fig, ax = plt.subplots(figsize=(8, 3.4))
    etiquetas = {"castilla-leon": "Castilla y León", "extremadura": "Extremadura"}
    for y, (region, resultado) in enumerate(datos["regiones"].items()):
        inferior, superior = resultado["intervalo"]
        ax.hlines(y, inferior, superior, color=SECUNDARIO, linewidth=4)
        ax.plot(resultado["ventaja"], y, "o", color=PRIMARIO, markersize=9)
    ax.axvline(0, color=TINTA, linewidth=1)
    ax.set_yticks(range(len(etiquetas)), [etiquetas[region] for region in datos["regiones"]])
    ax.set_ylim(-0.55, len(etiquetas) - 0.45)
    ax.set_xlim(left=-0.05)
    ax.invert_yaxis()
    guardar(fig, "ventaja-local-facylf.png")


def rutas_de_datos():
    return {
        "cobertura": FACYLF / "docs/plataforma-web/CIERRE-CYL-TABLA-FINAL.md",
        "pvpc": DATA_SCHOOL / "proyectos/finanzas/data/precios-luz-2024.csv",
        "f1": DATA_SCHOOL / "proyectos/f1-adelantamientos/data/resultados.csv",
        "f1_validacion": DATA_SCHOOL / "proyectos/f1-adelantamientos/data/validacion.json",
        "futbol_totales": DATA_SCHOOL / "proyectos/futbol-cyl/data/totales.csv",
        "futbol_tramos": DATA_SCHOOL / "proyectos/futbol-cyl/data/tramos-temporada.csv",
        "futbol_documentacion": DATA_SCHOOL / "INFORMES/FUTBOL-DATOS.md",
    }


def calcular(previos):
    """Recalcula lo que tiene origen disponible y conserva lo demás del JSON guardado."""
    rutas = rutas_de_datos()
    huellas = dict(previos.get("sha256", {}))
    resultados = {}

    def parte(nombre, claves, funcion):
        faltan = [clave for clave in claves if not rutas[clave].exists()]
        if faltan:
            print(f"AVISO {nombre}: no están {', '.join(rutas[c].name for c in faltan)}; se conserva lo guardado")
            return None
        for clave in claves:
            huellas[clave] = huella(rutas[clave])
        return funcion()

    resultados["cobertura"] = parte("cobertura", ["cobertura"], lambda: cobertura(rutas["cobertura"]))
    resultados["pvpc"] = parte("pvpc", ["pvpc"], lambda: pvpc(rutas["pvpc"]))
    resultados["f1"] = parte("f1", ["f1", "f1_validacion"], lambda: formula_uno(rutas["f1"]))
    resultados["futbol"] = parte(
        "fútbol", ["futbol_totales", "futbol_tramos", "futbol_documentacion"],
        lambda: futbol(rutas["futbol_totales"], rutas["futbol_tramos"], rutas["futbol_documentacion"]),
    )
    try:
        grupos, huellas["ventaja"], excluidos = grupos_facylf()
        resultados["ventaja"] = ventaja_local(grupos, excluidos)
    except (OSError, RuntimeError, ValueError) as error:
        print(f"AVISO ventaja: no se pudo leer FACYLF ({error}); se conserva lo guardado")
        resultados["ventaja"] = None

    for nombre, valor in resultados.items():
        if valor is None:
            if nombre not in previos:
                sys.exit(f"No hay datos de «{nombre}» ni resultados guardados: no se puede continuar")
            resultados[nombre] = previos[nombre]
    resultados["sha256"] = huellas
    return resultados


def main():
    analisis = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    analisis.add_argument("--comprobar", action="store_true", help="compara con el JSON guardado y no escribe nada")
    argumentos = analisis.parse_args()

    previos = json.loads(RESULTADOS.read_text(encoding="utf-8")) if RESULTADOS.exists() else {}
    resultados = calcular(previos)

    if argumentos.comprobar:
        # La fecha de la ventaja es la de la extracción: cambia cada día aunque los números no.
        cambios = [d for d in diferencias(resultados, previos) if d != "/ventaja/fecha"]
        print("Sin diferencias con el JSON guardado." if not cambios else "Cambian: " + ", ".join(cambios))
        sys.exit(1 if cambios else 0)

    RESULTADOS.write_text(json.dumps(resultados, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(RESULTADOS.relative_to(ROOT))

    OUT.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({
        "font.size": 12, "figure.facecolor": FONDO, "axes.facecolor": FONDO,
        "text.color": TINTA, "xtick.color": TINTA, "ytick.color": TINTA,
        "axes.spines.top": False, "axes.spines.right": False,
        "axes.axisbelow": True, "axes.grid": True, "grid.alpha": 0.18,
    })
    figura_cobertura(resultados["cobertura"])
    figura_ventaja(resultados["ventaja"])


if __name__ == "__main__":
    main()
