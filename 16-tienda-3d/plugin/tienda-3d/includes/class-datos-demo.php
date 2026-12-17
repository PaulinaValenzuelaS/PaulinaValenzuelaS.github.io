<?php
/**
 * Datos de la demo: ajustes de la tienda en pesos chilenos y las piezas del catálogo.
 *
 * Lo llama el blueprint de WordPress Playground después de instalar WooCommerce.
 * Se puede ejecutar más de una vez: no duplica productos.
 *
 * @package Tienda3D
 */

namespace Tienda3D;

defined( 'ABSPATH' ) || exit;

/**
 * Crea la configuración y el catálogo de ejemplo.
 */
final class Datos_Demo {

	/**
	 * Piezas del catálogo: nombre, modelo, color inicial, precio base en PLA y descripción.
	 */
	const PIEZAS = array(
		array(
			'nombre'      => 'Florero espiral',
			'modelo'      => 'florero-espiral',
			'color'       => 'terracota',
			'precio'      => 14990,
			'categoria'   => 'Hogar',
			'descripcion' => 'Florero hexagonal que gira 120° de la base al borde. Impermeable en PETG; en PLA, úsalo con flores secas.',
		),
		array(
			'nombre'      => 'Macetero geométrico',
			'modelo'      => 'macetero-geometrico',
			'color'       => 'salvia',
			'precio'      => 12990,
			'categoria'   => 'Hogar',
			'descripcion' => 'Macetero octogonal de 15 cm para suculentas y cactus.',
		),
		array(
			'nombre'      => 'Lámpara luna',
			'modelo'      => 'lampara-luna',
			'color'       => 'blanco',
			'precio'      => 24990,
			'categoria'   => 'Hogar',
			'descripcion' => 'Esfera con cráteres sobre una base redonda. Incluye una luz LED cálida.',
		),
		array(
			'nombre'      => 'Portalápices hexagonal',
			'modelo'      => 'portalapices-hexagonal',
			'color'       => 'grafito',
			'precio'      => 6990,
			'categoria'   => 'Escritorio',
			'descripcion' => 'Portalápices de 11 cm de alto, firme y con fondo reforzado.',
		),
		array(
			'nombre'      => 'Soporte de celular',
			'modelo'      => 'soporte-celular',
			'color'       => 'azul',
			'precio'      => 8990,
			'categoria'   => 'Escritorio',
			'descripcion' => 'Soporte inclinado para ver videos o hacer videollamadas. Sirve con funda.',
		),
		array(
			'nombre'      => 'Dado de 20 caras',
			'modelo'      => 'dado-20-caras',
			'color'       => 'terracota',
			'precio'      => 3990,
			'categoria'   => 'Juegos',
			'descripcion' => 'Dado D20 de 6 cm para juegos de rol.',
		),
	);

	/**
	 * Ajusta la tienda (Chile, pesos, pago por transferencia) y crea el catálogo.
	 *
	 * @return int Cantidad de productos creados.
	 */
	public static function crear() {
		$ajustes = array(
			'woocommerce_default_country'       => 'CL:CL-RM',
			'woocommerce_currency'              => 'CLP',
			'woocommerce_price_num_decimals'    => 0,
			'woocommerce_price_thousand_sep'    => '.',
			'woocommerce_price_decimal_sep'     => ',',
			'woocommerce_currency_pos'          => 'left',
			'woocommerce_calc_taxes'            => 'no',
			'woocommerce_prices_include_tax'    => 'yes',
			'woocommerce_coming_soon'           => 'no',
			'woocommerce_demo_store'            => 'yes',
			'woocommerce_demo_store_notice'     => 'Tienda de demostración: los pedidos y los pagos no son reales.',
			'woocommerce_enable_guest_checkout' => 'yes',
		);
		foreach ( $ajustes as $clave => $valor ) {
			update_option( $clave, $valor );
		}
		// Transferencia bancaria: el pedido queda "en espera" sin cobrar nada.
		update_option(
			'woocommerce_bacs_settings',
			array(
				'enabled'      => 'yes',
				'title'        => 'Transferencia bancaria (demo)',
				'description'  => 'Es una demostración: no se cobra nada.',
				'instructions' => 'Pedido de prueba: no transfieras dinero.',
			)
		);

		self::traducir_paginas();

		$creados = 0;
		foreach ( self::PIEZAS as $pieza ) {
			if ( self::existe( $pieza['modelo'] ) ) {
				continue;
			}
			$producto = new \WC_Product_Simple();
			$producto->set_name( $pieza['nombre'] );
			$producto->set_regular_price( (string) $pieza['precio'] );
			$producto->set_description( $pieza['descripcion'] );
			$producto->set_short_description( $pieza['descripcion'] );
			$producto->set_category_ids( array( self::categoria( $pieza['categoria'] ) ) );
			$producto->update_meta_data( Tienda::META_MODELO, $pieza['modelo'] );
			$producto->update_meta_data( Tienda::META_COLOR, $pieza['color'] );
			$producto->set_status( 'publish' );
			$producto->save();
			++$creados;
		}
		return $creados;
	}

	/**
	 * WooCommerce crea sus páginas antes de cargar el idioma: aquí quedan con nombre y dirección en español.
	 */
	private static function traducir_paginas() {
		$paginas = array(
			'shop'      => array( 'Tienda', 'tienda' ),
			'cart'      => array( 'Carro', 'carro' ),
			'checkout'  => array( 'Finalizar compra', 'finalizar-compra' ),
			'myaccount' => array( 'Mi cuenta', 'mi-cuenta' ),
		);
		foreach ( $paginas as $clave => list( $titulo, $slug ) ) {
			$id = wc_get_page_id( $clave );
			if ( $id > 0 ) {
				wp_update_post(
					array(
						'ID'         => $id,
						'post_title' => $titulo,
						'post_name'  => $slug,
					)
				);
			}
		}
		update_option(
			'woocommerce_permalinks',
			array_merge(
				(array) get_option( 'woocommerce_permalinks', array() ),
				array(
					'product_base'  => 'producto',
					'category_base' => 'categoria',
				)
			)
		);
	}

	/**
	 * Indica si ya hay un producto con ese modelo.
	 *
	 * @param string $modelo Nombre del modelo.
	 * @return bool
	 */
	private static function existe( $modelo ) {
		$encontrados = wc_get_products(
			array(
				'limit'      => 1,
				'return'     => 'ids',
				'meta_key'   => Tienda::META_MODELO, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- solo corre al crear la demo.
				'meta_value' => $modelo, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- solo corre al crear la demo.
			)
		);
		return ! empty( $encontrados );
	}

	/**
	 * Devuelve el id de la categoría y la crea si no existe.
	 *
	 * @param string $nombre Nombre de la categoría.
	 * @return int
	 */
	private static function categoria( $nombre ) {
		$termino = term_exists( $nombre, 'product_cat' );
		if ( ! $termino ) {
			$termino = wp_insert_term( $nombre, 'product_cat' );
		}
		return (int) $termino['term_id'];
	}
}
