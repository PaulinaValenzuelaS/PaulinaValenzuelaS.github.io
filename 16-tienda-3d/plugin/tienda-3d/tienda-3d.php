<?php
/**
 * Plugin Name:       Tienda 3D
 * Description:       Visor 3D en la ficha, opciones de material y color con precio recalculado, y API REST de cotización para WooCommerce.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * Requires Plugins:  woocommerce
 * Author:            Paulina Valenzuela
 * License:           MIT
 * Text Domain:       tienda-3d
 *
 * @package Tienda3D
 */

defined( 'ABSPATH' ) || exit;

define( 'TIENDA3D_VERSION', '1.0.1' );
define( 'TIENDA3D_DIR', plugin_dir_path( __FILE__ ) );
define( 'TIENDA3D_URL', plugin_dir_url( __FILE__ ) );

require_once TIENDA3D_DIR . 'includes/class-precio.php';
require_once TIENDA3D_DIR . 'includes/class-tienda.php';
require_once TIENDA3D_DIR . 'includes/class-api.php';
require_once TIENDA3D_DIR . 'includes/class-datos-demo.php';

// WooCommerce carga antes que este plugin (Requires Plugins), pero se comprueba por si lo desactivan.
add_action(
	'plugins_loaded',
	static function () {
		if ( ! class_exists( 'WooCommerce' ) ) {
			return;
		}
		Tienda3D\Tienda::iniciar();
		Tienda3D\Api::iniciar();
	}
);
