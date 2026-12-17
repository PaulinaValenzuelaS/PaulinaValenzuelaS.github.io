// Ficha del producto: pinta el modelo 3D con el color elegido y pide a la API REST
// el precio según material y cantidad. WordPress define `tienda3d` (URL de la API y colores).
/* global tienda3d */
(function () {
  const opciones = document.querySelector('.tienda3d-opciones');
  const visor = document.getElementById('tienda3d-modelo');
  if (!opciones || !visor) return;

  const material = document.getElementById('tienda3d-material');
  const cotizacion = document.getElementById('tienda3d-cotizacion');
  const cantidad = document.querySelector('form.cart input.qty');
  const formatoPesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });

  /** Pinta el material "pieza" del modelo con el color elegido. */
  function pintar() {
    const elegido = opciones.querySelector('input[name="tienda3d_color"]:checked');
    if (!elegido || !visor.model) return;
    const hex = tienda3d.colores[elegido.value];
    // La resina queda más brillante que el PLA y el PETG.
    const rugosidad = material.value === 'resina' ? 0.25 : 0.55;
    for (const pieza of visor.model.materials) {
      pieza.pbrMetallicRoughness.setBaseColorFactor(hex);
      pieza.pbrMetallicRoughness.setRoughnessFactor(rugosidad);
    }
  }

  let pedidoActual = 0;
  /** Pide el desglose a GET /wp-json/tienda3d/v1/cotizar y lo muestra. */
  async function cotizar() {
    const numero = ++pedidoActual;
    const unidades = Math.min(50, Math.max(1, parseInt(cantidad ? cantidad.value : '1', 10) || 1));
    const url = new URL(tienda3d.api);
    url.searchParams.set('producto', opciones.dataset.producto);
    url.searchParams.set('material', material.value);
    url.searchParams.set('cantidad', String(unidades));
    try {
      const respuesta = await fetch(url);
      const datos = await respuesta.json();
      if (numero !== pedidoActual) return; // llegó tarde: ya hay un pedido más nuevo
      if (!respuesta.ok) throw new Error(datos.message || 'Error al cotizar');
      const descuento = datos.descuento > 0 ? ` (−${Math.round(datos.descuento * 100)}% por cantidad)` : '';
      cotizacion.textContent = `${datos.cantidad} × ${formatoPesos.format(datos.unitario_final)} en ${datos.material}${descuento} = ${datos.total_formato}`;
    } catch (error) {
      if (numero === pedidoActual) cotizacion.textContent = error.message;
    }
  }

  opciones.addEventListener('change', () => {
    pintar();
    cotizar();
  });
  if (cantidad) cantidad.addEventListener('input', cotizar);
  visor.addEventListener('load', pintar);
  cotizar();
})();
