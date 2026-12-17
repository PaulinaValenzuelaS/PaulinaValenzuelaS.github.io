// Reglas de estilo para el JavaScript del portafolio (reglas recomendadas de ESLint).
// Revisar con:  npm i -D eslint @eslint/js globals  y luego  npx eslint .
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['**/node_modules/**', '**/demo/assets/**', '**/vendor/**', '**/dist/**', '08-bi-ventas/dashboard/datos.js', '12-torneos/frontend/**', '12-torneos/demo/**',
    '14-revisor-licitaciones/demo/**', '14-revisor-licitaciones/.next/**'] },
  js.configs.recommended,
  {
    // Código que corre en el navegador.
    files: ['sitio/**/*.js', '03-cotizador-3d/**/*.js', '08-bi-ventas/dashboard/**/*.js',
      '**/demo/**/*.js', '**/frontend/src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    // Archivos clásicos (no módulos) que comparten variables globales entre sí.
    files: ['sitio/*.js', '03-cotizador-3d/*.js', '08-bi-ventas/dashboard/*.js', '**/demo/app.js'],
    languageOptions: {
      sourceType: 'script',
      // Función compartida de sitio/aviso-demo.js que usan las demos.
      globals: { marcarActualizado: 'readonly' },
    },
  },
  {
    // Cálculo de la demo del 15: se carga en el navegador y también lo prueba Node (CommonJS).
    files: ['15-liquidaciones-spring/demo/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.browser, ...globals.node } },
  },
  {
    // Precios de la demo del 16: se cargan en el navegador y también los prueba Node (CommonJS).
    files: ['16-tienda-3d/demo/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.browser, ...globals.node } },
  },
  {
    // Script de la ficha del plugin del 16 (WordPress lo carga como script clásico).
    files: ['16-tienda-3d/plugin/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: globals.browser },
  },
  {
    // Código que corre en Node.js.
    files: ['02-api-tickets/**/*.mjs', '14-revisor-licitaciones/scripts/*.mjs', '16-tienda-3d/scripts/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
  },
  {
    rules: {
      // React se importa por convención aunque el JSX moderno no lo exija.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^React$' }],
      // `x == null` es el modismo para null o undefined; el resto exige ===.
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
];
