'use client';

/**
 * Interfaz de la demo: reproduce la grabación del agente, muestra su informe y
 * recalcula el cumplimiento con el perfil de empresa que edita quien visita.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { dividirSecciones, idsDeSeccion } from '../lib/bases';
import { revisar, type Estado } from '../lib/cumplimiento';
import type { Verificacion } from '../lib/evaluacion';
import type { Empresa, Grabacion, Paso } from '../lib/informe';
import { diasEntre } from '../lib/plazos';

export interface Licitacion {
  nombre: string;
  bases: string;
  grabacion: Grabacion | null;
  evals: Verificacion[] | null;
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;
const fechaLarga = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-CL',
  { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const ESTADOS: Record<Estado, { icono: string; texto: string }> = {
  cumple: { icono: '✔', texto: 'Cumple' },
  no_cumple: { icono: '✖', texto: 'No cumple' },
  preparar: { icono: '✎', texto: 'Preparar' },
  revisar: { icono: '?', texto: 'Revisar' },
};

const HERRAMIENTAS: Record<string, string> = {
  listar_secciones: 'Lista las secciones',
  leer_seccion: 'Lee una sección',
  buscar_texto: 'Busca en todas las secciones',
  calcular_plazo: 'Calcula un plazo',
  entregar_informe: 'Entrega el informe',
};

function resumirEntrada(entrada: unknown): string {
  if (entrada == null || typeof entrada !== 'object') return '';
  const texto = Object.entries(entrada as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? `"${v}"` : JSON.stringify(v)}`).join(', ');
  return texto.length > 90 ? `${texto.slice(0, 90)}…` : texto;
}

function PasoAgente({ paso, numero, titulos }: { paso: Paso; numero: number; titulos: Map<string, string> }) {
  if (paso.tipo === 'texto') {
    return <li className="paso-texto"><span className="num">{numero}</span><p>{paso.texto}</p></li>;
  }
  if (paso.tipo === 'control') {
    return (
      <li className="paso-control">
        <span className="num">{numero}</span>
        <p><span className="etiqueta medio">control del código</span> {paso.texto}</p>
      </li>
    );
  }
  const entrada = paso.entrada as Record<string, unknown> | null;
  const seccion = paso.nombre === 'leer_seccion' && entrada?.id ? titulos.get(String(entrada.id)) : null;
  return (
    <li className={`paso-herramienta${paso.error ? ' con-error' : ''}`}>
      <span className="num">{numero}</span>
      <details>
        <summary>
          <code>{paso.nombre}</code> <span className="pista">{HERRAMIENTAS[paso.nombre] ?? ''}</span>
          <span className="entrada">{seccion ? `${String(entrada?.id)} · ${seccion}` : resumirEntrada(paso.entrada)}</span>
          {paso.error && <span className="etiqueta alto">error</span>}
        </summary>
        <pre>{paso.resultado.length > 1500 ? `${paso.resultado.slice(0, 1500)}…` : paso.resultado}</pre>
      </details>
    </li>
  );
}

function Agente({ grabacion, titulos }: { grabacion: Grabacion; titulos: Map<string, string> }) {
  const total = grabacion.pasos.length;
  const [visibles, setVisibles] = useState(total);
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (reloj.current) clearInterval(reloj.current); }, []);
  useEffect(() => { setVisibles(total); }, [grabacion, total]);

  function reproducir() {
    if (reloj.current) clearInterval(reloj.current);
    setVisibles(0);
    reloj.current = setInterval(() => {
      setVisibles((v) => {
        if (v + 1 >= total && reloj.current) clearInterval(reloj.current);
        return Math.min(v + 1, total);
      });
    }, 450);
  }

  const llamadas = grabacion.pasos.filter((p) => p.tipo === 'herramienta').length;
  return (
    <section className="tarjeta" aria-labelledby="t-agente">
      <div className="titulo-fila">
        <h2 id="t-agente"><span className="paso">1</span> Lo que hizo el agente</h2>
        <button type="button" onClick={reproducir}>▶ Reproducir</button>
      </div>
      <p className="meta">
        Modelo abierto <code>{grabacion.modelo}</code> en un computador local (Ollama), sin costo · {llamadas} llamadas a
        herramientas · {Math.round(grabacion.segundos / 60)} min · {grabacion.uso.tokens_entrada.toLocaleString('es-CL')} tokens
        leídos y {grabacion.uso.tokens_salida.toLocaleString('es-CL')} escritos · grabado el{' '}
        {new Date(grabacion.fecha).toLocaleDateString('es-CL')}
      </p>
      <ol className="pasos" aria-live="polite">
        {grabacion.pasos.slice(0, visibles).map((p, i) => (
          <PasoAgente key={i} paso={p} numero={i + 1} titulos={titulos} />
        ))}
      </ol>
    </section>
  );
}

function FormEmpresa({ empresa, cambiar, reiniciar }: {
  empresa: Empresa; cambiar: (e: Empresa) => void; reiniciar: () => void;
}) {
  const numero = (campo: keyof Empresa) => ({
    type: 'number' as const,
    min: 0,
    value: empresa[campo] as number,
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) => cambiar({ ...empresa, [campo]: Number(ev.target.value) || 0 }),
  });
  return (
    <details className="empresa">
      <summary>Tu empresa: <strong>{empresa.nombre}</strong> (edítala y mira cómo cambia la revisión)</summary>
      <div className="campos">
        <label>Años de experiencia<input {...numero('anios_experiencia')} /></label>
        <label>Proyectos en el sector público<input {...numero('proyectos_sector_publico')} /></label>
        <label>Patrimonio (CLP)<input {...numero('patrimonio_clp')} step={1_000_000} /></label>
        <label>Garantía máxima que puedes emitir (CLP)<input {...numero('garantia_maxima_clp')} step={500_000} /></label>
        <label>Comuna<input value={empresa.comuna} onChange={(ev) => cambiar({ ...empresa, comuna: ev.target.value })} /></label>
        <label className="ancho">Certificaciones (separadas por coma)
          <input value={empresa.certificaciones.join(', ')}
            onChange={(ev) => cambiar({ ...empresa, certificaciones: ev.target.value.split(',').map((c) => c.trim()).filter(Boolean) })} />
        </label>
        <label className="check"><input type="checkbox" checked={empresa.registro_proveedores}
          onChange={(ev) => cambiar({ ...empresa, registro_proveedores: ev.target.checked })} /> Inscrita en el Registro de Proveedores</label>
        <button type="button" onClick={reiniciar}>Restablecer</button>
      </div>
    </details>
  );
}

function Informe({ grabacion, empresa, setEmpresa, reiniciar, titulos }: {
  grabacion: Grabacion; empresa: Empresa; setEmpresa: (e: Empresa) => void; reiniciar: () => void;
  titulos: Map<string, string>;
}) {
  const informe = grabacion.informe;
  const [hoy, setHoy] = useState(grabacion.fecha.slice(0, 10));
  useEffect(() => { setHoy(grabacion.fecha.slice(0, 10)); }, [grabacion]);
  const { revisiones, alertas } = useMemo(() => revisar(informe, empresa, hoy), [informe, empresa, hoy]);
  const conteo = (estado: Estado) => revisiones.filter((r) => r.estado === estado).length;
  // Un dato puede citar varias secciones ("s2, s8"), por ejemplo una fecha contradictoria.
  const fuente = (ids: string) => <span className="fuente">§ {idsDeSeccion(ids).map((id) => titulos.get(id) ?? id).join(' y ')}</span>;
  const plazos = [...informe.plazos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const sumaCriterios = informe.criterios.reduce((t, c) => t + c.ponderacion, 0);

  return (
    <section className="tarjeta" aria-labelledby="t-informe">
      <h2 id="t-informe"><span className="paso">2</span> Informe</h2>
      <p className="resumen">{informe.resumen}</p>

      {alertas.length > 0 && (
        <ul className="alertas" aria-label="Alertas calculadas con código">
          {alertas.map((a, i) => <li key={i} className={a.nivel}><span aria-hidden>⚠</span> {a.texto}</li>)}
        </ul>
      )}

      <h3>Requisitos frente a tu empresa</h3>
      <p className="conteo">
        <span className="cumple">✔ {conteo('cumple')} cumple</span>
        <span className="no_cumple">✖ {conteo('no_cumple')} no cumple</span>
        <span className="preparar">✎ {conteo('preparar')} por preparar</span>
        {conteo('revisar') > 0 && <span className="revisar">? {conteo('revisar')} por revisar</span>}
      </p>
      <FormEmpresa empresa={empresa} cambiar={setEmpresa} reiniciar={reiniciar} />
      <ul className="requisitos">
        {revisiones.map(({ requisito, estado, motivo }) => (
          <li key={requisito.id} className={estado}>
            <span className="estado">{ESTADOS[estado].icono} {ESTADOS[estado].texto}</span>
            <div>
              <p>{requisito.descripcion}</p>
              <p className="pista">{motivo} {fuente(requisito.seccion)}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="titulo-fila">
        <h3>Plazos</h3>
        <label className="hoy">Contar días desde <input type="date" value={hoy} onChange={(e) => e.target.value && setHoy(e.target.value)} /></label>
      </div>
      <div className="tabla-desplazable"><table>
        <thead><tr><th>Hito</th><th>Fecha</th><th>Faltan</th><th>Cálculo</th></tr></thead>
        <tbody>
          {plazos.map((p, i) => {
            const dias = diasEntre(hoy, p.fecha);
            return (
              <tr key={i}>
                <td>{p.hito}</td>
                <td className="nowrap">{fechaLarga(p.fecha)}{p.hora ? ` · ${p.hora}` : ''}</td>
                <td className={`nowrap ${dias < 0 ? 'pasado' : dias <= 3 ? 'urgente' : ''}`}>
                  {dias < 0 ? 'ya pasó' : dias === 0 ? 'hoy' : `${dias} días`}
                </td>
                <td className="pista">{p.calculo} {fuente(p.seccion)}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>

      <div className="dos-columnas">
        <div>
          <h3>Garantías</h3>
          {informe.garantias.length === 0 ? <p className="pista">No exige garantías.</p> : (
            <ul className="simple">
              {informe.garantias.map((g, i) => (
                <li key={i}>
                  <strong>{g.tipo === 'seriedad' ? 'Seriedad de la oferta' : g.tipo === 'fiel_cumplimiento' ? 'Fiel cumplimiento' : 'Otra'}:</strong>{' '}
                  {g.monto_clp != null ? pesos(g.monto_clp) : `${g.porcentaje}% del contrato`}
                  {g.monto_clp == null && g.porcentaje != null && informe.licitacion.monto_clp != null
                    && ` (≈ ${pesos(informe.licitacion.monto_clp * g.porcentaje / 100)})`}
                  <span className="pista"> · {g.vigencia} {fuente(g.seccion)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3>Criterios de evaluación {sumaCriterios !== 100 && <span className="etiqueta alto">suman {sumaCriterios}%</span>}</h3>
          <ul className="criterios">
            {informe.criterios.map((c, i) => (
              <li key={i}>
                <span>{c.criterio}</span>
                <span className="barra" aria-hidden><span style={{ width: `${Math.min(c.ponderacion, 100)}%` }} /></span>
                <strong>{c.ponderacion}%</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <h3>Riesgos que detectó el agente</h3>
      <ul className="riesgos">
        {informe.riesgos.map((r, i) => (
          <li key={i}>
            <span className={`etiqueta ${r.nivel}`}>{r.nivel}</span>
            <div><strong>{r.titulo}.</strong> {r.detalle} {fuente(r.seccion)}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Evals({ verificaciones }: { verificaciones: Verificacion[] }) {
  const ok = verificaciones.filter((v) => v.ok).length;
  return (
    <section className="tarjeta" aria-labelledby="t-evals">
      <h2 id="t-evals"><span className="paso">3</span> Evals: ¿acertó el agente?</h2>
      <p className="pista">
        Respuestas correctas escritas a mano para estas bases, comparadas con código (sin un modelo como juez).
      </p>
      <p className="puntaje"><strong>{ok}/{verificaciones.length}</strong> datos correctos</p>
      <ul className="evals">
        {verificaciones.map((v, i) => (
          <li key={i} className={v.ok ? 'cumple' : 'no_cumple'}>
            <span aria-hidden>{v.ok ? '✔' : '✖'}</span> <span className="pista">{v.grupo}:</span> {v.nombre}
            <span className="sr-only">{v.ok ? ' (correcto)' : ' (incorrecto)'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Revisor({ licitaciones, empresaInicial }: { licitaciones: Licitacion[]; empresaInicial: Empresa }) {
  const [elegida, setElegida] = useState(licitaciones[0].nombre);
  const [empresa, setEmpresa] = useState(empresaInicial);
  const actual = licitaciones.find((l) => l.nombre === elegida)!;
  const secciones = useMemo(() => dividirSecciones(actual.bases), [actual]);
  const titulos = useMemo(() => new Map(secciones.map((s) => [s.id, s.titulo])), [secciones]);
  const encabezado = (l: Licitacion) => {
    const titulo = /^#\s+(.+)$/m.exec(l.bases)?.[1] ?? l.nombre;
    return titulo.replace(/^Bases[^:]*:\s*/i, '');
  };

  return (
    <main>
      <header>
        <h1>Revisor de licitaciones</h1>
        <p>
          Un agente de IA lee las bases de una licitación pública, extrae requisitos, plazos, garantías y criterios,
          y señala los riesgos. Luego el código compara lo que piden con tu empresa.
        </p>
      </header>

      <nav className="licitaciones" aria-label="Bases de ejemplo">
        {licitaciones.map((l) => (
          <button key={l.nombre} type="button" aria-pressed={l.nombre === elegida} onClick={() => setElegida(l.nombre)}>
            <strong>{encabezado(l)}</strong>
            <span>{l.grabacion?.informe.licitacion.organismo ?? 'Sin grabación'}</span>
            {l.evals && <span className="mini">evals {l.evals.filter((v) => v.ok).length}/{l.evals.length}</span>}
          </button>
        ))}
      </nav>

      {actual.grabacion ? (
        <div className="layout">
          <div className="columna">
            <Agente grabacion={actual.grabacion} titulos={titulos} />
            {actual.evals && <Evals verificaciones={actual.evals} />}
            <details className="tarjeta bases">
              <summary>Ver las bases originales ({secciones.length} secciones)</summary>
              {secciones.map((s) => (
                <section key={s.id}>
                  <h4><code>{s.id}</code> {s.titulo}</h4>
                  <pre>{s.texto}</pre>
                </section>
              ))}
            </details>
          </div>
          <Informe grabacion={actual.grabacion} empresa={empresa} setEmpresa={setEmpresa}
            reiniciar={() => setEmpresa(empresaInicial)} titulos={titulos} />
        </div>
      ) : (
        <p className="tarjeta">
          Aún no hay una grabación para estas bases. Ejecuta <code>npm run revisar -- bases/{actual.nombre}.md</code>.
        </p>
      )}
    </main>
  );
}
