import type { Locale } from "./ui";

export const projectLabels: Record<Locale, {
  status: string;
  year: string;
  role: string;
  stack: string;
  next: string;
}> = {
  es: { status: "Estado", year: "Año", role: "Rol", stack: "Stack", next: "Siguiente proyecto" },
  en: { status: "Status", year: "Year", role: "Role", stack: "Stack", next: "Next project" },
};
