/**
 * Agente que revisa bases de licitación con un modelo abierto que corre en local (Ollama).
 *
 * Fase 1, investigación: un ciclo en el que el modelo decide qué herramienta usar
 * (listar secciones, leer, buscar, calcular plazos) hasta que termina de leer.
 * Fase 2, informe: se le pide el informe como JSON con un esquema obligatorio; Zod lo valida
 * y, si falla, el error vuelve al modelo para que lo corrija.
 *
 * En ambas fases el código controla el trabajo (verificacion.ts): no deja terminar si faltan
 * secciones por leer o plazos por calcular, y rechaza fechas que no salen de las bases ni de
 * los cálculos. Así un modelo pequeño y gratuito llega a un resultado confiable.
 *
 * Las fechas las calcula siempre `calcular_plazo` (código determinista), nunca el modelo.
 */
import * as z from 'zod';
import { buscarTermino, dividirSecciones } from '../lib/bases';
import { Informe, type Grabacion, type Paso } from '../lib/informe';
import { calcularPlazo } from '../lib/plazos';
import { chatOllama, type Chat, type DefinicionHerramienta, type MensajeChat } from './ollama';
import { revisarInforme, revisarInvestigacion } from './verificacion';

export const MODELO = process.env.MODELO ?? 'qwen3:8b';

const SISTEMA = `Eres analista de licitaciones públicas en Chile. Revisas bases de licitación
para una pyme que decide si postular. Tu trabajo es extraer con exactitud lo que piden y
detectar riesgos, no opinar sobre si la empresa cumple (eso lo calcula otro sistema).

Cómo trabajar:
- Empieza con listar_secciones y lee TODAS las secciones con leer_seccion, incluidos los anexos:
  los requisitos importantes a veces están escondidos en un anexo.
- Usa buscar_texto para cruzar datos que aparecen en más de un lugar (fechas, montos, porcentajes)
  y detectar contradicciones entre secciones.
- Calcula cada fecha con calcular_plazo. No calcules fechas de memoria. Respeta si las bases
  hablan de días hábiles o corridos, y la regla de traslado cuando el plazo vence en día inhábil.
- Si las bases dan una fecha explícita, úsala tal cual.
- Cuando hayas leído todo y calculado todas las fechas, responde "Listo" sin llamar herramientas.`;

const PEDIDO_INFORME = `Ahora entrega el informe en JSON, con el esquema indicado y en español.
- requisitos: cada uno con su regla. experiencia_anios, proyectos_similares y patrimonio_clp llevan
  "minimo"; certificacion lleva en "opciones" las certificaciones aceptadas; ubicacion lleva las
  comunas en "opciones"; registro_proveedores; documento para lo que hay que preparar y adjuntar
  (declaraciones, fichas, muestras). "seccion" es el ID de la sección (por ejemplo "s5").
- plazos: usa las fechas que calculó calcular_plazo o las explícitas de las bases. Si dos secciones
  dan fechas distintas para el mismo hito, registra ambas.
- garantias: monto en pesos o porcentaje del contrato.
- criterios: copia las ponderaciones tal como aparecen, aunque no sumen 100.
- riesgos: plazos cortos, garantías o multas altas, requisitos escondidos en anexos, ponderaciones
  que no suman 100%, fechas contradictorias, cesión de propiedad intelectual, término anticipado.`;

interface Herramienta<T extends z.ZodType> {
  nombre: string;
  descripcion: string;
  entrada: T;
  ejecutar: (entrada: z.infer<T>) => string;
}

const herramienta = <T extends z.ZodType>(h: Herramienta<T>) => h;

export interface Opciones {
  chat?: Chat;
  modelo?: string;
  maxVueltas?: number;
  alPaso?: (paso: Paso) => void;
}

/** Revisa unas bases y devuelve la grabación completa de la ejecución. */
export async function revisarBases(nombre: string, markdown: string, opciones: Opciones = {}): Promise<Grabacion> {
  const chat = opciones.chat ?? chatOllama;
  const modelo = opciones.modelo ?? MODELO;
  const secciones = dividirSecciones(markdown);
  const pasos: Paso[] = [];
  const uso = { tokens_entrada: 0, tokens_salida: 0 };
  const registrar = (paso: Paso) => { pasos.push(paso); opciones.alPaso?.(paso); };
  const leidas = new Set<string>();
  const fechasCalculadas = new Set<string>();
  let calculosDePlazo = 0;

  const herramientas = [
    herramienta({
      nombre: 'listar_secciones',
      descripcion: 'Lista las secciones de las bases con su ID, título y largo en caracteres.',
      entrada: z.object({}),
      ejecutar: () => JSON.stringify(secciones.map((s) => ({ id: s.id, titulo: s.titulo, caracteres: s.texto.length }))),
    }),
    herramienta({
      nombre: 'leer_seccion',
      descripcion: 'Devuelve el texto completo de una sección por su ID (por ejemplo "s3").',
      entrada: z.object({ id: z.string() }),
      ejecutar: ({ id }) => {
        const s = secciones.find((x) => x.id === id);
        if (!s) throw new Error(`No existe la sección ${id}. Usa listar_secciones.`);
        leidas.add(id);
        return `## ${s.titulo}\n${s.texto}`;
      },
    }),
    herramienta({
      nombre: 'buscar_texto',
      descripcion: 'Busca un término en todas las secciones (sin distinguir mayúsculas ni tildes) '
        + 'y devuelve cada línea donde aparece. Sirve para cruzar fechas y montos.',
      entrada: z.object({ termino: z.string() }),
      ejecutar: ({ termino }) => {
        const encontrados = buscarTermino(secciones, termino);
        return encontrados.length ? JSON.stringify(encontrados) : 'Sin resultados.';
      },
    }),
    herramienta({
      nombre: 'calcular_plazo',
      descripcion: 'Suma días hábiles o corridos a una fecha, con el calendario de festivos de Chile. '
        + 'El día de inicio no se cuenta. Días hábiles: lunes a viernes sin festivos. '
        + 'trasladar_si_inhabil mueve al día hábil siguiente un plazo que vence en día inhábil.',
      entrada: z.object({
        inicio: z.string().describe('AAAA-MM-DD'),
        dias: z.number().int().min(0),
        tipo: z.enum(['habiles', 'corridos']),
        trasladar_si_inhabil: z.boolean(),
      }),
      ejecutar: (e) => {
        const resultado = calcularPlazo(e.inicio, e.dias, e.tipo, e.trasladar_si_inhabil);
        calculosDePlazo += 1;
        fechasCalculadas.add(resultado.fecha);
        return JSON.stringify(resultado);
      },
    }),
  ];

  const definiciones: DefinicionHerramienta[] = herramientas.map((h) => ({
    type: 'function',
    function: { name: h.nombre, description: h.descripcion, parameters: z.toJSONSchema(h.entrada) as Record<string, unknown> },
  }));

  const mensajes: MensajeChat[] = [
    { role: 'system', content: SISTEMA },
    { role: 'user', content: `Revisa las bases "${nombre}". Tienen ${secciones.length} secciones.` },
  ];
  const inicio = Date.now();
  let modeloUsado = modelo;
  let recordatorios = 0;

  // Fase 1: el modelo elige herramientas hasta que termina de investigar.
  for (let vuelta = 0; vuelta < (opciones.maxVueltas ?? 30); vuelta++) {
    const r = await chat({ model: modelo, messages: mensajes, tools: definiciones });
    modeloUsado = r.model;
    uso.tokens_entrada += r.prompt_eval_count ?? 0;
    uso.tokens_salida += r.eval_count ?? 0;
    const { content, tool_calls: llamadas } = r.message;
    if (content.trim()) registrar({ tipo: 'texto', texto: content.trim() });
    mensajes.push({ role: 'assistant', content, ...(llamadas?.length ? { tool_calls: llamadas } : {}) });
    if (!llamadas?.length) {
      // El modelo quiere terminar: el código revisa si de verdad leyó todo y calculó los plazos.
      const problemas = revisarInvestigacion(secciones, leidas, calculosDePlazo);
      if (!problemas.length || recordatorios >= 3) break;
      recordatorios += 1;
      registrar({ tipo: 'control', texto: problemas.join(' ') });
      mensajes.push({ role: 'user', content: `Antes de terminar:\n- ${problemas.join('\n- ')}` });
      continue;
    }

    for (const llamada of llamadas) {
      const { name, arguments: argumentos } = llamada.function;
      const h = herramientas.find((x) => x.nombre === name);
      let resultado: string;
      let error = false;
      try {
        if (!h) throw new Error(`No existe la herramienta ${name}.`);
        const entrada = h.entrada.safeParse(argumentos ?? {});
        if (!entrada.success) throw new Error(`Argumentos inválidos: ${z.prettifyError(entrada.error)}`);
        resultado = (h.ejecutar as (e: unknown) => string)(entrada.data);
      } catch (e) {
        resultado = `Error: ${e instanceof Error ? e.message : String(e)}`;
        error = true;
      }
      registrar({ tipo: 'herramienta', nombre: name, entrada: argumentos, resultado, error });
      mensajes.push({ role: 'tool', content: resultado, tool_name: name });
    }
  }

  // Fase 2: informe en JSON con esquema obligatorio, validado con Zod.
  mensajes.push({ role: 'user', content: PEDIDO_INFORME });
  const esquema = z.toJSONSchema(Informe) as Record<string, unknown>;
  const INTENTOS = 4;
  for (let intento = 1; intento <= INTENTOS; intento++) {
    const r = await chat({ model: modelo, messages: mensajes, format: esquema });
    uso.tokens_entrada += r.prompt_eval_count ?? 0;
    uso.tokens_salida += r.eval_count ?? 0;
    let problema: string;
    try {
      const validado = Informe.safeParse(JSON.parse(r.message.content));
      const revision = validado.success ? revisarInforme(validado.data, secciones, fechasCalculadas) : [];
      if (validado.success && revision.length && intento < INTENTOS) {
        registrar({ tipo: 'control', texto: `El informe tiene datos que no cuadran con las bases: ${revision.join(' ')}` });
        mensajes.push({ role: 'assistant', content: r.message.content },
          { role: 'user', content: `Corrige el informe:\n- ${revision.join('\n- ')}\nEntrégalo completo.` });
        continue;
      }
      if (validado.success) {
        if (revision.length) registrar({ tipo: 'control', texto: `Quedaron sin corregir: ${revision.join(' ')}` });
        registrar({ tipo: 'herramienta', nombre: 'entregar_informe', entrada: { intento },
          resultado: `Informe válido: ${validado.data.requisitos.length} requisitos, ${validado.data.plazos.length} plazos, `
            + `${validado.data.riesgos.length} riesgos.`, error: false });
        return {
          bases: nombre,
          modelo: modeloUsado,
          fecha: new Date().toISOString(),
          segundos: Math.round((Date.now() - inicio) / 1000),
          uso,
          pasos,
          informe: validado.data,
        };
      }
      problema = z.prettifyError(validado.error);
    } catch (e) {
      problema = `El texto no es JSON válido: ${e instanceof Error ? e.message : String(e)}`;
    }
    registrar({ tipo: 'herramienta', nombre: 'entregar_informe', entrada: { intento }, resultado: problema, error: true });
    mensajes.push({ role: 'assistant', content: r.message.content },
      { role: 'user', content: `El informe no cumple el esquema:\n${problema}\nCorrígelo y entrégalo completo.` });
  }
  throw new Error(`El agente no entregó un informe válido en ${INTENTOS} intentos.`);
}
