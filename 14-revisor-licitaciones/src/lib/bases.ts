/** Divide unas bases en Markdown en secciones, para que el agente las lea por partes. */

export interface Seccion {
  id: string;
  titulo: string;
  texto: string;
}

/** Cada título "## ..." abre una sección. El texto anterior al primero es la portada. */
export function dividirSecciones(markdown: string): Seccion[] {
  const secciones: Seccion[] = [];
  let actual: Seccion = { id: 's0', titulo: 'Portada', texto: '' };
  let numero = 0;
  for (const linea of markdown.split(/\r?\n/)) {
    const titulo = /^##\s+(.+)$/.exec(linea);
    if (titulo) {
      if (actual.texto.trim()) secciones.push(actual);
      numero += 1;
      actual = { id: `s${numero}`, titulo: titulo[1].trim(), texto: '' };
    } else {
      actual.texto += `${linea}\n`;
    }
  }
  if (actual.texto.trim()) secciones.push(actual);
  return secciones.map((s) => ({ ...s, texto: s.texto.trim() }));
}

/** Busca un término (sin distinguir mayúsculas ni tildes) y devuelve las líneas que lo contienen. */
export function buscarTermino(secciones: Seccion[], termino: string):
  { seccion: string; titulo: string; linea: string }[] {
  const normalizar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const buscado = normalizar(termino.trim());
  if (!buscado) return [];
  return secciones.flatMap((s) => s.texto.split('\n')
    .filter((linea) => normalizar(linea).includes(buscado))
    .map((linea) => ({ seccion: s.id, titulo: s.titulo, linea: linea.trim() })));
}

/** Separa una referencia que puede citar varias secciones ("s2, s8") en sus IDs. */
export function idsDeSeccion(referencia: string): string[] {
  return referencia.split(/[\s,;y]+/).map((x) => x.trim()).filter(Boolean);
}
