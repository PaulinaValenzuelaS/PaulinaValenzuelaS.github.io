import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buscarTermino, dividirSecciones } from '../src/lib/bases';
import { revisar, revisarRequisito } from '../src/lib/cumplimiento';
import { evaluar, type Esperado } from '../src/lib/evaluacion';
import type { Empresa, Informe, Requisito } from '../src/lib/informe';
import { calcularPlazo, diasEntre } from '../src/lib/plazos';

const empresa: Empresa = JSON.parse(readFileSync('datos/empresa.json', 'utf8'));

test('días hábiles: omite fines de semana y festivos', () => {
  // Bases de mantención: 10 días hábiles desde el lunes 14-12-2026, con Navidad entremedio.
  const r = calcularPlazo('2026-12-14', 10, 'habiles');
  assert.equal(r.fecha, '2026-12-29');
  assert.match(r.explicacion, /2026-12-25/);
  assert.equal(calcularPlazo('2027-01-04', 4, 'habiles').fecha, '2027-01-08');
});

test('días corridos y traslado al día hábil siguiente', () => {
  assert.equal(calcularPlazo('2026-12-29', 20, 'corridos').fecha, '2027-01-18');
  // 2027-01-02 es sábado: con traslado pasa al lunes 4.
  assert.equal(calcularPlazo('2026-12-26', 7, 'corridos', true).fecha, '2027-01-04');
  assert.equal(calcularPlazo('2026-12-26', 7, 'corridos', false).fecha, '2027-01-02');
});

test('plazos: rechaza fechas inválidas y fuera del calendario cargado', () => {
  assert.throws(() => calcularPlazo('2027-02-30', 1, 'habiles'), /no existe/);
  assert.throws(() => calcularPlazo('2027-12-01', 1, 'habiles'), /fuera del calendario/);
  assert.equal(diasEntre('2026-12-12', '2026-12-29'), 17);
});

test('las bases se dividen por secciones y se pueden buscar sin tildes', () => {
  const secciones = dividirSecciones(readFileSync('bases/insumos-impresion-3d.md', 'utf8'));
  assert.equal(secciones[0].titulo, 'Portada');
  assert.deepEqual(secciones.slice(1, 3).map((s) => `${s.id} ${s.titulo}`),
    ['s1 I. Información general', 's2 II. Calendario']);
  assert.ok(secciones.some((s) => s.titulo.startsWith('Anexo A')));
  const cierres = buscarTermino(secciones, 'recepcion de ofertas');
  assert.equal(cierres.length, 2, 'el cierre aparece en el calendario y en el anexo');
});

const req = (tipo: Requisito['regla']['tipo'], minimo: number | null, opciones: string[] = []): Requisito =>
  ({ id: 'R', descripcion: '', seccion: 's1', regla: { tipo, minimo, opciones } });

test('cumplimiento: compara requisitos con el perfil de la empresa', () => {
  assert.equal(revisarRequisito(req('experiencia_anios', 3), empresa).estado, 'cumple');
  assert.equal(revisarRequisito(req('patrimonio_clp', 30_000_000), empresa).estado, 'no_cumple');
  assert.equal(revisarRequisito(req('certificacion', null, ['PMP', 'Professional Scrum Master (PSM)']), empresa).estado, 'cumple');
  assert.equal(revisarRequisito(req('certificacion', null, ['ISO/IEC 27001']), empresa).estado, 'no_cumple');
  assert.equal(revisarRequisito(req('ubicacion', null, ['Valle Alto']), empresa).estado, 'no_cumple');
  assert.equal(revisarRequisito(req('documento', null), empresa).estado, 'preparar');
});

const informeBase: Informe = {
  licitacion: { id: 'X', nombre: 'X', organismo: 'X', monto_clp: 85_000_000, publicacion: '2027-01-04' },
  requisitos: [req('experiencia_anios', 3)],
  plazos: [
    { hito: 'Cierre de ofertas', fecha: '2027-01-25', hora: null, seccion: 's2', calculo: '' },
    { hito: 'Cierre de ofertas', fecha: '2027-01-22', hora: null, seccion: 's9', calculo: '' },
  ],
  garantias: [{ tipo: 'fiel_cumplimiento', monto_clp: null, porcentaje: 10, vigencia: '', seccion: 's5' }],
  criterios: [{ criterio: 'Precio', ponderacion: 60 }, { criterio: 'Plazo', ponderacion: 50 }],
  riesgos: [{ nivel: 'alto', titulo: 'Dos fechas de cierre', detalle: 'El anexo dice 22 de enero', seccion: 's9' }],
  resumen: '',
};

test('alertas calculadas con código: ponderación, garantía y fechas contradictorias', () => {
  const { alertas } = revisar(informeBase, empresa, '2027-01-20');
  const textos = alertas.map((a) => a.texto).join('\n');
  assert.match(textos, /suman 110%/);
  assert.match(textos, /\$8\.500\.000/);
  assert.match(textos, /fechas distintas/);
  assert.match(textos, /Quedan 2 días/);
});

test('evals: suma un punto por cada dato correcto', () => {
  const esperado: Esperado = {
    requisitos: [{ tipo: 'experiencia_anios', minimo: 3 }, { tipo: 'patrimonio_clp', minimo: 1 }],
    plazos: [{ hito: 'cierre', fecha: '2027-01-22' }],
    garantias: [{ tipo: 'fiel_cumplimiento', porcentaje: 10 }],
    ponderacion_total: 110,
    riesgos: [{ nombre: 'Cierre', incluye: ['22'] }],
  };
  const resultado = evaluar(informeBase, esperado);
  assert.deepEqual(resultado.map((v) => v.ok), [true, false, true, true, true, true]);
});
