import type { NextConfig } from 'next';

// Con DEMO=1 se genera la versión estática para GitHub Pages (scripts/build-demo.mjs).
const demo = process.env.DEMO === '1';

const config: NextConfig = {
  ...(demo && {
    output: 'export',
    basePath: '/14-revisor-licitaciones/demo',
    trailingSlash: true,
    images: { unoptimized: true },
  }),
};

export default config;
