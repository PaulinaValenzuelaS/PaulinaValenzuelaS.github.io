/**
 * Prueba el ciclo del agente sin un modelo real: el chat simulado responde con
 * llamadas a herramientas guionadas, como lo haría Ollama.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { revisarBases } from '../src/agente/agente';
import type { Informe } from '../src/lib/informe';
import type { Chat, LlamadaHerramienta, PedidoChat, RespuestaChat } from '../src/agente/ollama';

const BASES = `# Bases de prueba

## 1. Plazos

Cierre: 10 días hábiles desde el 14 de diciembre de 2026.
`;

const informe: Informe = {
  licitacion: { id: 'T-1', nombre: 'Prueba', organismo: 'Org', monto_clp: null, publicacion: '2026-12-14' },
  requisitos: [],
  plazos: [{ hito: 'Cierre de ofertas', fecha: '2026-12-29', hora: null, seccion: 's1', calculo: '10 días hábiles' }],
  garantias: [],
  criterios: [],
  riesgos: [],
  resumen: 'Ok.',
};

const llamar = (name: string, args: Record<string, unknown>): LlamadaHerramienta =>
  ({ function: { name, arguments: args } });

const respuesta = (content: string, tool_calls?: LlamadaHerramienta[]): RespuestaChat => ({
  model: 'qwen3:8b',
  message: { role: 'assistant', content, ...(tool_calls ? { tool_calls } : {}) },
  prompt_eval_count: 100,
  eval_count: 20,
});

/** Devuelve un chat que responde con el guion y guarda cada pedido. */
function simular(guion: RespuestaChat[]): { chat: Chat; pedidos: PedidoChat[] } {
  const pedidos: PedidoChat[] = [];
  const chat: Chat = async (pedido) => {
    pedidos.push(structuredClone(pedido));
    const siguiente = guion[pedidos.length - 1];
    if (!siguiente) throw new Error('El guion se acabó');
    return siguiente;
  };
  return { chat, pedidos };
}

test('el agente ejecuta las herramientas, registra los pasos y valida el informe', async () => {
  const { chat, pedidos } = simular([
    respuesta('Reviso las secciones.', [llamar('listar_secciones', {})]),
    respuesta('', [
      llamar('calcular_plazo', { inicio: '2026-12-14', dias: 10, tipo: 'habiles', trasladar_si_inhabil: false }),
      llamar('leer_seccion', { id: 's99' }),
      llamar('leer_seccion', { id: 's1' }),
      llamar('calcular_plazo', { inicio: '2026-12-14', dias: 'diez' }),
    ]),
    respuesta('Listo'),
    respuesta('{"resumen": "incompleto"}'),
    respuesta(JSON.stringify(informe)),
  ]);

  const grabacion = await revisarBases('prueba', BASES, { chat });

  assert.equal(pedidos.length, 5);
  assert.deepEqual(pedidos[0].tools?.map((t) => t.function.name),
    ['listar_secciones', 'leer_seccion', 'buscar_texto', 'calcular_plazo']);
  assert.deepEqual(grabacion.informe, informe);
  assert.deepEqual(grabacion.uso, { tokens_entrada: 500, tokens_salida: 100 });

  const herramientas = grabacion.pasos.filter((p) => p.tipo === 'herramienta');
  assert.deepEqual(herramientas.map((p) => [p.nombre, p.error]), [
    ['listar_secciones', false],
    ['calcular_plazo', false],
    ['leer_seccion', true],
    ['leer_seccion', false],
    ['calcular_plazo', true],
    ['entregar_informe', true],
    ['entregar_informe', false],
  ]);
  assert.match(herramientas[1].resultado, /2026-12-29/);
  assert.match(herramientas[4].resultado, /Argumentos inválidos/);

  // Los errores vuelven al modelo para que se corrija.
  const resultados = pedidos[2].messages.filter((m) => m.role === 'tool').map((m) => m.content).join('\n');
  assert.match(resultados, /No existe la secci/);
  assert.ok(pedidos[3].format, 'el informe se pide con un esquema JSON');
  assert.match(pedidos[4].messages.at(-1)!.content, /no cumple el esquema/);
});

test('el código no deja terminar sin leer todo ni calcular plazos, y rechaza fechas inventadas', async () => {
  const inventado = { ...informe, plazos: [{ ...informe.plazos[0], fecha: '2023-09-10' }] };
  const { chat, pedidos } = simular([
    respuesta('Listo'),
    respuesta('', [llamar('leer_seccion', { id: 's1' }),
      llamar('calcular_plazo', { inicio: '2026-12-14', dias: 10, tipo: 'habiles', trasladar_si_inhabil: false })]),
    respuesta('Listo'),
    respuesta(JSON.stringify(inventado)),
    respuesta(JSON.stringify(informe)),
  ]);
  const grabacion = await revisarBases('prueba', BASES, { chat });
  const controles = grabacion.pasos.filter((p) => p.tipo === 'control').map((p) => p.texto);
  assert.equal(controles.length, 2);
  assert.match(controles[0], /s1/);
  assert.match(controles[0], /calcular_plazo/);
  assert.match(controles[1], /2023-09-10/);
  assert.match(pedidos[4].messages.at(-1)!.content, /Fechas válidas: .*2026-12-29/);
  assert.equal(grabacion.informe.plazos[0].fecha, '2026-12-29');
});

test('falla con un mensaje claro si nunca entrega un informe válido', async () => {
  const { chat } = simular([
    respuesta('', [llamar('leer_seccion', { id: 's1' }),
      llamar('calcular_plazo', { inicio: '2026-12-14', dias: 10, tipo: 'habiles', trasladar_si_inhabil: false })]),
    respuesta('Listo'), respuesta('no es JSON'), respuesta('{}'), respuesta('[]'), respuesta('null'),
  ]);
  await assert.rejects(revisarBases('prueba', BASES, { chat }), /4 intentos/);
});
