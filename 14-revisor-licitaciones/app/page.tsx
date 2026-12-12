/**
 * Página principal. Es un componente de servidor: lee las bases, las grabaciones y las evals
 * al compilar, así la demo publicada es estática y no llama a la API.
 */
import { existsSync, readFileSync } from 'node:fs';
import Revisor, { type Licitacion } from '../src/componentes/Revisor';
import type { Verificacion } from '../src/lib/evaluacion';
import type { Empresa, Grabacion } from '../src/lib/informe';

const NOMBRES = ['mantencion-equipos', 'plataforma-reservas', 'insumos-impresion-3d'];

const leerJson = <T,>(ruta: string): T | null =>
  existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) as T : null;

export default function Pagina() {
  const evals = leerJson<Record<string, Verificacion[]>>('evals/resultados.json') ?? {};
  const licitaciones: Licitacion[] = NOMBRES.map((nombre) => ({
    nombre,
    bases: readFileSync(`bases/${nombre}.md`, 'utf8'),
    grabacion: leerJson<Grabacion>(`grabaciones/${nombre}.json`),
    evals: evals[nombre] ?? null,
  }));
  const empresa = leerJson<Empresa>('datos/empresa.json')!;
  return <Revisor licitaciones={licitaciones} empresaInicial={empresa} />;
}
