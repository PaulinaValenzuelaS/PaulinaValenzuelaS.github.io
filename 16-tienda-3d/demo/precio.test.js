// Comprueba que la réplica en JavaScript dé lo mismo que el plugin en PHP
// (mismos casos que tests/PrecioTest.php).  Ejecutar: node --test 16-tienda-3d/demo/precio.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Precio = require('./precio.js');

test('PLA cobra el precio base', () => {
  assert.equal(Precio.unitario(14990, 'pla'), 14990);
});

test('el recargo del material se redondea a un precio terminado en 90', () => {
  assert.equal(Precio.unitario(14990, 'petg'), 17990);
  assert.equal(Precio.unitario(14990, 'resina'), 23990);
});

test('redondeo de vitrina', () => {
  assert.equal(Precio.redondear(17990), 17990);
  assert.equal(Precio.redondear(17991), 18090);
  assert.equal(Precio.redondear(7188.4), 7190);
  assert.equal(Precio.redondear(8000), 8090);
});

test('tramos de descuento', () => {
  assert.equal(Precio.descuento(2), 0);
  assert.equal(Precio.descuento(3), 0.05);
  assert.equal(Precio.descuento(10), 0.10);
});

test('cotización completa igual a la de PHP', () => {
  assert.deepEqual(Precio.cotizar(6990, 'petg', 3),
    { unitario: 8390, descuento: 0.05, unitario_final: 7971, cantidad: 3, total: 23913 });
});

test('rechaza material, cantidad y precio inválidos', () => {
  assert.throws(() => Precio.unitario(6990, 'oro'));
  assert.throws(() => Precio.cotizar(6990, 'pla', 51));
  assert.throws(() => Precio.unitario(0, 'pla'));
});
