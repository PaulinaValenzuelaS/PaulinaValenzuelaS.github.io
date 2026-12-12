/**
 * Evals: compara el informe del agente con las respuestas correctas escritas a mano.
 * Cada verificación vale 1 punto. Es determinista: no usa un modelo como juez.
 */
import type { Informe } from './informe';

export interface Esperado {
  requisitos: { tipo: string; minimo?: number; incluye?: string }[];
  plazos: { hito: string; fecha: string }[];
  garantias: { tipo: string; monto_clp?: number; porcentaje?: number }[];
  ponderacion_total: number;
  riesgos: { nombre: string; incluye: string[] }[];
}

export interface Verificacion {
  grupo: 'Requisitos' | 'Plazos' | 'Garantías' | 'Ponderación' | 'Riesgos';
  nombre: string;
  ok: boolean;
}

const normalizar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

const contiene = (texto: string, buscado: string) => normalizar(texto).includes(normalizar(buscado));

const NOMBRES: Record<string, string> = {
  experiencia_anios: 'Experiencia (años)', proyectos_similares: 'Proyectos similares',
  patrimonio_clp: 'Patrimonio', registro_proveedores: 'Registro de Proveedores',
  certificacion: 'Certificación', ubicacion: 'Ubicación', documento: 'Documento', otro: 'Otro',
  seriedad: 'Seriedad', fiel_cumplimiento: 'Fiel cumplimiento',
};

export function evaluar(informe: Informe, esperado: Esperado): Verificacion[] {
  const v: Verificacion[] = [];

  for (const e of esperado.requisitos) {
    const ok = informe.requisitos.some((r) => r.regla.tipo === e.tipo
      && (e.minimo == null || r.regla.minimo === e.minimo)
      && (e.incluye == null || contiene(`${r.descripcion} ${r.regla.opciones.join(' ')}`, e.incluye)));
    const detalle = e.minimo != null ? ` ≥ ${e.minimo.toLocaleString('es-CL')}` : e.incluye ? `: ${e.incluye}` : '';
    v.push({ grupo: 'Requisitos', nombre: `${NOMBRES[e.tipo] ?? e.tipo}${detalle}`, ok });
  }

  for (const e of esperado.plazos) {
    const ok = informe.plazos.some((p) => contiene(p.hito, e.hito) && p.fecha === e.fecha);
    v.push({ grupo: 'Plazos', nombre: `${e.hito[0].toUpperCase()}${e.hito.slice(1)}: ${e.fecha}`, ok });
  }

  for (const e of esperado.garantias) {
    const ok = informe.garantias.some((g) => g.tipo === e.tipo
      && (e.monto_clp == null || g.monto_clp === e.monto_clp)
      && (e.porcentaje == null || g.porcentaje === e.porcentaje));
    const valor = e.monto_clp != null ? `$${e.monto_clp.toLocaleString('es-CL')}` : `${e.porcentaje}%`;
    v.push({ grupo: 'Garantías', nombre: `${NOMBRES[e.tipo] ?? e.tipo} ${valor}`, ok });
  }

  const suma = informe.criterios.reduce((total, c) => total + c.ponderacion, 0);
  v.push({ grupo: 'Ponderación', nombre: `suma ${esperado.ponderacion_total}%`,
    ok: Math.abs(suma - esperado.ponderacion_total) < 0.01 });

  for (const e of esperado.riesgos) {
    const ok = informe.riesgos.some((r) => e.incluye.every((k) => contiene(`${r.titulo} ${r.detalle}`, k)));
    v.push({ grupo: 'Riesgos', nombre: e.nombre, ok });
  }
  return v;
}
