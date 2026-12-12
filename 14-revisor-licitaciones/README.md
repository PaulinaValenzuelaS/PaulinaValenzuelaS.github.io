# Revisor de licitaciones con un agente de IA

Las pymes pierden licitaciones públicas por un requisito escondido en un anexo, un plazo mal contado o dos fechas que no coinciden. Este proyecto usa un agente de IA, con un modelo abierto que corre gratis en el propio computador, que lee las bases de una licitación, extrae requisitos, plazos, garantías y criterios de evaluación, y señala los riesgos. Después, código determinista compara lo que piden con el perfil de la empresa.

Next.js 16 (App Router) + TypeScript + Ollama (modelo abierto Qwen3 8B, en local y sin costo) + Zod.

```
bases/*.md ──► Agente (src/agente/agente.ts, ciclo propio sobre Ollama)
                 1. investiga con herramientas: listar_secciones · leer_seccion · buscar_texto
                    calcular_plazo (código, calendario de festivos de Chile)
                 2. entrega el informe en JSON con esquema obligatorio, validado con Zod
                    │
                    ▼
           informe JSON ──► cumplimiento.ts (código) ◄── perfil de la empresa
                    │                │
                    ▼                ▼
           evals (código)     demo en Next.js: checklist, plazos, garantías y riesgos
```

## Decisiones de diseño

- **El modelo lee; el código decide.** El agente extrae lo que piden las bases. Si la empresa cumple o no lo decide [`cumplimiento.ts`](src/lib/cumplimiento.ts), que se puede probar y no cambia entre ejecuciones.
- **Las fechas las calcula una herramienta.** `calcular_plazo` suma días hábiles o corridos con los festivos de Chile y la regla de traslado al día hábil siguiente. El modelo no cuenta días de memoria.
- **Lee por partes.** El agente lista las secciones, lee las que necesita y busca términos para cruzar fechas y montos que aparecen en más de un lugar. Así encuentra el requisito escondido en el anexo de la primera licitación y la fecha de cierre contradictoria de la tercera.
- **Ciclo de agente propio.** El ciclo está escrito a mano en [`agente.ts`](src/agente/agente.ts): envía la conversación al modelo, ejecuta las herramientas que pide, valida sus argumentos con Zod y le devuelve los resultados o los errores. Funciona con cualquier modelo de Ollama que use herramientas.
- **Salida validada.** Al terminar de investigar, el informe se pide como JSON con un esquema obligatorio (structured outputs de Ollama). Zod lo valida y, si falla, el error vuelve al modelo para que lo corrija (hasta 3 intentos).
- **Gratis y privado.** El modelo corre en el computador con Ollama: no hay costo por uso y las bases no salen del equipo.
- **Controles del código sobre el agente.** Un modelo pequeño se salta secciones, no usa las herramientas o inventa fechas. [`verificacion.ts`](src/agente/verificacion.ts) no lo deja terminar si faltan secciones por leer o plazos por calcular, y rechaza fechas que no salen de las bases ni de `calcular_plazo`. En la primera prueba sin controles el agente acertó 7 de 14 datos; con controles, 11 de 14.
- **Evals sin un modelo como juez.** [`evals/esperado/`](evals/esperado/) tiene las respuestas correctas escritas a mano. [`evaluacion.ts`](src/lib/evaluacion.ts) las compara con el informe: requisitos, fechas, garantías, ponderaciones y riesgos.
- **Demo estática y sin costo por visita.** La demo publicada reproduce grabaciones reales del agente ([`grabaciones/`](grabaciones/)). Lo que sí se recalcula en el navegador es el cumplimiento: edita el perfil de la empresa y mira cómo cambia.

## Resultados

Con Qwen3 8B en CPU (sin tarjeta de video), las evals dan **36 de 42 datos correctos (86 %)**. Los errores están casi todos en plazos encadenados (por ejemplo, contar las respuestas desde el fin de las consultas y no desde la publicación). Cada revisión tardó de 7 a 13 minutos. Un modelo más grande debería subir el puntaje; para probarlo basta con cambiar `MODELO` y volver a correr las evals.

## Las tres bases de ejemplo

Son ficticias y lo dicen en su encabezado.

| Bases | Qué pone a prueba |
| --- | --- |
| Mantención de equipos (Municipalidad de Valle Alto) | Plazos en días hábiles que cruzan Navidad y Año Nuevo; un requisito de local en la comuna escondido en el anexo; multas por equipo. |
| Plataforma de reservas (Servicio de Salud) | Patrimonio mínimo, ISO 27001, proyectos similares, garantía de fiel cumplimiento del 10% y cesión de la propiedad intelectual. |
| Insumos de impresión 3D (Corporación de Educación) | Dos fechas de cierre distintas, ponderaciones que suman 110% y muestras físicas con plazo propio. |

## Ejecutar

Con Node.js 20 o superior, desde esta carpeta:

```powershell
npm install
npm run dev
```

Abre http://localhost:3000. Muestra las grabaciones que haya en `grabaciones/`.

### Ejecutar el agente (gratis, en local)

Instala [Ollama](https://ollama.com) y descarga el modelo (unos 5 GB, una sola vez):

```powershell
ollama pull qwen3:8b
```

Con Ollama abierto, ejecuta el agente y las evals. Cada revisión tarda unos minutos en un computador sin tarjeta de video dedicada. Para probar otro modelo, define la variable `MODELO` (por ejemplo `$env:MODELO = 'qwen3:14b'`).

```powershell
npm run revisar -- bases/mantencion-equipos.md bases/plataforma-reservas.md bases/insumos-impresion-3d.md
npm run evals
```

`revisar` guarda cada ejecución en `grabaciones/` (pasos, tokens, tiempo e informe). `evals` las compara con las respuestas correctas y guarda `evals/resultados.json`.

### Generar la demo para GitHub Pages

```powershell
npm run build:demo
```

Compila una exportación estática en `demo/`, que GitHub Pages publica tal cual.

## Pruebas

```powershell
npm test
```

- **Plazos:** días hábiles con festivos, días corridos, traslado al día hábil siguiente y fechas inválidas.
- **Bases:** división en secciones y búsqueda sin tildes.
- **Cumplimiento:** cada tipo de requisito y las alertas que calcula el código (ponderación, tope de garantía, fechas contradictorias y días para el cierre).
- **Evals:** puntaje con un informe de ejemplo.
- **Agente:** el ciclo completo con un chat simulado que responde como Ollama: ejecuta las herramientas, registra los pasos, devuelve al modelo los errores (sección inexistente, argumentos inválidos, informe que no cumple el esquema) y falla con un mensaje claro si nunca entrega un informe válido.

El CI corre las pruebas, las evals y la compilación de Next.js con TypeScript estricto.
