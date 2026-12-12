/**
 * Cálculo de plazos de compras públicas en Chile.
 *
 * Días hábiles: de lunes a viernes, sin festivos. Un plazo que vence en día inhábil
 * se traslada al día hábil siguiente (si las bases lo indican).
 */

/** Festivos de Chile cargados, entre el 1 de diciembre de 2026 y el 15 de junio de 2027. */
export const FERIADOS: ReadonlySet<string> = new Set([
  '2026-12-08', // Inmaculada Concepción
  '2026-12-25', // Navidad
  '2027-01-01', // Año Nuevo
  '2027-03-26', // Viernes Santo
  '2027-03-27', // Sábado Santo
  '2027-05-01', // Día del Trabajo
  '2027-05-21', // Glorias Navales
]);

export const CALENDARIO_DESDE = '2026-12-01';
export const CALENDARIO_HASTA = '2027-06-15';

const DIA_MS = 86_400_000;

/** Convierte "AAAA-MM-DD" en una fecha UTC, o lanza un error si no es válida. */
export function leerFecha(texto: string): Date {
  const coincide = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!coincide) throw new Error(`Fecha inválida: "${texto}". Usa el formato AAAA-MM-DD.`);
  const fecha = new Date(Date.UTC(+coincide[1], +coincide[2] - 1, +coincide[3]));
  if (fecha.toISOString().slice(0, 10) !== texto) throw new Error(`La fecha ${texto} no existe.`);
  return fecha;
}

export function aTexto(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function sumarUnDia(fecha: Date): Date {
  return new Date(fecha.getTime() + DIA_MS);
}

export function esHabil(fecha: Date): boolean {
  const dia = fecha.getUTCDay();
  return dia !== 0 && dia !== 6 && !FERIADOS.has(aTexto(fecha));
}

function revisarCalendario(fecha: Date): void {
  const texto = aTexto(fecha);
  if (texto < CALENDARIO_DESDE || texto > CALENDARIO_HASTA) {
    throw new Error(`La fecha ${texto} está fuera del calendario de festivos cargado `
      + `(${CALENDARIO_DESDE} a ${CALENDARIO_HASTA}).`);
  }
}

export type TipoDias = 'habiles' | 'corridos';

export interface ResultadoPlazo {
  fecha: string;
  explicacion: string;
}

/**
 * Suma `dias` a `inicio`. El día de inicio no se cuenta.
 * Con `trasladarSiInhabil`, un plazo de días corridos que cae en día inhábil
 * pasa al día hábil siguiente.
 */
export function calcularPlazo(inicio: string, dias: number, tipo: TipoDias,
  trasladarSiInhabil = false): ResultadoPlazo {
  if (!Number.isInteger(dias) || dias < 0) throw new Error('Los días deben ser un entero mayor o igual a 0.');
  let fecha = leerFecha(inicio);
  revisarCalendario(fecha);
  const omitidos: string[] = [];
  if (tipo === 'corridos') {
    fecha = new Date(fecha.getTime() + dias * DIA_MS);
  } else {
    for (let restantes = dias; restantes > 0;) {
      fecha = sumarUnDia(fecha);
      revisarCalendario(fecha);
      if (esHabil(fecha)) restantes -= 1;
      else if (FERIADOS.has(aTexto(fecha))) omitidos.push(aTexto(fecha));
    }
  }
  revisarCalendario(fecha);
  let traslado = '';
  if (trasladarSiInhabil && !esHabil(fecha)) {
    const original = aTexto(fecha);
    while (!esHabil(fecha)) fecha = sumarUnDia(fecha);
    traslado = ` Cae en día inhábil (${original}), así que pasa a ${aTexto(fecha)}.`;
  }
  const festivos = omitidos.length ? ` Se omiten los festivos ${omitidos.join(', ')}.` : '';
  return {
    fecha: aTexto(fecha),
    explicacion: `${inicio} + ${dias} días ${tipo === 'habiles' ? 'hábiles' : 'corridos'}`
      + ` = ${aTexto(fecha)}.${festivos}${traslado}`,
  };
}

/** Días corridos desde `desde` hasta `hasta` (negativo si `hasta` ya pasó). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((leerFecha(hasta).getTime() - leerFecha(desde).getTime()) / DIA_MS);
}
