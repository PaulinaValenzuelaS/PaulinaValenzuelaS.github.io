<?php
/**
 * Endpoint REST para cotizar una pieza: GET /wp-json/tienda3d/v1/cotizar.
 *
 * @package Tienda3D
 */

namespace Tienda3D;

defined( 'ABSPATH' ) || exit;

/**
 * Expone la cotización por la API REST de WordPress.
 */
final class Api {

	/**
	 * Registra la ruta al iniciar la API REST.
	 */
	public static function iniciar() {
		add_action( 'rest_api_init', array( __CLASS__, 'registrar' ) );
	}

	/**
	 * Define la ruta y sus parámetros. WordPress valida y limpia cada parámetro antes de llamar a cotizar().
	 */
	public static function registrar() {
		register_rest_route(
			'tienda3d/v1',
			'/cotizar',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'cotizar' ),
				// Es pública: solo lee precios que ya se ven en la tienda.
				'permission_callback' => '__return_true',
				'args'                => array(
					'producto' => array(
						'type'     => 'integer',
						'required' => true,
						'minimum'  => 1,
					),
					'material' => array(
						'type'    => 'string',
						'enum'    => array_keys( Precio::MATERIALES ),
						'default' => 'pla',
					),
					'cantidad' => array(
						'type'    => 'integer',
						'minimum' => 1,
						'maximum' => 50,
						'default' => 1,
					),
				),
			)
		);
	}

	/**
	 * Devuelve el desglose del precio o un error 404 si el producto no es una pieza publicada.
	 *
	 * @param \WP_REST_Request $pedido Pedido HTTP.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function cotizar( $pedido ) {
		$producto = wc_get_product( $pedido['producto'] );
		if ( ! $producto || 'publish' !== $producto->get_status() || ! Tienda::url_modelo( $producto ) ) {
			return new \WP_Error( 'tienda3d_no_existe', __( 'No existe una pieza con ese número.', 'tienda-3d' ), array( 'status' => 404 ) );
		}
		$cotizacion = Precio::cotizar( (int) $producto->get_regular_price(), $pedido['material'], $pedido['cantidad'] );
		return rest_ensure_response(
			array_merge(
				array(
					'producto' => $producto->get_name(),
					'material' => Precio::MATERIALES[ $pedido['material'] ]['nombre'],
				),
				$cotizacion,
				array( 'total_formato' => html_entity_decode( wp_strip_all_tags( wc_price( $cotizacion['total'] ) ) ) )
			)
		);
	}
}
