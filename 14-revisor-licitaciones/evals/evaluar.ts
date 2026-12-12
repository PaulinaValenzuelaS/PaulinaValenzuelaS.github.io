/**
 * Corre las evals sobre las grabaciones y guarda el resultado para la demo.
 *
 * Uso:  npm run evals
 * No llama a la API: evalúa lo que el agente ya respondió en grabaciones/.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { evaluar, type Esperado, type Verificacion } from '../src/lib/evaluacion';
import type { Grabacion } from '../src/lib/informe';

const resultados: Record<string, Verificacion[]> = {};
let total = 0;
let aciertos = 0;

for (const archivo of readdirSync('evals/esperado').filter((a) => a.endsWith('.json')).sort()) {
  const nombre = archivo.replace(/\.json$/, '');
  const ruta = `grabaciones/${nombre}.json`;
  if (!existsSync(ruta)) {
    console.log(`${nombre}: sin grabación (ejecuta npm run revisar -- bases/${nombre}.md)`);
    continue;
  }
  const grabacion: Grabacion = JSON.parse(readFileSync(ruta, 'utf8'));
  const esperado: Esperado = JSON.parse(readFileSync(`evals/esperado/${archivo}`, 'utf8'));
  const verificaciones = evaluar(grabacion.informe, esperado);
  resultados[nombre] = verificaciones;
  const ok = verificaciones.filter((x) => x.ok).length;
  total += verificaciones.length;
  aciertos += ok;
  console.log(`\n${nombre}: ${ok}/${verificaciones.length}`);
  for (const x of verificaciones) console.log(`  ${x.ok ? '✔' : '✖'} ${x.grupo}: ${x.nombre}`);
}

if (total) {
  console.log(`\nTotal: ${aciertos}/${total} (${Math.round((100 * aciertos) / total)}%)`);
  writeFileSync('evals/resultados.json', `${JSON.stringify(resultados, null, 2)}\n`);
}
