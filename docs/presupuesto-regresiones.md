# Presupuesto de regresiones

Cada cambio en la web puede romper algo que ya funcionaba sin que nadie lo note
hasta que un lector lo sufre. El presupuesto de regresiones es una lista corta de
comprobaciones automáticas con un límite cada una: si el cambio supera algún límite,
la publicación se para y el informe dice qué regla falló, en qué archivo y con qué
valor frente a qué tope. No se publica a ciegas.

## Cómo se usa

```sh
pnpm build && pnpm presupuesto
```

`pnpm presupuesto` lee el `dist/` recién construido y muestra una tabla en español:
una fila por regla con su estado (`OK`, `FALLO` o `AVISO`) y el detalle. Si alguna
regla falla, el comando termina en error y el despliegue se para. Con `--json`
sale lo mismo en JSON para la CI o para archivarlo.

Opciones:

- `pnpm presupuesto -- --externos`: comprueba además los enlaces externos. Sus
  fallos solo avisan (`AVISO`), nunca bloquean, porque la red puede caerse.
- `pnpm presupuesto -- --sin-navegador` (o `PRESUPUESTO_SIN_NAVEGADOR=1`): omite
  la prueba de desbordamiento con navegador. En local vale; en CI siempre corre.

El flujo completo en CI (`.github/workflows/deploy.yml`) es: instalar, construir,
pasar los tests de `test/*.test.mjs`, pasar el presupuesto y solo entonces subir
el artefacto a Pages. Un fallo en cualquiera de esos pasos para el despliegue.

## Las siete reglas

Todas se configuran en `presupuesto.config.json` (topes, excepciones, lista de
rutas). El guion que las comprueba es `scripts/presupuesto.mjs`.

| Regla | Qué mira | Límite hoy |
| --- | --- | --- |
| Rutas ES/EN y base | Toda ruta ES tiene su pareja EN y viceversa; ninguna ruta de la lista base desaparece sin estar declarada | 0 fallos |
| Peso por imagen | Cada imagen de `dist/` | 250 KB |
| Peso por página | HTML + CSS + JS + imágenes que referencia cada página | 900 KB |
| Enlaces internos | Ningún enlace ni recurso interno roto (incluidas las anclas) | 0 rotos |
| Cifras de análisis | `scripts/analisis-datos.py --comprobar` regenera lo publicado; sin datos, avisa y no falla | 0 diferencias |
| Desbordamiento a 390 px | Las páginas principales no se desplazan en horizontal con viewport de móvil (Playwright + servidor local) | 0 páginas |
| Accesibilidad básica | Imágenes con `alt`, un solo `h1` por página, `lang` correcto (`es`/`en`) | 0 fallos |

Valores medidos en el build del 11/12/2026 (37 páginas): imagen mayor 222,1 KB,
página más pesada `/proyectos/documentchain/` con 756,2 KB, 0 enlaces rotos,
cifras reproducibles y 6 páginas sin desbordamiento a 390 px.

## Cómo añadir una excepción

Las excepciones viven en `presupuesto.config.json` y siempre llevan motivo: lo que
no vale es publicar sin saberlo, pero sí aceptar algo a conciencia. Tres casos:

1. Una imagen debe pasar de 250 KB: añádela a `peso.excepcionesImagen` con su
   `archivo` (ruta dentro de `dist/`) y su `motivo`.
2. Una página debe pasar de 900 KB: añádela a `peso.excepcionesPagina`; si solo
   necesita algo más de margen, ponle su propio `maxKB` en vez de eximirla.
3. Una ruta base se retira de verdad: muévela a `rutas.retiradasDeclaradas` con su
   `motivo` (o bórrala de `rutas.base` si nunca debió estar). Una ruta declarada
   como retirada que siga publicándose sale como aviso.
4. Una página sin pareja de idioma (como `/404.html`, que Astro genera una sola
   vez): añádela a `paridad.excepciones` con su `motivo`.

Después de tocar la config, repite `pnpm presupuesto` y comprueba que solo cambia
lo que querías aceptar.

## Ejemplo de fallo real (fixture)

Para enseñar que la puerta muerde, se probó con una copia de `dist/` con dos
sabotajes: una imagen de 600 KB (`proyectos/banner-600KB.png`) y toda la sección
`/en/datos/` borrada. Salida recortada:

```text
REGLA                    ESTADO  DETALLE
rutas ES/EN y base       FALLO   8 problema(s): /datos/ no tiene pareja /en/datos/; …
peso por imagen          FALLO   1 imagen(es) sobre 250 KB
enlaces internos         FALLO   33 enlace(s) roto(s): datos/index.html: destino inexistente -> /en/datos/; …
cifras de análisis       OK      el script regenera las cifras publicadas
accesibilidad básica     OK      33 páginas con alt, un h1 e idioma correcto
  · [peso por imagen] proyectos/banner-600KB.png 600 KB (límite 250 KB)
  · [rutas ES/EN y base] /en/datos/ desapareció sin estar declarada

ROJO: 3 regla(s) en FALLO; el despliegue se para.
```

El fallo se provocó con una copia temporal (`PRESUPUESTO_DIST=<copia> node
scripts/presupuesto.mjs`), sin tocar `dist/` ni publicar nada. La copia se borró
después de la prueba.

## Límites conocidos

- La prueba de desbordamiento necesita el navegador de Playwright (`npx playwright
  install chromium` lo descarga una vez). Sin él, la regla avisa y no falla.
- Sin `python` o sin los datos de origen, la regla de cifras avisa y no falla: el
  propio script conserva lo publicado y lo dice.
- Los enlaces externos nunca bloquean; solo se miran con `--externos`.
