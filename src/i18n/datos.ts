import type { Locale } from "./ui";

export const datosLabels: Record<Locale, {
  fuente: string;
  datos: string;
  herramientas: string;
  reales: string;
  sinteticos: string;
  avisoSintetico: string;
}> = {
  es: {
    fuente: "Fuente",
    datos: "Datos",
    herramientas: "Herramientas",
    reales: "Reales",
    sinteticos: "Sintéticos",
    avisoSintetico: "Datos sintéticos: sirven para probar el método, no para sacar conclusiones del mundo real.",
  },
  en: {
    fuente: "Source",
    datos: "Data",
    herramientas: "Tools",
    reales: "Real",
    sinteticos: "Synthetic",
    avisoSintetico: "Synthetic data: they test the method, not the real world, so no conclusions can be drawn from them.",
  },
};
