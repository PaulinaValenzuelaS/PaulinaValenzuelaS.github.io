/**
 * Compara los requisitos que extrajo el agente con el perfil de la empresa.
 * Es código determinista: el modelo lee las bases, pero quien decide si se cumple es esta función.
 */
import type { Empresa, Informe, Requisito } from './informe';
import { diasEntre } from './plazos';

export type Estado = 'cumple' | 'no_cumple' | 'preparar' | 'revisar';

export interface Revision {
  requisito: Requisito;
  estado: Estado;
  motivo: string;
}

export interface Alerta {
  nivel: 'alto' | 'medio';
  texto: string;
}

const normalizar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;

/** Indica si alguna certificación de la empresa coincide con alguna aceptada. */
export function tieneCertificacion(certificaciones: string[], aceptadas: string[]): string | null {
  for (const aceptada of aceptadas) {
    const buscada = normalizar(aceptada);
    const encontrada = certificaciones.find((c) => {
      const propia = normalizar(c);
      return propia.includes(buscada) || buscada.includes(propia);
    });
    if (encontrada) return encontrada;
  }
  return null;
}

function minimo(r: Requisito, valor: number, unidad: (n: number) => string): Revision {
  if (r.regla.minimo == null) return { requisito: r, estado: 'revisar', motivo: 'Las bases no indican un mínimo claro.' };
  return valor >= r.regla.minimo
    ? { requisito: r, estado: 'cumple', motivo: `Tienes ${unidad(valor)}; piden ${unidad(r.regla.minimo)}.` }
    : { requisito: r, estado: 'no_cumple', motivo: `Tienes ${unidad(valor)}; piden ${unidad(r.regla.minimo)}.` };
}

export function revisarRequisito(r: Requisito, e: Empresa): Revision {
  const anios = (n: number) => `${n} ${n === 1 ? 'año' : 'años'}`;
  switch (r.regla.tipo) {
    case 'experiencia_anios':
      return minimo(r, e.anios_experiencia, anios);
    case 'proyectos_similares':
      return minimo(r, e.proyectos_sector_publico, (n) => `${n} ${n === 1 ? 'proyecto' : 'proyectos'}`);
    case 'patrimonio_clp':
      return minimo(r, e.patrimonio_clp, pesos);
    case 'registro_proveedores':
      return e.registro_proveedores
        ? { requisito: r, estado: 'cumple', motivo: 'Estás inscrita en el Registro de Proveedores.' }
        : { requisito: r, estado: 'no_cumple', motivo: 'Inscríbete en el Registro de Proveedores antes de la adjudicación.' };
    case 'certificacion': {
      const encontrada = tieneCertificacion(e.certificaciones, r.regla.opciones);
      return encontrada
        ? { requisito: r, estado: 'cumple', motivo: `Tienes ${encontrada}.` }
        : { requisito: r, estado: 'no_cumple', motivo: `Piden ${r.regla.opciones.join(' o ')}.` };
    }
    case 'ubicacion': {
      const ok = r.regla.opciones.some((c) => normalizar(c) === normalizar(e.comuna));
      return ok
        ? { requisito: r, estado: 'cumple', motivo: `Estás en ${e.comuna}.` }
        : { requisito: r, estado: 'no_cumple', motivo: `Exigen presencia en ${r.regla.opciones.join(' o ')}; estás en ${e.comuna}.` };
    }
    case 'documento':
      return { requisito: r, estado: 'preparar', motivo: 'Documento que debes preparar y adjuntar.' };
    default:
      return { requisito: r, estado: 'revisar', motivo: 'Revísalo a mano.' };
  }
}

/** Revisa todos los requisitos y agrega alertas que se calculan con código. */
export function revisar(informe: Informe, e: Empresa, hoy: string): { revisiones: Revision[]; alertas: Alerta[] } {
  const revisiones = informe.requisitos.map((r) => revisarRequisito(r, e));
  const alertas: Alerta[] = [];

  const suma = informe.criterios.reduce((total, c) => total + c.ponderacion, 0);
  if (informe.criterios.length && Math.abs(suma - 100) > 0.01) {
    alertas.push({ nivel: 'alto', texto: `Las ponderaciones de evaluación suman ${suma}%, no 100%. Pide una aclaración en el período de consultas.` });
  }

  for (const g of informe.garantias) {
    const monto = g.monto_clp ?? (g.porcentaje != null && informe.licitacion.monto_clp != null
      ? informe.licitacion.monto_clp * g.porcentaje / 100 : null);
    if (monto != null && monto > e.garantia_maxima_clp) {
      const nombre = g.tipo === 'seriedad' ? 'de seriedad' : g.tipo === 'fiel_cumplimiento' ? 'de fiel cumplimiento' : '';
      alertas.push({ nivel: 'medio', texto: `La garantía ${nombre} (${pesos(monto)}) supera tu tope de ${pesos(e.garantia_maxima_clp)}.` });
    }
  }

  const porHito = new Map<string, Set<string>>();
  for (const p of informe.plazos) {
    const clave = normalizar(p.hito);
    porHito.set(clave, (porHito.get(clave) ?? new Set()).add(p.fecha));
  }
  for (const [hito, fechas] of porHito) {
    if (fechas.size > 1) alertas.push({ nivel: 'alto', texto: `El hito "${hito}" tiene fechas distintas: ${[...fechas].join(' y ')}.` });
  }

  // Si hay más de una fecha de cierre, se usa la más temprana: es la que no se puede perder.
  const cierre = informe.plazos.filter((p) => /cierre/i.test(p.hito)).map((p) => p.fecha).sort()[0];
  if (cierre) {
    const dias = diasEntre(hoy, cierre);
    if (dias < 0) alertas.push({ nivel: 'alto', texto: `El cierre de ofertas ya pasó (${cierre}).` });
    else if (dias <= 3) alertas.push({ nivel: 'alto', texto: `Quedan ${dias} días para el cierre de ofertas.` });
  }
  return { revisiones, alertas };
}
