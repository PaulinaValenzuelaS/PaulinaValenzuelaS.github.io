/**
 * Cliente mínimo de la API de chat de Ollama (http://localhost:11434/api/chat).
 * Ollama corre modelos abiertos en el propio computador: gratis y sin enviar datos afuera.
 */

export interface LlamadaHerramienta {
  function: { name: string; arguments: Record<string, unknown> };
}

export type MensajeChat =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: LlamadaHerramienta[] }
  | { role: 'tool'; content: string; tool_name: string };

export interface DefinicionHerramienta {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface PedidoChat {
  model: string;
  messages: MensajeChat[];
  tools?: DefinicionHerramienta[];
  /** Esquema JSON para obligar a que la respuesta sea un JSON válido con esa forma. */
  format?: Record<string, unknown>;
}

export interface RespuestaChat {
  model: string;
  message: { role: 'assistant'; content: string; tool_calls?: LlamadaHerramienta[] };
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
}

/** Función que envía un pedido al modelo. Las pruebas la reemplazan por una simulada. */
export type Chat = (pedido: PedidoChat) => Promise<RespuestaChat>;

export const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';

export const chatOllama: Chat = async (pedido) => {
  const respuesta = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...pedido,
      // Con streaming la respuesta empieza de inmediato: en CPU un informe largo tarda más de
      // 5 minutos y, sin streaming, fetch corta la conexión antes de recibir nada.
      stream: true,
      think: false,
      // Contexto amplio para que quepan las bases completas; temperatura 0 para respuestas estables.
      options: { num_ctx: 32768, temperature: 0 },
    }),
  });
  if (!respuesta.ok) {
    throw new Error(`Ollama respondió ${respuesta.status}: ${await respuesta.text()}. `
      + '¿Está abierto Ollama y descargado el modelo (ollama pull)?');
  }
  // Cada línea es un JSON parcial; se juntan el texto y las llamadas a herramientas.
  const final: RespuestaChat = { model: pedido.model, message: { role: 'assistant', content: '' } };
  const lector = respuesta.body!.pipeThrough(new TextDecoderStream()).getReader();
  let pendiente = '';
  const procesar = (linea: string) => {
    if (!linea.trim()) return;
    const parte = JSON.parse(linea) as RespuestaChat & { done?: boolean; error?: string };
    if (parte.error) throw new Error(`Ollama: ${parte.error}`);
    final.model = parte.model ?? final.model;
    final.message.content += parte.message?.content ?? '';
    if (parte.message?.tool_calls?.length) {
      final.message.tool_calls = [...(final.message.tool_calls ?? []), ...parte.message.tool_calls];
    }
    if (parte.done) {
      final.done_reason = parte.done_reason;
      final.prompt_eval_count = parte.prompt_eval_count;
      final.eval_count = parte.eval_count;
    }
  };
  for (;;) {
    const { value, done } = await lector.read();
    if (done) break;
    pendiente += value;
    const lineas = pendiente.split('\n');
    pendiente = lineas.pop() ?? '';
    lineas.forEach(procesar);
  }
  procesar(pendiente);
  return final;
};
