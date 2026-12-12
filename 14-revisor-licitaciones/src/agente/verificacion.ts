/**
 * Controles que el código aplica al trabajo del agente. Un modelo pequeño tiende a saltarse
 * secciones, a no usar las herramientas o a inventar fechas: estos controles lo detectan y
 * le devuelven instrucciones concretas para corregirse.
 */
import { buscarTermino, idsDeSeccion, type Seccion } from '../lib/bases';
import type { Informe } from '../lib/informe';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Fechas escritas en las bases ("14 de diciembre de 2026"), en formato AAAA-MM-DD. */
export function fechasExplicitas(texto: string): Set<string> {
  const fechas = new Set<string>();
  const patron = /(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre) de (\d{4})/gi;
  for (const [, dia, mes, anio] of texto.matchAll(patron)) {
    const m = MESES.indexOf(mes.toLowerCase()) + 1;
    fechas.add(`${anio}-${String(m).padStart(2, '0')}-${dia.padStart(2, '0')}`);
  }
  return fechas;
}

/** Revisa la fase de investigación antes de dejar terminar al agente. */
export function revisarInvestigacion(secciones: Seccion[], leidas: Set<string>, calculosDePlazo: number): string[] {
  const problemas: string[] = [];
  const faltan = secciones.filter((s) => s.id !== 's0' && !leidas.has(s.id)).map((s) => `${s.id} (${s.titulo})`);
  if (faltan.length) problemas.push(`Aún no lees estas secciones: ${faltan.join(', ')}. Léelas con leer_seccion.`);
  const hayPlazosRelativos = secciones.some((s) => /\d+\s+d[ií]as/i.test(s.texto));
  if (hayPlazosRelativos && calculosDePlazo === 0) {
    problemas.push('Las bases tienen plazos en días y no has calculado ninguno. Usa calcular_plazo para cada uno, '
      + 'partiendo de la fecha de publicación o del hito que indiquen las bases.');
  }
  return problemas;
}

/** Revisa el informe contra las bases y los cálculos hechos por las herramientas. */
export function revisarInforme(informe: Informe, secciones: Seccion[], fechasCalculadas: Set<string>): string[] {
  const problemas: string[] = [];
  const texto = secciones.map((s) => s.texto).join('\n');
  const validas = new Set([...fechasExplicitas(texto), ...fechasCalculadas]);

  for (const p of informe.plazos) {
    if (!validas.has(p.fecha)) {
      problemas.push(`El plazo "${p.hito}" tiene la fecha ${p.fecha}, que no aparece en las bases ni en tus cálculos. `
        + `Fechas válidas: ${[...validas].sort().join(', ')}.`);
    }
  }
  if (!validas.has(informe.licitacion.publicacion)) {
    problemas.push(`La fecha de publicación ${informe.licitacion.publicacion} no aparece en las bases.`);
  }
  if (!informe.garantias.length && buscarTermino(secciones, 'garantía').length) {
    problemas.push('Las bases mencionan garantías y el informe no tiene ninguna. Revisa la sección de garantías.');
  }
  const ids = new Set(secciones.map((s) => s.id));
  const sinSeccion = [...informe.requisitos, ...informe.plazos, ...informe.garantias, ...informe.riesgos]
    .flatMap((x) => idsDeSeccion(x.seccion)).filter((id) => !ids.has(id));
  if (sinSeccion.length) {
    problemas.push(`Estas secciones no existen: ${[...new Set(sinSeccion)].map((id) => `"${id}"`).join(', ')}. `
      + `Usa los IDs de listar_secciones (${[...ids].join(', ')}).`);
  }

  const suma = informe.criterios.reduce((t, c) => t + c.ponderacion, 0);
  const dicePonderacion = informe.riesgos.some((r) => /ponderaci/i.test(`${r.titulo} ${r.detalle}`) && /100/.test(`${r.titulo} ${r.detalle}`));
  if (informe.criterios.length && Math.abs(suma - 100) < 0.01 && dicePonderacion) {
    problemas.push('Un riesgo dice que las ponderaciones no suman 100%, pero suman exactamente 100%. Quita ese riesgo.');
  }
  return problemas;
}
