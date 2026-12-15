// Comprueba que la réplica de la demo dé lo mismo que CalculadoraLiquidacionTest.java.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calcular, impuestoUnico } = require('./calculo.js');

const mes = (cambios = {}) => ({ diasTrabajados: 30, horasExtra: 0, bonosImponibles: 0, noImponibles: 0, ...cambios });
const trabajador = (sueldoBase, comisionAfp, planIsapreUf, contratoIndefinido) =>
  ({ sueldoBase, nombreAfp: 'Ejemplo', comisionAfp, planIsapreUf, contratoIndefinido });

test('mismos líquidos que las pruebas de Java', () => {
  assert.equal(calcular(trabajador(1200000, 0.0127, null, true), mes({ noImponibles: 60000 })).liquido, 1194425);
  assert.equal(calcular(trabajador(650000, 0.0058, null, false), mes({ diasTrabajados: 20, horasExtra: 10 })).liquido, 669662);
  assert.equal(calcular(trabajador(3500000, 0.0145, 4.2, true), mes({ bonosImponibles: 300000 })).liquido, 3196158);
  assert.equal(calcular(trabajador(6500000, 0.0127, 6.5, true), mes()).liquido, 5397813);
});

test('detalle del caso con isapre sobre el 7 %', () => {
  const l = calcular(trabajador(6500000, 0.0127, 6.5, true), mes());
  assert.equal(l.baseTributable, 6044514);
  assert.deepEqual(l.descuentos.map(d => d.monto), [390855, 256750, 31260, 632718]);
});

test('impuesto exento hasta 13,5 UTM y continuo en 30 UTM', () => {
  assert.equal(impuestoUnico(918000), 0);
  assert.equal(impuestoUnico(2040000), 44880);
});
