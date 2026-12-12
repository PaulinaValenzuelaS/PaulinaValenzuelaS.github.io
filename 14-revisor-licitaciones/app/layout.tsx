import type { Metadata } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Revisor de licitaciones · demo',
  description: 'Agente de IA que revisa bases de licitación: requisitos, plazos, garantías y riesgos.',
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CL">
      <body>
        <div className="demo-aviso">
          <a href="/index.html">← Portafolio</a>
          <span>
            Demo: un agente de IA con un modelo abierto revisa bases de licitación ficticias. Lo que ves son
            grabaciones reales de sus ejecuciones; la revisión de cumplimiento se recalcula en tu navegador.
          </span>
          <a href="https://github.com/PaulinaValenzuelaS/PaulinaValenzuelaS.github.io/tree/main/14-revisor-licitaciones"
            data-codigo="14-revisor-licitaciones/">Ver código</a>
        </div>
        {children}
        <Script src="/sitio/aviso-demo.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
