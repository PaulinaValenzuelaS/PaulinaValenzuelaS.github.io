<?php
/**
 * Carga la clase de precios sin WordPress: basta con definir ABSPATH.
 *
 * @package Tienda3D
 */

define( 'ABSPATH', __DIR__ . '/' );

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../plugin/tienda-3d/includes/class-precio.php';
