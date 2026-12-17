<?php
/**
 * Pruebas de las reglas de precio.
 *
 * @package Tienda3D
 */

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Tienda3D\Precio;

/**
 * Material, redondeo, descuento por cantidad y validaciones.
 */
final class PrecioTest extends TestCase {

	/**
	 * En PLA se cobra el precio base, sin redondear.
	 */
	public function test_pla_cobra_el_precio_base() {
		$this->assertSame( 14990, Precio::unitario( 14990, 'pla' ) );
	}

	/**
	 * El recargo del material se redondea al precio de vitrina terminado en 90.
	 */
	public function test_recargo_por_material_redondeado() {
		$this->assertSame( 17990, Precio::unitario( 14990, 'petg' ) ); // 17.988 sube a 17.990.
		$this->assertSame( 23990, Precio::unitario( 14990, 'resina' ) ); // 23.984 sube a 23.990.
	}

	/**
	 * Casos del redondeo: los montos terminados en 90 no cambian y el resto sube.
	 *
	 * @param float $monto    Monto original.
	 * @param int   $esperado Precio de vitrina.
	 */
	#[DataProvider( 'casos_redondeo' )]
	public function test_redondeo( $monto, $esperado ) {
		$this->assertSame( $esperado, Precio::redondear( $monto ) );
	}

	/**
	 * Montos y su precio de vitrina.
	 *
	 * @return array<string, array{float, int}>
	 */
	public static function casos_redondeo() {
		return array(
			'ya termina en 90'  => array( 17990.0, 17990 ),
			'sube a la centena' => array( 17991.0, 18090 ),
			'con decimales'     => array( 7188.4, 7190 ),
			'justo en centena'  => array( 8000.0, 8090 ),
		);
	}

	/**
	 * Los tramos de descuento empiezan en 3 y en 10 unidades.
	 */
	public function test_descuento_por_tramo() {
		$this->assertSame( 0.0, Precio::descuento( 2 ) );
		$this->assertSame( 0.05, Precio::descuento( 3 ) );
		$this->assertSame( 0.05, Precio::descuento( 9 ) );
		$this->assertSame( 0.10, Precio::descuento( 10 ) );
	}

	/**
	 * La cotización aplica material y descuento, y redondea al peso.
	 */
	public function test_cotizacion_completa() {
		$cotizacion = Precio::cotizar( 6990, 'petg', 3 );
		$this->assertSame( 8390, $cotizacion['unitario'] ); // 8.388 sube a 8.390.
		$this->assertSame( 7971, $cotizacion['unitario_final'] ); // 8.390 menos 5 %: 7.970,5 se redondea a 7.971.
		$this->assertSame( 23913, $cotizacion['total'] );
	}

	/**
	 * Un material que no existe se rechaza (no se cobra el precio base por defecto).
	 */
	public function test_material_desconocido() {
		$this->expectException( InvalidArgumentException::class );
		Precio::unitario( 6990, 'oro' );
	}

	/**
	 * La cantidad debe ser un entero entre 1 y 50.
	 */
	public function test_cantidad_fuera_de_rango() {
		$this->expectException( InvalidArgumentException::class );
		Precio::cotizar( 6990, 'pla', 51 );
	}

	/**
	 * Un precio base en cero o negativo se rechaza.
	 */
	public function test_precio_base_invalido() {
		$this->expectException( InvalidArgumentException::class );
		Precio::unitario( 0, 'pla' );
	}

	/**
	 * Solo se aceptan claves de color conocidas.
	 */
	public function test_colores() {
		$this->assertTrue( Precio::color_valido( 'terracota' ) );
		$this->assertFalse( Precio::color_valido( 'Terracota' ) );
		$this->assertFalse( Precio::color_valido( null ) );
	}
}
