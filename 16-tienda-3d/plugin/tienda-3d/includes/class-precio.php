<?php
/**
 * Reglas de precio de las piezas: material, color y descuento por cantidad.
 *
 * Es PHP puro (no llama a WordPress), así se prueba con PHPUnit sin levantar el sitio.
 *
 * @package Tienda3D
 */

namespace Tienda3D;

defined( 'ABSPATH' ) || exit;

/**
 * Calcula el precio de una pieza según el material elegido y la cantidad.
 */
final class Precio {

	/**
	 * Materiales disponibles: nombre visible y recargo sobre el precio base (PLA).
	 */
	const MATERIALES = array(
		'pla'    => array(
			'nombre'  => 'PLA',
			'recargo' => 0.0,
			'detalle' => 'Biodegradable, ideal para decoración.',
		),
		'petg'   => array(
			'nombre'  => 'PETG',
			'recargo' => 0.2,
			'detalle' => 'Más resistente al calor y a los golpes.',
		),
		'resina' => array(
			'nombre'  => 'Resina',
			'recargo' => 0.6,
			'detalle' => 'Superficie lisa y gran detalle.',
		),
	);

	/**
	 * Colores disponibles (no cambian el precio): nombre visible y color en hexadecimal.
	 */
	const COLORES = array(
		'blanco'    => array(
			'nombre' => 'Blanco',
			'hex'    => '#f2f2ee',
		),
		'grafito'   => array(
			'nombre' => 'Grafito',
			'hex'    => '#3b3f45',
		),
		'terracota' => array(
			'nombre' => 'Terracota',
			'hex'    => '#c2633f',
		),
		'salvia'    => array(
			'nombre' => 'Verde salvia',
			'hex'    => '#8fa98a',
		),
		'azul'      => array(
			'nombre' => 'Azul petróleo',
			'hex'    => '#1f5f6b',
		),
	);

	/**
	 * Tramos de descuento por cantidad: desde cuántas unidades y qué porcentaje.
	 * Van de mayor a menor para tomar el primero que calce.
	 */
	const TRAMOS = array(
		array(
			'desde'     => 10,
			'descuento' => 0.10,
		),
		array(
			'desde'     => 3,
			'descuento' => 0.05,
		),
	);

	/**
	 * Indica si el material existe.
	 *
	 * @param string $material Clave del material.
	 * @return bool
	 */
	public static function material_valido( $material ) {
		return is_string( $material ) && isset( self::MATERIALES[ $material ] );
	}

	/**
	 * Indica si el color existe.
	 *
	 * @param string $color Clave del color.
	 * @return bool
	 */
	public static function color_valido( $color ) {
		return is_string( $color ) && isset( self::COLORES[ $color ] );
	}

	/**
	 * Lleva un monto al precio "de vitrina": sube a la centena y resta 10 (17.988 queda en 17.990).
	 * Los montos que ya terminan en 90 no cambian.
	 *
	 * @param float $monto Monto en pesos.
	 * @return int
	 */
	public static function redondear( $monto ) {
		return (int) ( ceil( ( $monto + 10 ) / 100 ) * 100 - 10 );
	}

	/**
	 * Precio unitario de la pieza en el material elegido, sin descuento.
	 *
	 * @param int    $base     Precio base en PLA, en pesos.
	 * @param string $material Clave del material.
	 * @return int
	 * @throws \InvalidArgumentException Si el precio o el material no son válidos.
	 */
	public static function unitario( $base, $material ) {
		if ( ! is_numeric( $base ) || $base <= 0 ) {
			throw new \InvalidArgumentException( 'El precio base debe ser mayor que cero.' );
		}
		if ( ! self::material_valido( $material ) ) {
			throw new \InvalidArgumentException( 'Material desconocido.' );
		}
		if ( 0.0 === self::MATERIALES[ $material ]['recargo'] ) {
			return (int) $base;
		}
		return self::redondear( $base * ( 1 + self::MATERIALES[ $material ]['recargo'] ) );
	}

	/**
	 * Porcentaje de descuento según la cantidad (0, 0,05 o 0,10).
	 *
	 * @param int $cantidad Unidades.
	 * @return float
	 */
	public static function descuento( $cantidad ) {
		foreach ( self::TRAMOS as $tramo ) {
			if ( $cantidad >= $tramo['desde'] ) {
				return $tramo['descuento'];
			}
		}
		return 0.0;
	}

	/**
	 * Desglose completo para mostrar en la tienda y en la API.
	 *
	 * @param int    $base     Precio base en PLA.
	 * @param string $material Clave del material.
	 * @param int    $cantidad Unidades (1 a 50).
	 * @return array{unitario:int, descuento:float, unitario_final:int, cantidad:int, total:int}
	 * @throws \InvalidArgumentException Si la cantidad está fuera de rango.
	 */
	public static function cotizar( $base, $material, $cantidad ) {
		if ( ! is_int( $cantidad ) || $cantidad < 1 || $cantidad > 50 ) {
			throw new \InvalidArgumentException( 'La cantidad debe estar entre 1 y 50.' );
		}
		$unitario  = self::unitario( $base, $material );
		$descuento = self::descuento( $cantidad );
		// El descuento se redondea al peso: los pesos chilenos no tienen decimales.
		$final = (int) round( $unitario * ( 1 - $descuento ) );
		return array(
			'unitario'       => $unitario,
			'descuento'      => $descuento,
			'unitario_final' => $final,
			'cantidad'       => $cantidad,
			'total'          => $final * $cantidad,
		);
	}
}
