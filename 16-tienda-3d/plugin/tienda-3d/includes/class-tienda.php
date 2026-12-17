<?php
/**
 * Integración con WooCommerce: visor 3D, opciones de material y color, y precio en el carro.
 *
 * @package Tienda3D
 */

namespace Tienda3D;

defined( 'ABSPATH' ) || exit;

/**
 * Engancha la tienda a los hooks de WooCommerce.
 */
final class Tienda {

	/**
	 * Clave del metadato con el nombre del modelo 3D del producto (sin la extensión .glb).
	 */
	const META_MODELO = '_tienda3d_modelo';

	/**
	 * Clave del metadato con el color que viene marcado en la ficha (el mismo del modelo en el catálogo).
	 */
	const META_COLOR = '_tienda3d_color';

	/**
	 * Registra los hooks.
	 */
	public static function iniciar() {
		// Administración: campo para elegir el modelo 3D del producto.
		add_action( 'woocommerce_product_options_general_product_data', array( __CLASS__, 'campo_modelo' ) );
		add_action( 'woocommerce_admin_process_product_object', array( __CLASS__, 'guardar_modelo' ) );

		// Ficha y catálogo: el visor 3D reemplaza a la foto.
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'cargar_recursos' ) );
		add_action( 'woocommerce_before_single_product_summary', array( __CLASS__, 'cambiar_galeria' ), 1 );
		add_filter( 'woocommerce_product_get_image', array( __CLASS__, 'miniatura' ), 10, 2 );

		// En el catálogo, el botón lleva a la ficha: hay que elegir material y color antes de comprar.
		add_filter( 'woocommerce_loop_add_to_cart_link', array( __CLASS__, 'boton_catalogo' ), 10, 2 );

		// Opciones antes del botón "Añadir al carrito".
		add_action( 'woocommerce_before_add_to_cart_button', array( __CLASS__, 'opciones' ) );

		// Carro y pedido.
		add_filter( 'woocommerce_add_to_cart_validation', array( __CLASS__, 'validar' ), 10, 2 );
		add_filter( 'woocommerce_add_cart_item_data', array( __CLASS__, 'datos_del_item' ), 10, 2 );
		add_action( 'woocommerce_before_calculate_totals', array( __CLASS__, 'aplicar_precios' ) );
		add_filter( 'woocommerce_get_item_data', array( __CLASS__, 'mostrar_opciones' ), 10, 2 );
		add_action( 'woocommerce_checkout_create_order_line_item', array( __CLASS__, 'guardar_en_pedido' ), 10, 3 );
	}

	/**
	 * Modelos disponibles: los archivos .glb de la carpeta modelos/.
	 *
	 * @return string[] Nombres sin extensión.
	 */
	public static function modelos() {
		$archivos = glob( TIENDA3D_DIR . 'modelos/*.glb' );
		return array_map(
			static function ( $ruta ) {
				return basename( $ruta, '.glb' );
			},
			$archivos ? $archivos : array()
		);
	}

	/**
	 * URL del modelo 3D de un producto, o cadena vacía si no tiene.
	 *
	 * @param \WC_Product $producto Producto.
	 * @return string
	 */
	public static function url_modelo( $producto ) {
		$modelo = $producto->get_meta( self::META_MODELO );
		if ( ! $modelo || ! in_array( $modelo, self::modelos(), true ) ) {
			return '';
		}
		return TIENDA3D_URL . 'modelos/' . $modelo . '.glb';
	}

	/**
	 * Lista desplegable del modelo 3D en la pestaña "General" del producto.
	 */
	public static function campo_modelo() {
		$opciones = array( '' => __( 'Sin modelo (usa la imagen)', 'tienda-3d' ) );
		foreach ( self::modelos() as $modelo ) {
			$opciones[ $modelo ] = $modelo;
		}
		woocommerce_wp_select(
			array(
				'id'          => self::META_MODELO,
				'label'       => __( 'Modelo 3D', 'tienda-3d' ),
				'options'     => $opciones,
				'desc_tip'    => true,
				'description' => __( 'Archivo .glb que se muestra en el visor de la ficha.', 'tienda-3d' ),
			)
		);
	}

	/**
	 * Guarda el modelo elegido. WooCommerce ya verificó el nonce y los permisos del formulario.
	 *
	 * @param \WC_Product $producto Producto que se está guardando.
	 */
	public static function guardar_modelo( $producto ) {
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifica el nonce antes de este hook.
		$modelo = isset( $_POST[ self::META_MODELO ] ) ? sanitize_key( wp_unslash( $_POST[ self::META_MODELO ] ) ) : '';
		if ( '' === $modelo || in_array( $modelo, self::modelos(), true ) ) {
			$producto->update_meta_data( self::META_MODELO, $modelo );
		}
	}

	/**
	 * Carga el visor (model-viewer como módulo JavaScript), el script de la ficha y los estilos.
	 */
	public static function cargar_recursos() {
		if ( ! is_woocommerce() && ! is_cart() && ! is_checkout() && ! is_front_page() ) {
			return;
		}
		wp_enqueue_style( 'tienda3d', TIENDA3D_URL . 'assets/tienda-3d.css', array(), TIENDA3D_VERSION );
		wp_enqueue_script_module(
			'model-viewer',
			'https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js',
			array(),
			'4.0.0'
		);
		if ( is_product() ) {
			wp_enqueue_script( 'tienda3d-ficha', TIENDA3D_URL . 'assets/ficha.js', array(), TIENDA3D_VERSION, true );
			wp_localize_script(
				'tienda3d-ficha',
				'tienda3d',
				array(
					'api'     => esc_url_raw( rest_url( 'tienda3d/v1/cotizar' ) ),
					'colores' => wp_list_pluck( Precio::COLORES, 'hex' ),
				)
			);
		}
	}

	/**
	 * En la ficha, cambia la galería de fotos por el visor 3D si el producto tiene modelo.
	 */
	public static function cambiar_galeria() {
		global $product;
		if ( ! $product instanceof \WC_Product || ! self::url_modelo( $product ) ) {
			return;
		}
		remove_action( 'woocommerce_before_single_product_summary', 'woocommerce_show_product_sale_flash', 10 );
		remove_action( 'woocommerce_before_single_product_summary', 'woocommerce_show_product_images', 20 );
		add_action( 'woocommerce_before_single_product_summary', array( __CLASS__, 'visor' ), 20 );
	}

	/**
	 * Visor 3D de la ficha: se puede girar, acercar y ver en realidad aumentada en el celular.
	 */
	public static function visor() {
		global $product;
		printf(
			'<div class="tienda3d-visor"><model-viewer id="tienda3d-modelo" src="%1$s" alt="%2$s" camera-controls touch-action="pan-y" auto-rotate ar shadow-intensity="1" exposure="1.1"></model-viewer><p class="tienda3d-pista">%3$s</p></div>',
			esc_url( self::url_modelo( $product ) ),
			/* translators: %s: nombre del producto. */
			esc_attr( sprintf( __( 'Modelo 3D de %s', 'tienda-3d' ), $product->get_name() ) ),
			esc_html__( 'Arrastra para girar la pieza y usa la rueda o dos dedos para acercarte.', 'tienda-3d' )
		);
	}

	/**
	 * En el catálogo, muestra el modelo 3D en lugar de la imagen del producto.
	 *
	 * @param string      $html     Imagen que iba a mostrar WooCommerce.
	 * @param \WC_Product $producto Producto.
	 * @return string
	 */
	public static function miniatura( $html, $producto ) {
		$url = self::url_modelo( $producto );
		if ( ! $url || is_admin() ) {
			return $html;
		}
		return sprintf(
			'<model-viewer class="tienda3d-miniatura" src="%1$s" alt="%2$s" auto-rotate rotation-per-second="20deg" interaction-prompt="none" loading="lazy"></model-viewer>',
			esc_url( $url ),
			esc_attr( $producto->get_name() )
		);
	}

	/**
	 * Cambia "Añadir al carrito" del catálogo por "Elegir opciones" en las piezas con modelo 3D.
	 *
	 * @param string      $html     Botón original.
	 * @param \WC_Product $producto Producto.
	 * @return string
	 */
	public static function boton_catalogo( $html, $producto ) {
		if ( ! self::url_modelo( $producto ) ) {
			return $html;
		}
		return sprintf(
			'<a href="%1$s" class="button">%2$s</a>',
			esc_url( $producto->get_permalink() ),
			esc_html__( 'Elegir material y color', 'tienda-3d' )
		);
	}

	/**
	 * Listas de material y color en la ficha, con el precio que se recalcula al cambiarlas.
	 */
	public static function opciones() {
		global $product;
		if ( ! $product instanceof \WC_Product || ! self::url_modelo( $product ) ) {
			return;
		}
		wp_nonce_field( 'tienda3d_opciones', 'tienda3d_nonce' );
		echo '<div class="tienda3d-opciones" data-producto="' . esc_attr( $product->get_id() ) . '">';
		echo '<label>' . esc_html__( 'Material', 'tienda-3d' ) . ' <select name="tienda3d_material" id="tienda3d-material">';
		foreach ( Precio::MATERIALES as $clave => $material ) {
			$extra = $material['recargo'] > 0 ? ' (+' . round( $material['recargo'] * 100 ) . '%)' : '';
			printf( '<option value="%1$s">%2$s</option>', esc_attr( $clave ), esc_html( $material['nombre'] . $extra . ' · ' . $material['detalle'] ) );
		}
		echo '</select></label>';
		echo '<fieldset class="tienda3d-colores"><legend>' . esc_html__( 'Color', 'tienda-3d' ) . '</legend>';
		$inicial = $product->get_meta( self::META_COLOR );
		$inicial = Precio::color_valido( $inicial ) ? $inicial : array_key_first( Precio::COLORES );
		foreach ( Precio::COLORES as $clave => $color ) {
			printf(
				'<label class="tienda3d-color" title="%2$s"><input type="radio" name="tienda3d_color" value="%1$s"%3$s><span style="background:%4$s"></span><span class="screen-reader-text">%2$s</span></label>',
				esc_attr( $clave ),
				esc_attr( $color['nombre'] ),
				checked( $inicial, $clave, false ),
				esc_attr( $color['hex'] )
			);
		}
		echo '</fieldset>';
		echo '<p class="tienda3d-cotizacion" id="tienda3d-cotizacion" aria-live="polite"></p>';
		echo '<p class="tienda3d-pista">' . esc_html__( 'Desde 3 unidades, 5% de descuento; desde 10, 10%.', 'tienda-3d' ) . '</p>';
		echo '</div>';
	}

	/**
	 * Lee y valida las opciones enviadas con el formulario de la ficha.
	 *
	 * @return array{material:string, color:string}|null Null si faltan o no son válidas.
	 */
	private static function opciones_enviadas() {
		if ( ! isset( $_POST['tienda3d_nonce'] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST['tienda3d_nonce'] ) ), 'tienda3d_opciones' ) ) {
			return null;
		}
		$material = isset( $_POST['tienda3d_material'] ) ? sanitize_key( wp_unslash( $_POST['tienda3d_material'] ) ) : '';
		$color    = isset( $_POST['tienda3d_color'] ) ? sanitize_key( wp_unslash( $_POST['tienda3d_color'] ) ) : '';
		if ( ! Precio::material_valido( $material ) || ! Precio::color_valido( $color ) ) {
			return null;
		}
		return array(
			'material' => $material,
			'color'    => $color,
		);
	}

	/**
	 * Impide agregar al carro una pieza con modelo 3D sin material y color válidos.
	 *
	 * @param bool $valido      Resultado de las validaciones anteriores.
	 * @param int  $producto_id Producto que se agrega.
	 * @return bool
	 */
	public static function validar( $valido, $producto_id ) {
		$producto = wc_get_product( $producto_id );
		if ( $valido && $producto && self::url_modelo( $producto ) && null === self::opciones_enviadas() ) {
			wc_add_notice( __( 'Elige un material y un color válidos.', 'tienda-3d' ), 'error' );
			return false;
		}
		return $valido;
	}

	/**
	 * Guarda material y color en la línea del carro. Piezas con otras opciones quedan en líneas distintas.
	 *
	 * @param array $datos       Datos de la línea.
	 * @param int   $producto_id Producto.
	 * @return array
	 */
	public static function datos_del_item( $datos, $producto_id ) {
		$opciones = self::opciones_enviadas();
		$producto = wc_get_product( $producto_id );
		if ( $opciones && $producto && self::url_modelo( $producto ) ) {
			$datos['tienda3d'] = $opciones;
		}
		return $datos;
	}

	/**
	 * Fija el precio de cada línea según su material y su cantidad (descuento por volumen).
	 *
	 * @param \WC_Cart $carro Carro de compras.
	 */
	public static function aplicar_precios( $carro ) {
		if ( is_admin() && ! wp_doing_ajax() ) {
			return;
		}
		foreach ( $carro->get_cart() as $linea ) {
			if ( empty( $linea['tienda3d'] ) ) {
				continue;
			}
			$producto = $linea['data'];
			// El precio base es el precio normal: set_price() no lo cambia, así el recargo no se aplica dos veces.
			$base       = (int) $producto->get_regular_price();
			$cantidad   = min( 50, max( 1, (int) $linea['quantity'] ) );
			$cotizacion = Precio::cotizar( $base, $linea['tienda3d']['material'], $cantidad );
			$producto->set_price( $cotizacion['unitario_final'] );
		}
	}

	/**
	 * Muestra material, color y descuento bajo el nombre en el carro y en el pago.
	 *
	 * @param array $datos Datos que se muestran.
	 * @param array $linea Línea del carro.
	 * @return array
	 */
	public static function mostrar_opciones( $datos, $linea ) {
		if ( empty( $linea['tienda3d'] ) ) {
			return $datos;
		}
		$datos[]   = array(
			'key'   => __( 'Material', 'tienda-3d' ),
			'value' => Precio::MATERIALES[ $linea['tienda3d']['material'] ]['nombre'],
		);
		$datos[]   = array(
			'key'   => __( 'Color', 'tienda-3d' ),
			'value' => Precio::COLORES[ $linea['tienda3d']['color'] ]['nombre'],
		);
		$descuento = Precio::descuento( (int) $linea['quantity'] );
		if ( $descuento > 0 ) {
			$datos[] = array(
				'key'   => __( 'Descuento por cantidad', 'tienda-3d' ),
				'value' => round( $descuento * 100 ) . '%',
			);
		}
		return $datos;
	}

	/**
	 * Copia material y color a la línea del pedido, para que el taller sepa qué imprimir.
	 *
	 * @param \WC_Order_Item_Product $item  Línea del pedido.
	 * @param string                 $clave Clave de la línea en el carro.
	 * @param array                  $linea Línea del carro.
	 */
	public static function guardar_en_pedido( $item, $clave, $linea ) {
		if ( empty( $linea['tienda3d'] ) ) {
			return;
		}
		$item->add_meta_data( __( 'Material', 'tienda-3d' ), Precio::MATERIALES[ $linea['tienda3d']['material'] ]['nombre'] );
		$item->add_meta_data( __( 'Color', 'tienda-3d' ), Precio::COLORES[ $linea['tienda3d']['color'] ]['nombre'] );
	}
}
