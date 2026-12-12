// Genera la demo estática para GitHub Pages: compila con DEMO=1 y copia out/ a demo/.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';

execSync('npx next build', { stdio: 'inherit', env: { ...process.env, DEMO: '1' } });
if (existsSync('demo')) rmSync('demo', { recursive: true });
cpSync('out', 'demo', { recursive: true });
rmSync('out', { recursive: true });
console.log('Demo lista en demo/');
