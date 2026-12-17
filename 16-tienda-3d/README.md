# Tienda 3D en WordPress

Tienda en línea de un taller de impresión 3D, hecha con WordPress y WooCommerce. Cada pieza se ve en un modelo 3D que se puede girar, el cliente elige material y color, y el precio se recalcula según el material y la cantidad.

PHP 8.3 + WordPress 6 + WooCommerce + tema Storefront, con un **plugin propio** y un **tema hijo**. JavaScript con `<model-viewer>` para el visor 3D. Demo completa en **WordPress Playground**: WordPress corre dentro del navegador (PHP compilado a WebAssembly), sin servidor ni hosting.

> **Tienda de demostración.** Los productos son de ejemplo y los pedidos no son reales: el único medio de pago es una transferencia de prueba que no cobra nada.

**[Abrir la tienda en WordPress Playground](https://playground.wordpress.net/?blueprint-url=https://paulinavalenzuelas.github.io/16-tienda-3d/blueprint.json)** · [Vista previa rápida](demo/index.html)

## El problema

Un taller de impresión 3D quiere vender en línea, pero:

- Una foto no muestra bien una pieza con formas, y cada color requiere otra foto.
- El precio cambia según el material (PLA, PETG o resina) y la cantidad, y WooCommerce por sí solo no hace ese cálculo.
- El taller necesita saber en qué material y color imprimir cada pedido.

## Cómo está hecho

```
blueprint.json ── instala WordPress, WooCommerce, Storefront, el plugin y el tema, y crea el catálogo
plugin/tienda-3d/
  tienda-3d.php              arranque: requiere WooCommerce y registra los hooks
  includes/class-precio.php  reglas de precio en PHP puro (se prueban sin WordPress)
  includes/class-tienda.php  hooks de WooCommerce: visor, opciones, carro y pedido
  includes/class-api.php     GET /wp-json/tienda3d/v1/cotizar
  includes/class-datos-demo.php  ajustes en pesos chilenos y las 6 piezas
  assets/ficha.js            pinta el modelo con el color elegido y pide el precio a la API
  modelos/*.glb              modelos 3D generados con scripts/generar-modelos.mjs
tema/taller-3d/              tema hijo de Storefront: colores, portada y pie de página
```

### El plugin no modifica WooCommerce: usa sus hooks

| Hook | Qué hace |
| --- | --- |
| `woocommerce_before_single_product_summary` | Cambia la galería de fotos por el visor 3D. |
| `woocommerce_product_get_image` | En el catálogo, el modelo gira en lugar de la foto. |
| `woocommerce_before_add_to_cart_button` | Agrega las listas de material y color, con un *nonce*. |
| `woocommerce_add_to_cart_validation` | Rechaza un material o color que no existe. |
| `woocommerce_add_cart_item_data` | Guarda las opciones en la línea del carro: otro color queda en otra línea. |
| `woocommerce_before_calculate_totals` | Fija el precio de cada línea según material y cantidad. |
| `woocommerce_get_item_data` | Muestra material, color y descuento en el carro y en el pago. |
| `woocommerce_checkout_create_order_line_item` | Guarda material y color en el pedido, para el taller. |
| `woocommerce_product_options_general_product_data` | En el panel, una lista para elegir el modelo 3D del producto. |

### Reglas de precio

| Regla | Valor |
| --- | --- |
| Recargo por material | PLA 0 %, PETG +20 %, resina +60 % |
| Redondeo del recargo | Sube a la centena y resta 10: $17.988 queda en $17.990 |
| Descuento por cantidad | Desde 3 unidades, 5 %; desde 10, 10 % (redondeado al peso) |
| Cantidad por línea | De 1 a 50 |

### Seguridad

- Todo lo que llega del formulario se limpia (`sanitize_key`, `wp_unslash`) y se compara con una lista cerrada de materiales y colores.
- El formulario de la ficha lleva un *nonce* (`wp_nonce_field` y `wp_verify_nonce`) contra envíos falsos.
- Todo lo que se imprime se escapa (`esc_html`, `esc_attr`, `esc_url`).
- El precio se calcula siempre en el servidor: el navegador solo muestra la cotización, no la fija.
- La ruta REST valida sus parámetros con el esquema de WordPress (`enum`, `minimum`, `maximum`) y responde 400 si no calzan o 404 si la pieza no existe o no está publicada.

## API REST

```
GET /wp-json/tienda3d/v1/cotizar?producto=10&material=petg&cantidad=3

200 OK
{
  "producto": "Florero espiral", "material": "PETG",
  "unitario": 17990, "descuento": 0.05, "unitario_final": 17091,
  "cantidad": 3, "total": 51273, "total_formato": "$51.273"
}
```

## Ejecutar

**En el navegador:** abre el enlace de WordPress Playground de arriba. La primera carga tarda cerca de un minuto. Entras como administradora.

**En tu equipo**, con Node.js 20 o más (Playground monta las carpetas del plugin y del tema, así un cambio se ve al recargar). En Windows, usa `--mount-dir` en vez de `--mount`:

```bash
npx @wp-playground/cli@latest server --login --blueprint=blueprint.json
```

El `blueprint.json` instala el plugin y el tema desde GitHub. Para probar cambios locales, `blueprint-local.json` solo los activa y las carpetas se montan:

```bash
npx @wp-playground/cli@latest server --login --blueprint=blueprint-local.json \
  --mount-dir plugin/tienda-3d /wordpress/wp-content/plugins/tienda-3d \
  --mount-dir tema/taller-3d /wordpress/wp-content/themes/taller-3d
```

**En un WordPress propio:** copia `plugin/tienda-3d` a `wp-content/plugins/` y `tema/taller-3d` a `wp-content/themes/` (requiere WooCommerce y Storefront).

## Pruebas y estilo

Requiere PHP 8.1 o más y Composer 2.

```bash
composer install
composer test   # PHPUnit: 12 pruebas de las reglas de precio
composer lint   # WordPress Coding Standards (PHP_CodeSniffer)
node --test demo/precio.test.js   # la réplica en JavaScript da lo mismo que PHP
```

Las reglas de precio están en una clase sin dependencias de WordPress, así se prueban en milisegundos sin levantar el sitio. La integración con WooCommerce se probó de punta a punta en Playground: catálogo, ficha, carro, pago y pedido.

## Modelos 3D

Los seis modelos se generan con [`scripts/generar-modelos.mjs`](scripts/generar-modelos.mjs), sin dependencias: perfiles que giran (con paredes y espiral), una extrusión y poliedros. El script escribe el formato glTF binario (GLB) a mano. El material se llama `pieza`, así la ficha le cambia el color.

```bash
node scripts/generar-modelos.mjs
```

## Base de datos

El plugin no crea tablas: usa las de WordPress y WooCommerce. El modelo 3D y el color inicial son metadatos del producto (`_tienda3d_modelo`, `_tienda3d_color`), y el material y el color elegidos quedan como metadatos de la línea del pedido.
