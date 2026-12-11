// Proyectos en marcha y próximos. Sin fechas ni promesas: solo estado real.
export type EnMarcha = {
  nombre: { es: string; en: string };
  linea: { es: string; en: string };
  estado: { es: string; en: string };
  href: string;
};

export const enMarcha: EnMarcha[] = [
  { nombre: { es: "Fondo Popular (FACYLF)", en: "Fondo Popular (FACYLF)" }, linea: { es: "Castilla y León y Extremadura completas. Preparando el acceso público desde servidor propio, con la base de datos protegida.", en: "Castile and León and Extremadura complete. Preparing public access from a self-hosted server, with the database protected." }, estado: { es: "Abriendo al público", en: "Opening to the public" }, href: "/proyectos/facylf/" },
  { nombre: { es: "Merke", en: "Merke" }, linea: { es: "Comparador de la compra entre supermercados. Siguiente paso: control automático de precios atípicos en la ingesta.", en: "Grocery comparison across supermarkets. Next step: automatic checks for anomalous prices at ingestion." }, estado: { es: "En desarrollo", en: "In development" }, href: "/proyectos/compra-alimentacion/" },
  { nombre: { es: "CDMPLab", en: "CDMPLab" }, linea: { es: "Pizarra táctica en uso por un club. Mejorando la pizarra, las invitaciones y los permisos.", en: "Tactics board in use by a club. Improving the board, invitations and permissions." }, estado: { es: "En uso", en: "In use" }, href: "/proyectos/cdmplab/" },
  { nombre: { es: "MuniPay", en: "MuniPay" }, linea: { es: "Revisión completa para publicar una versión descargable.", en: "Full review to publish a downloadable version." }, estado: { es: "En revisión", en: "Under review" }, href: "/proyectos/munipay/" },
  { nombre: { es: "CUE Digital", en: "CUE Digital" }, linea: { es: "Cuaderno de campo agrícola con validaciones y trazabilidad. En rediseño.", en: "Agricultural field notebook with validations and traceability. Being redesigned." }, estado: { es: "En desarrollo", en: "In development" }, href: "/proyectos/cue-digital/" },
  { nombre: { es: "Lyfta (Garmin)", en: "Lyfta (Garmin)" }, linea: { es: "App de fuerza que envía el plan al reloj Garmin.", en: "Strength app that sends the plan to the Garmin watch." }, estado: { es: "En desarrollo", en: "In development" }, href: "/proyectos/garmin/" },
  { nombre: { es: "EntrenoLab", en: "EntrenoLab" }, linea: { es: "Gestión de un club de fútbol base, con datos privados del club.", en: "Youth football club management, with private club data." }, estado: { es: "En desarrollo", en: "In development" }, href: "/proyectos/entrenolab/" },
  { nombre: { es: "Data School", en: "Data School" }, linea: { es: "Portal de datos e IA con datasets y material verificado.", en: "Data and AI portal with datasets and verified material." }, estado: { es: "En desarrollo", en: "In development" }, href: "/proyectos/data-school/" },
  { nombre: { es: "Datos · finanzas", en: "Data · finance" }, linea: { es: "Análisis del precio horario de la luz (PVPC) con datos reales de Red Eléctrica.", en: "Hourly electricity price (PVPC) analysis with real Red Eléctrica data." }, estado: { es: "Publicada", en: "Published" }, href: "/datos/data-school-01/" },
  { nombre: { es: "Datos · Fórmula 1", en: "Data · Formula 1" }, linea: { es: "Cuánto se mueve la tabla entre parrilla y meta en 1.169 carreras.", en: "How much the order changes from grid to finish across 1,169 races." }, estado: { es: "Publicada", en: "Published" }, href: "/datos/data-school-02/" },
  { nombre: { es: "Datos · fútbol", en: "Data · football" }, linea: { es: "Goles y ventaja de local en el fútbol federado de Castilla y León, con la cobertura medida.", en: "Goals and home advantage in Castile and León federated football, with measured coverage." }, estado: { es: "Publicada", en: "Published" }, href: "/datos/data-school-03/" },
];
