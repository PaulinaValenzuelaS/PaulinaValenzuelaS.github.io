/**
 * Ejecuta el agente con un modelo local (Ollama) y guarda la grabación en grabaciones/<bases>.json.
 *
 * Uso:  npm run revisar -- bases/mantencion-equipos.md
 * Requiere Ollama abierto y el modelo descargado (ollama pull qwen3:8b). No tiene costo.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { revisarBases } from '../src/agente/agente';

const rutas = process.argv.slice(2);
if (!rutas.length) {
  console.error('Uso: npm run revisar -- bases/<archivo>.md [otro.md ...]');
  process.exit(1);
}

for (const ruta of rutas) {
  const nombre = basename(ruta, '.md');
  console.log(`\n=== ${nombre}`);
  const grabacion = await revisarBases(nombre, readFileSync(ruta, 'utf8'), {
    alPaso: (paso) => console.log(paso.tipo !== 'herramienta'
      ? `  ${paso.tipo === 'control' ? '! control:' : '·'} ${paso.texto.slice(0, 160)}`
      : `  → ${paso.nombre} ${JSON.stringify(paso.entrada)}${paso.error ? ' (error)' : ''}`),
  });
  writeFileSync(`grabaciones/${nombre}.json`, `${JSON.stringify(grabacion, null, 2)}\n`);
  const { uso, segundos, informe } = grabacion;
  console.log(`  ${informe.requisitos.length} requisitos, ${informe.plazos.length} plazos, `
    + `${informe.riesgos.length} riesgos · ${segundos} s · ${uso.tokens_entrada} tokens leídos, `
    + `${uso.tokens_salida} escritos`);
}
