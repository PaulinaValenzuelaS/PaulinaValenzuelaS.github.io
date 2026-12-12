/**
 * Esquema del informe que entrega el agente. Zod lo valida en la herramienta
 * `entregar_informe` y la misma definición tipa la interfaz.
 */
import * as z from 'zod';

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Fecha en formato AAAA-MM-DD');
const seccion = z.string().describe('ID de la sección donde aparece, por ejemplo "s5"');

export const TIPOS_REGLA = ['experiencia_anios', 'proyectos_similares', 'certificacion',
  'patrimonio_clp', 'registro_proveedores', 'ubicacion', 'documento', 'otro'] as const;

export const Requisito = z.object({
  id: z.string().describe('R1, R2, ...'),
  descripcion: z.string(),
  seccion,
  regla: z.object({
    tipo: z.enum(TIPOS_REGLA).describe(
      'experiencia_anios y proyectos_similares y patrimonio_clp usan "minimo"; '
      + 'certificacion usa "opciones" con las certificaciones aceptadas (basta una); '
      + 'ubicacion usa "opciones" con las comunas; documento es algo que hay que preparar '
      + 'y adjuntar (declaraciones, fichas, muestras)'),
    minimo: z.number().nullable(),
    opciones: z.array(z.string()),
  }),
});

export const Informe = z.object({
  licitacion: z.object({
    id: z.string(),
    nombre: z.string(),
    organismo: z.string(),
    monto_clp: z.number().nullable(),
    publicacion: fecha,
  }),
  requisitos: z.array(Requisito),
  plazos: z.array(z.object({
    hito: z.string().describe('Por ejemplo "Cierre de ofertas"'),
    fecha,
    hora: z.string().nullable().describe('HH:MM o null'),
    seccion,
    calculo: z.string().describe('Cómo se obtuvo la fecha'),
  })),
  garantias: z.array(z.object({
    tipo: z.enum(['seriedad', 'fiel_cumplimiento', 'otra']),
    monto_clp: z.number().nullable(),
    porcentaje: z.number().nullable().describe('Porcentaje del contrato, por ejemplo 5'),
    vigencia: z.string(),
    seccion,
  })),
  criterios: z.array(z.object({ criterio: z.string(), ponderacion: z.number() })),
  riesgos: z.array(z.object({
    nivel: z.enum(['alto', 'medio', 'bajo']),
    titulo: z.string(),
    detalle: z.string(),
    seccion,
  })),
  resumen: z.string().describe('Dos o tres frases para decidir si conviene postular'),
});

export type Informe = z.infer<typeof Informe>;
export type Requisito = z.infer<typeof Requisito>;

/** Perfil de la empresa que postula. Se edita en la demo. */
export interface Empresa {
  nombre: string;
  anios_experiencia: number;
  proyectos_sector_publico: number;
  certificaciones: string[];
  patrimonio_clp: number;
  registro_proveedores: boolean;
  comuna: string;
  garantia_maxima_clp: number;
}

/** Un paso del agente, tal como queda en la grabación. */
export type Paso =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'control'; texto: string }
  | { tipo: 'herramienta'; nombre: string; entrada: unknown; resultado: string; error: boolean };

/** Grabación real de una revisión: lo que se muestra en la demo publicada. */
export interface Grabacion {
  bases: string;
  modelo: string;
  fecha: string;
  segundos: number;
  uso: { tokens_entrada: number; tokens_salida: number };
  pasos: Paso[];
  informe: Informe;
}
