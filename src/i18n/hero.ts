// Textos nuevos del hero y de la sección "Método".
// Separados de ui.ts para no tocar la estructura existente.
import type { Locale } from "./ui";

export const heroExtra: Record<Locale, {
  availability: string;
  location: string;
  now: string;
  marquee: string[];
  scrollCue: string;
}> = {
  es: {
    availability: "IA · datos · producto",
    location: "Salamanca, ES",
    now: "Máster en Ing. Informática · USAL",
    marquee: ["Python", "SQL", "PostgreSQL", "ETL", "Evaluación", "Agentes LLM", "TypeScript", "Angular", "Docker", "Git"],
    scrollCue: "Sigue: proyectos",
  },
  en: {
    availability: "AI · data · product",
    location: "Salamanca, Spain",
    now: "MSc in Computer Engineering · USAL",
    marquee: ["Python", "SQL", "PostgreSQL", "ETL", "Evaluation", "LLM agents", "TypeScript", "Angular", "Docker", "Git"],
    scrollCue: "Scroll: projects",
  },
};

export const methodCopy: Record<Locale, { kicker: string; title: string; intro: string }> = {
  es: {
    kicker: "Método",
    title: "Cómo trabajo",
    intro: "Tres reglas que explican por qué las fichas dicen lo que dicen: qué funciona, qué no y qué falta.",
  },
  en: {
    kicker: "Method",
    title: "How I work",
    intro: "Three rules that explain why each page says what it says: what works, what does not, and what is missing.",
  },
};
