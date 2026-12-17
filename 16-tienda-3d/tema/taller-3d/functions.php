<?php
/**
 * Tema hijo Taller 3D. Storefront carga solo la hoja de estilos del tema hijo.
 *
 * @package Taller3D
 */

defined( 'ABSPATH' ) || exit;

/**
 * Portada del catálogo: qué vende la tienda y cómo se compra, en tres pasos.
 */
function taller3d_portada() {
	if ( ! is_shop() || is_paged() ) {
		return;
	}
	?>
	<section class="taller-portada">
		<h2><?php esc_html_e( 'Piezas impresas en 3D a pedido', 'taller-3d' ); ?></h2>
		<p><?php esc_html_e( 'Cada pieza se imprime cuando la pides, en el material y el color que elijas.', 'taller-3d' ); ?></p>
		<ol class="taller-pasos">
			<li><?php esc_html_e( 'Gira el modelo 3D y mira la pieza por todos lados.', 'taller-3d' ); ?></li>
			<li><?php esc_html_e( 'Elige material y color: el precio se recalcula al instante.', 'taller-3d' ); ?></li>
			<li><?php esc_html_e( 'Desde 3 unidades tienes descuento.', 'taller-3d' ); ?></li>
		</ol>
	</section>
	<?php
}
add_action( 'woocommerce_archive_description', 'taller3d_portada', 5 );

/**
 * En la portada no se repite el título "Tienda": ya está la presentación.
 *
 * @param bool $mostrar Si WooCommerce muestra el título.
 * @return bool
 */
function taller3d_titulo_catalogo( $mostrar ) {
	return is_shop() ? false : $mostrar;
}
add_filter( 'woocommerce_show_page_title', 'taller3d_titulo_catalogo' );

/**
 * Texto del pie de página.
 */
function taller3d_creditos() {
	?>
	<div class="site-info">
		<?php esc_html_e( 'Tienda de demostración del portafolio de Paulina Valenzuela. WordPress, WooCommerce y un plugin propio.', 'taller-3d' ); ?>
	</div>
	<?php
}

/**
 * Cambia los créditos de Storefront por los propios.
 */
function taller3d_pie() {
	remove_action( 'storefront_footer', 'storefront_credit', 20 );
	add_action( 'storefront_footer', 'taller3d_creditos', 20 );
}
add_action( 'init', 'taller3d_pie' );
