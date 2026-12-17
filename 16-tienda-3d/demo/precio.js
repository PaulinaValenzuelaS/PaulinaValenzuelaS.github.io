/**
 * Réplica en JavaScript de las reglas de precio del plugin (includes/class-precio.php),
 * para que la vista previa del portafolio funcione sin WordPress.
 * precio.test.js comprueba que dé los mismos resultados que las pruebas de PHPUnit.
 */
const Precio = {
  MATERIALES: {
    pla: { nombre: 'PLA', recargo: 0, detalle: 'Biodegradable, ideal para decoración.' },
    petg: { nombre: 'PETG', recargo: 0.2, detalle: 'Más resistente al calor y a los golpes.' },
    resina: { nombre: 'Resina', recargo: 0.6, detalle: 'Superficie lisa y gran detalle.' },
  },
  COLORES: {
    blanco: { nombre: 'Blanco', hex: '#f2f2ee' },
    grafito: { nombre: 'Grafito', hex: '#3b3f45' },
    terracota: { nombre: 'Terracota', hex: '#c2633f' },
    salvia: { nombre: 'Verde salvia', hex: '#8fa98a' },
    azul: { nombre: 'Azul petróleo', hex: '#1f5f6b' },
  },
  TRAMOS: [{ desde: 10, descuento: 0.10 }, { desde: 3, descuento: 0.05 }],

  /** Sube a la centena y resta 10 (17.988 queda en 17.990). */
  redondear(monto) {
    return Math.ceil((monto + 10) / 100) * 100 - 10;
  },

  /** Precio unitario en el material elegido, sin descuento. */
  unitario(base, material) {
    if (!(base > 0)) throw new Error('El precio base debe ser mayor que cero.');
    const m = this.MATERIALES[material];
    if (!m) throw new Error('Material desconocido.');
    return m.recargo === 0 ? base : this.redondear(base * (1 + m.recargo));
  },

  /** Descuento según la cantidad. */
  descuento(cantidad) {
    const tramo = this.TRAMOS.find(t => cantidad >= t.desde);
    return tramo ? tramo.descuento : 0;
  },

  /** Desglose completo, igual al que entrega GET /wp-json/tienda3d/v1/cotizar. */
  cotizar(base, material, cantidad) {
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) throw new Error('La cantidad debe estar entre 1 y 50.');
    const unitario = this.unitario(base, material);
    const descuento = this.descuento(cantidad);
    // PHP round() redondea las mitades hacia arriba en positivos, igual que Math.round.
    const final = Math.round(unitario * (1 - descuento));
    return { unitario, descuento, unitario_final: final, cantidad, total: final * cantidad };
  },
};

if (typeof module !== 'undefined') module.exports = Precio;
