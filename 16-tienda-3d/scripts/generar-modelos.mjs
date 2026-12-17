// Genera los modelos 3D (GLB) de los productos de la tienda, sin dependencias.
// Uso:  node scripts/generar-modelos.mjs
// Cada pieza se describe con geometría simple (perfiles que giran, extrusiones y poliedros)
// y se guarda en formato glTF binario, el que lee <model-viewer>.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SALIDA = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'tienda-3d', 'modelos');

/**
 * Malla con caras planas: cada triángulo lleva sus propios vértices y su normal,
 * así las facetas se ven como en una pieza impresa de bajo poligonaje.
 */
class Malla {
  constructor() {
    this.posiciones = [];
    this.normales = [];
  }

  /** Agrega un triángulo (a, b, c en sentido antihorario visto desde afuera). */
  triangulo(a, b, c) {
    const u = resta(b, a);
    const v = resta(c, a);
    const n = normalizar(cruz(u, v));
    if (!n) return; // triángulo degenerado (por ejemplo en el eje)
    for (const p of [a, b, c]) {
      this.posiciones.push(...p);
      this.normales.push(...n);
    }
  }

  /** Agrega un cuadrilátero a-b-c-d como dos triángulos. */
  cuadrilatero(a, b, c, d) {
    this.triangulo(a, b, c);
    this.triangulo(a, c, d);
  }
}

const resta = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const cruz = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
function normalizar(v) {
  const largo = Math.hypot(...v);
  return largo < 1e-12 ? null : v.map(x => x / largo);
}

/**
 * Gira un perfil (r, y) alrededor del eje Y. El perfil va de abajo hacia arriba por fuera
 * y vuelve por dentro, así la pieza tiene paredes con grosor.
 * @param {number[][]} perfil Puntos [radio, altura].
 * @param {number} lados Cantidad de lados (6 = hexagonal).
 * @param {number} giro Giro total en radianes de abajo hacia arriba (espiral).
 */
function tornear(perfil, lados, giro = 0) {
  const malla = new Malla();
  const alto = Math.max(...perfil.map(p => p[1]));
  const punto = (r, y, i) => {
    const angulo = (i / lados) * Math.PI * 2 + giro * (y / alto);
    return [r * Math.cos(angulo), y, -r * Math.sin(angulo)];
  };
  for (let k = 0; k < perfil.length - 1; k++) {
    const [r0, y0] = perfil[k];
    const [r1, y1] = perfil[k + 1];
    for (let i = 0; i < lados; i++) {
      malla.cuadrilatero(punto(r0, y0, i), punto(r0, y0, i + 1), punto(r1, y1, i + 1), punto(r1, y1, i));
    }
  }
  return malla;
}

/** Extruye un polígono 2D (x, y) a lo ancho del eje Z. */
function extruir(poligono, ancho) {
  const malla = new Malla();
  const z0 = -ancho / 2;
  const z1 = ancho / 2;
  const n = poligono.length;
  for (let i = 0; i < n; i++) {
    const [xa, ya] = poligono[i];
    const [xb, yb] = poligono[(i + 1) % n];
    malla.cuadrilatero([xa, ya, z1], [xa, ya, z0], [xb, yb, z0], [xb, yb, z1]);
  }
  // Tapas: el polígono es cóncavo, así que se triangula cortando "orejas".
  for (const [a, b, c] of triangularPoligono(poligono)) {
    malla.triangulo([...a, z1], [...b, z1], [...c, z1]);
    malla.triangulo([...c, z0], [...b, z0], [...a, z0]);
  }
  return malla;
}

/**
 * Triangula un polígono simple en sentido antihorario con el método de las orejas:
 * corta un vértice convexo que no tenga otro vértice dentro, y repite.
 */
function triangularPoligono(poligono) {
  const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const dentro = (p, a, b, c) => area2(a, b, p) > 0 && area2(b, c, p) > 0 && area2(c, a, p) > 0;
  const resto = [...poligono];
  const triangulos = [];
  while (resto.length > 3) {
    const n = resto.length;
    const i = resto.findIndex((b, k) => {
      const a = resto[(k + n - 1) % n];
      const c = resto[(k + 1) % n];
      return area2(a, b, c) > 0 && !resto.some(p => p !== a && p !== b && p !== c && dentro(p, a, b, c));
    });
    if (i < 0) throw new Error('No se pudo triangular el polígono');
    triangulos.push([resto[(i + n - 1) % n], resto[i], resto[(i + 1) % n]]);
    resto.splice(i, 1);
  }
  triangulos.push(resto);
  return triangulos;
}

/** Une varias mallas en una. */
function unir(...mallas) {
  const total = new Malla();
  for (const m of mallas) {
    total.posiciones.push(...m.posiciones);
    total.normales.push(...m.normales);
  }
  return total;
}

/** Icosaedro subdividido y proyectado a la esfera (con relieve opcional). */
function esfera(radio, subdivisiones, relieve = () => 0) {
  const t = (1 + Math.sqrt(5)) / 2;
  let vertices = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => normalizar(v));
  let caras = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
    [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < subdivisiones; s++) {
    const medios = new Map();
    const medio = (a, b) => {
      const clave = a < b ? a + '-' + b : b + '-' + a;
      if (!medios.has(clave)) {
        vertices.push(normalizar(vertices[a].map((x, i) => (x + vertices[b][i]) / 2)));
        medios.set(clave, vertices.length - 1);
      }
      return medios.get(clave);
    };
    caras = caras.flatMap(([a, b, c]) => {
      const ab = medio(a, b);
      const bc = medio(b, c);
      const ca = medio(c, a);
      return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
    });
  }
  vertices = vertices.map(v => v.map(x => x * radio * (1 + relieve(v))));
  const malla = new Malla();
  for (const [a, b, c] of caras) malla.triangulo(vertices[a], vertices[b], vertices[c]);
  return malla;
}

/** Desplaza una malla. */
function mover(malla, dx, dy, dz) {
  for (let i = 0; i < malla.posiciones.length; i += 3) {
    malla.posiciones[i] += dx;
    malla.posiciones[i + 1] += dy;
    malla.posiciones[i + 2] += dz;
  }
  return malla;
}

/**
 * Escribe la malla como GLB: un encabezado, un bloque JSON y un bloque binario
 * con posiciones y normales. El material se llama "pieza" para cambiarle el color desde la tienda.
 */
function guardarGlb(malla, nombre, color) {
  const posiciones = new Float32Array(malla.posiciones);
  const normales = new Float32Array(malla.normales);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < posiciones.length; i++) {
    min[i % 3] = Math.min(min[i % 3], posiciones[i]);
    max[i % 3] = Math.max(max[i % 3], posiciones[i]);
  }
  const conteo = posiciones.length / 3;
  const binario = Buffer.concat([Buffer.from(posiciones.buffer), Buffer.from(normales.buffer)]);
  const gltf = {
    asset: { version: '2.0', generator: 'portafolio tienda-3d' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: nombre }],
    meshes: [{ name: nombre, primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] }],
    materials: [{ name: 'pieza', pbrMetallicRoughness: { baseColorFactor: hexALineal(color), metallicFactor: 0, roughnessFactor: 0.55 } }],
    buffers: [{ byteLength: binario.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posiciones.byteLength, target: 34962 },
      { buffer: 0, byteOffset: posiciones.byteLength, byteLength: normales.byteLength, target: 34962 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: conteo, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: conteo, type: 'VEC3' },
    ],
  };
  const rellenar = (buf, relleno) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, relleno)]);
  const json = rellenar(Buffer.from(JSON.stringify(gltf)), 0x20);
  const bin = rellenar(binario, 0);
  const encabezado = Buffer.alloc(12);
  encabezado.writeUInt32LE(0x46546c67, 0); // "glTF"
  encabezado.writeUInt32LE(2, 4);
  encabezado.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const bloque = (datos, tipo) => {
    const cabeza = Buffer.alloc(8);
    cabeza.writeUInt32LE(datos.length, 0);
    cabeza.writeUInt32LE(tipo, 4);
    return Buffer.concat([cabeza, datos]);
  };
  const archivo = Buffer.concat([encabezado, bloque(json, 0x4e4f534a), bloque(bin, 0x004e4942)]);
  writeFileSync(join(SALIDA, nombre + '.glb'), archivo);
  return { nombre, triangulos: conteo / 3, bytes: archivo.length };
}

/**
 * Convierte un color #rrggbb a los valores lineales que usa glTF (sin la corrección gamma de sRGB).
 * Es el color con que la pieza aparece en el catálogo; en la ficha se cambia con el color elegido.
 */
function hexALineal(hex) {
  const lineal = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return [1, 3, 5].map(i => lineal(parseInt(hex.slice(i, i + 2), 16) / 255)).concat(1);
}

/**
 * Agrega puntos intermedios a un perfil. Sin ellos, las caras de una pieza en espiral
 * quedan torcidas (no planas) y se ven como triángulos quebrados.
 */
function densificar(perfil, porTramo) {
  const salida = [perfil[0]];
  for (let k = 1; k < perfil.length; k++) {
    const [r0, y0] = perfil[k - 1];
    const [r1, y1] = perfil[k];
    for (let j = 1; j <= porTramo; j++) {
      const t = j / porTramo;
      salida.push([r0 + (r1 - r0) * t, y0 + (y1 - y0) * t]);
    }
  }
  return salida;
}

/** Perfil con pared: sube por fuera, cruza el borde y baja por dentro hasta el fondo. */
function conPared(exterior, grosor, fondo) {
  const interior = exterior.slice(1).reverse().map(([r, y]) => [Math.max(r - grosor, 0.001), Math.max(y, fondo)]);
  return [[0, 0], ...exterior, ...interior, [0, fondo]];
}

// Cada modelo con su color del catálogo (los mismos colores que ofrece la tienda).
const MODELOS = {
  // Florero en espiral: hexágono que gira 120° de la base al borde.
  'florero-espiral': [() => tornear(conPared(densificar([[0.045, 0], [0.06, 0.04], [0.055, 0.1], [0.035, 0.17], [0.04, 0.2]], 6),
    0.003, 0.004), 6, Math.PI * 2 / 3), '#c2633f'],
  // Macetero octogonal que se abre hacia arriba.
  'macetero-geometrico': [() => tornear(conPared(densificar([[0.05, 0], [0.065, 0.06], [0.075, 0.11]], 3), 0.004, 0.006), 8, Math.PI / 8),
    '#8fa98a'],
  // Portalápices hexagonal recto.
  'portalapices-hexagonal': [() => tornear(conPared([[0.04, 0], [0.04, 0.11]], 0.003, 0.005), 6), '#3b3f45'],
  // Lámpara luna: esfera con cráteres suaves y una base.
  'lampara-luna': [() => unir(
    mover(esfera(0.07, 3, v => -0.035 * Math.max(0, Math.sin(v[0] * 9) * Math.sin(v[1] * 7) * Math.cos(v[2] * 8))), 0, 0.085, 0),
    tornear([[0, 0], [0.04, 0], [0.032, 0.02], [0, 0.02]], 24)), '#f2f2ee'],
  // Soporte de celular: perfil lateral extruido.
  'soporte-celular': [() => extruir([[0, 0], [0.09, 0], [0.09, 0.008], [0.03, 0.008], [0.03, 0.02], [0.022, 0.02], [0.022, 0.012],
    [0.012, 0.012], [0.05, 0.1], [0.042, 0.103], [0, 0.008]], 0.07), '#1f5f6b'],
  // Dado de 20 caras (icosaedro).
  'dado-20-caras': [() => mover(esfera(0.03, 0), 0, 0.03, 0), '#c2633f'],
};

mkdirSync(SALIDA, { recursive: true });
for (const [nombre, [crear, color]] of Object.entries(MODELOS)) {
  const { triangulos, bytes } = guardarGlb(crear(), nombre, color);
  console.log(`${nombre}.glb  ${triangulos} triángulos  ${(bytes / 1024).toFixed(1)} KB`);
}
