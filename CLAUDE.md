# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Recursos didácticos Prolipa

PWA educativa gamificada para estudiantes ecuatorianos de 1.º de Básica a 3.º de Bachillerato
(currículo MINEDUC). Funciona sin internet. Tiene lecciones con minijuegos, juegos en pareja en
tiempo real y un panel para docentes sin conocimientos técnicos.

- **Stack:** React 19 · Vite 8 (rolldown) · Tailwind 4 · react-router 7 (HashRouter) ·
  vite-plugin-pwa · Firebase 13 (Firestore + Auth, SDK modular cargado bajo demanda) ·
  MediaPipe (manos) · Gemini (IA desde el navegador).
- **Repositorio:** GitHub `main`. Vercel despliega cada push a `main`.
- **Firebase:** proyecto `prolipa-b8a7b`. La configuración está en `public/firebase-config.json`;
  si falta, la app funciona en «modo local».
- **Idioma:** todo (código, comentarios, interfaz, commits) en **español**, con tildes y «comillas latinas»
  en la interfaz.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` | Desarrollo (prepara MediaPipe antes) |
| `npm run dev:movil` | HTTPS en la red local (sensores y cámara en celulares) |
| `npm run dev:lan` / `npm run serve:lan` / `npm run serve:movil` | Desarrollo o `dist/` en la red local (HTTP / HTTP / HTTPS), puerto 4173 en `serve:*` |
| `npm test` | `node --test tests/*.test.mjs` (≈660 pruebas, sin dependencias extra; requiere Node 20+) |
| `node --test tests/oferta.test.mjs` | Una sola prueba (archivo). Por nombre: `node --test --test-name-pattern="texto" tests/*.test.mjs` |
| `npm run validate:data` | Valida `public/curriculo-data.json` (campos, robots con solución) |
| `npm run build` / `npm run preview` | Compilar y servir `dist/` (puerto 4173) |
| `npm run package` | `validate:data` + `build` + `scripts/package-dist.mjs` (empaqueta `dist/`) |
| `npm run icons` | Regenera los iconos de la PWA (`scripts/generate-icons.mjs`) |
| `npm run setup:senas` | Prepara MediaPipe a mano (es lo que corren solos `predev`/`prebuild`) |
| `node scripts/bd-migrar.mjs` / `node scripts/bd-datos-prueba.mjs` | Aplica las migraciones de `basedatos/migraciones/` / carga usuarios de prueba (ver *Base MariaDB*) |
| `node scripts/generar-tema-oscuro.mjs` | Regenera `src/tema-oscuro.css` (no lo edites a mano) |
| `node scripts/generar-geometria-mapas.mjs <geojson> [europa\|africa\|asia]` | Genera `dominio/juegos/mapas/<continente>Geometria.js` desde Natural Earth (`ne_10m_admin_0_countries.geojson`) |
| `node scripts/validar-bancos.mjs` | Valida los bancos `contenido/bancos/*.json` |
| `node scripts/generar-juegos.mjs` | Regenera la unidad «Zona de juegos» de cada grado (ver *Cuidado*) |
| `npx firebase-tools deploy --only firestore:rules` | Publica `firestore.rules` (la CLI ya tiene sesión iniciada) |

`predev` y `prebuild` ejecutan `scripts/setup-mediapipe.mjs` solos. El paquete se llama `aula-aventura`
(de ahí el prefijo `aa:` de las claves de `localStorage`); su `description` en `package.json` está desactualizada.

**Verificación mínima antes de entregar:** `npm test` + `npm run validate:data` + `npm run build`.
Si el cambio toca pantallas, pruébalo además en un navegador (ver *Pruebas en navegador*).

## Arquitectura (puertos y adaptadores)

```
features/ · app/ · ui/  →  aplicacion/  →  puertos/  ←  adaptadores/ (Firebase, navegador, Gemini)
                 ↘              ↓
                         dominio/ (reglas puras)
```

| Carpeta | Contiene | Puede importar |
|---|---|---|
| `src/dominio/` | Reglas puras: `juegos/`, `pareja/`, `robotica/`, `senas/`, `ortografia/`, `camara/`, `lecciones/`, `progreso/` (XP, rachas, insignias), `contenido/` (catálogo, visibilidad, currículo, validación, resumen, plantillas), `ia/`, `perfil/`, `comun/` (`texto.js`, `utilidades.js`: `mezclar`, `limitar`, `paginar`) | Solo `dominio/`. Sin React ni APIs del navegador |
| `src/puertos/` | Contratos con JSDoc: `contenido.js`, `salas.js`, `ia.js`, `cuentas.js` | Nada |
| `src/adaptadores/` | `firebase/` (cliente, contenidoFirestore, sesion, ajustes, salas) · `local/` (almacenamiento, contenidoLocal) · `web/` (curriculoBase) · `ia/` (gemini) · `api/` (servidorApi: API propia de cuentas) | `dominio/`, `puertos/`, `adaptadores/`, paquetes |
| `src/aplicacion/` | Casos de uso: `contenido.js` (cargar, publicar, respaldos, sesión), `ia.js`, `salas.js`, `cuentas.js`, `almacenamiento.js` | Todo menos pantallas |
| `src/app/` | `App.jsx` (rutas), PWA, tema, instalación, `contexto/` (CurriculumContext, ProgressContext) | `aplicacion/`, `dominio/`, `ui/`, `features/` |
| `src/ui/` | `componentes/` (`MenuPerfil.jsx`: menú del encabezado, compartido por el panel y la app del estudiante), `layout/` (`Riel.jsx`: barra de iconos compartida por el panel y la app del estudiante; `AppShell.jsx`: marco del estudiante), `hooks/` (voz, `useCerrarFuera`), `sonido.js` (Web Audio + vibración) | — |
| `src/features/` | Pantallas por módulo (admin, home, lesson, games, pareja, camara, reading, robotics, signs, spelling, topics, profile) | `aplicacion/`, `dominio/`, `ui/` |

**`tests/arquitectura.test.mjs` hace cumplir estas reglas:** dominio puro, pantallas sin
`adaptadores/` ni `firebase`, y adaptadores que cumplen su puerto (incluido `adaptadores/api/servidorApi.js` frente a `puertos/cuentas.js`). Si `npm test` falla ahí,
corrige el import; no relajes la prueba.

- **Lógica nueva:** si es pura (cálculos, reglas de un juego), va en `dominio/` con su prueba en `tests/`;
  el componente en `features/` solo dibuja y maneja eventos.
- **Servicio externo nuevo:** contrato en `puertos/`, implementación en `adaptadores/` y uso desde `aplicacion/`.

## Contenido (currículo)

- **Forma de los datos:** `{ version, actualizado, catalogo, _instrucciones, materias, insignias, grados }`
  → `grados[].unidades[].lecciones[].actividades[]`. Cada lección tiene `modulo` (id de materia), `xp` y `monedas`.
- **Grados:** `g1`…`g10` y `bgu1`…`bgu3`, con `numero` de 1 a 13.
  Etapas: 1–4 (elemental), 5–7 (media), 8–10 (superior), BGU.
- **Sin áreas (catálogo v3, `dominio/contenido/catalogo.js`):** el inicio muestra directamente las asignaturas,
  en el orden de `materias` (el docente lo cambia con «Subir/Bajar» en «Asignaturas»). Dentro de cada
  asignatura están sus temas y recursos. No vuelvas a agregar `areas` ni `materia.area`.
  - `migrarCatalogo` actualiza contenido publicado antiguo una sola vez por versión: v2 reubicó lecciones;
    v3 quitó `areas` y `materia.area`, y ordenó las asignaturas como se veían por área.
- **Prioridad al cargar (`aplicacion/contenido.js → cargarCurriculo`):**
  1. Borrador (`#…?borrador=1`, vista previa del docente).
  2. Publicado en Firestore (`contenido/meta` + `contenido/grado_<id>`, cada uno como texto JSON).
     En modo local se usa en su lugar lo guardado en este navegador.
  3. Base `public/curriculo-data.json`.
  - Siempre pasa por `conDemos` (`dominio/contenido/curriculo.js`): migra el catálogo, oculta tipos
    retirados (`TIPOS_RETIRADOS`: `tildes`, `construir-palabra`, `entrenar-ia`, `linterna`, `emergencias`, `camara-robot`, `caja-fuerte`, `camara-boca`, `camara-mirada`, `senas`, `respiracion`, `sinonimos`, `alfabeto`, `cuerpo-organos`, `esqueleto-huesos`, `ciclos`, `emociones`, `sudoku`, `tiempo`, `partes`, `simulador` y las 36 plantillas que la plataforma Vue no usa, ver más abajo) y agrega demos y materias que falten.
  - Lo publicado tiene prioridad sobre el JSON base: si alguien edita el JSON, no se verá mientras
    haya contenido publicado.
- **Visibilidad:** `visible: false` oculta sin borrar, en cascada (grado → unidades → lecciones;
  materia → sus lecciones). Los estudiantes reciben `soloVisible(data)`.
- **Programación de actividades:** una actividad puede tener `desde` y `hasta` (texto de `datetime-local`, hora local).
  El docente lo pone en «¿Cuándo pueden jugarlo?» (`ProgramarActividad` en `PanelContenido.jsx`: Siempre · Solo hoy · Mañana · 7 días · Elegir fechas). Reglas puras en
  `dominio/contenido/horario.js`; `soloVisible(data, ahora)` quita las actividades fuera de horario (y la lección si no le queda
  ninguna). `CurriculumContext` vuelve a filtrar solo a la hora exacta del próximo cambio (y al volver a la app). La vista
  previa del docente (`?borrador=1`, que «Probar» usa siempre) no filtra.
- **Bancos y generador:**
  - `contenido/bancos/<grado>.json` tienen, por asignatura, `tema`, 5 preguntas, 5 afirmaciones,
    5 pares, 6 palabras y una secuencia opcional. El formato está en `contenido/GUIA-BANCOS.md`.
  - `scripts/generar-juegos.mjs` crea con ellos la «Zona de juegos», con 5 juegos por materia.
  - Matemática, Robótica, Señas y Pensamiento se generan por código: `dominio/juegos/calculo.js` y
    `dominio/robotica/engine.js`.

## Cómo se implementa un juego individual (tipo de actividad)

Hay 32 tipos de actividad, los mismos que usa la plataforma Vue (se borraron además 36 plantillas que la plataforma no usaba: karaoke, pronunciación, escucha, ordenar palabras, robot, patrón, dictado, completar letra, detective, globos, lluvia de palabras, cámara de dedos y de clasificar, ordenar, cálculo, trazar letras, fracciones, reloj, dinero, medidas, geometría, recta, arreglos, gráficos, sílabas, oraciones, mapas, calendario, inglés, cámara-secuencia, planta, sistema solar, célula, cofre de palmas y dibuja la figura; sus ids quedaron en `TIPOS_RETIRADOS` y el JSON base los conserva sin mostrarse). Antes se retiraron «Linterna en la oscuridad», «Central de emergencias», «Dirige al robot con cámara», «Decodificador de caja fuerte», «Come la respuesta», «Elige con la mirada», «Lengua de señas», «Respiración guiada», «Sinónimos y antónimos», «Letra y dibujo», «Cuerpo humano», «El esqueleto», «Ciclos y procesos» (su lógica `ciclosLogica.js` se conserva: la usa `camara-secuencia`), «Emociones», «Sudoku mini», «Línea de tiempo», «Partes y funciones» y los simuladores (tiendita, fracciones, circuito y ciclo del agua: se borraron `features/science/` y `features/finance/` y sus 8 actividades del currículo base); sus ids están en `TIPOS_RETIRADOS` de `dominio/contenido/curriculo.js`). Cada juego individual es una actividad dentro de una lección.
**Ejemplo de referencia:** «Oferta relámpago» →
[ofertaLogica.js](src/dominio/juegos/ofertaLogica.js) + [OfertaRelampago.jsx](src/features/games/OfertaRelampago.jsx)
+ [oferta.test.mjs](tests/oferta.test.mjs).

### 1. Datos (en la lección)
- La actividad es un objeto en `lecciones[].actividades[]` con `tipo` (kebab-case, p. ej. `'oferta-relampago'`),
  `titulo`, `instruccion` y los datos del juego.
- Usa los formatos que ya existen, para que la IA, los formularios y los juegos en pareja los
  aprovechen sin cambios:

| Formato | Forma |
|---|---|
| Preguntas | `rondas` (o `preguntas`): `[{ pregunta, opciones: [2–4 textos], correcta: índice, explicacion? }]` |
| Verdadero o falso | `afirmaciones: [{ texto, verdadero, explicacion? }]` |
| Parejas | `pares: [[a, b], …]` |
| Palabras | `palabras: [...]` |
| Secuencia | `elementos` en orden |

### 2. Lógica pura → `src/dominio/juegos/<nombre>Logica.js`
- Sin React, DOM, `window` ni audio: lo exige `tests/arquitectura.test.mjs`.
- Exporta:
  - Constantes del juego (`SEGUNDOS_…`, `VIDAS_…`).
  - Una función que lea y limpie los datos y descarte lo mal formado, p. ej. `rondasDe(actividad)`.
  - Las reglas: puntos, avance, fin y física.
- Lo aleatorio se recibe como parámetro (`aleatorio = Math.random`) para que las pruebas sean
  repetibles. Usa `mezclar` y `limitar` de `dominio/comun/utilidades.js`; no los copies.
- Con su prueba en `tests/<nombre>.test.mjs` (`node:test` + `assert/strict`).

### 3. Componente → `src/features/games/<Nombre>.jsx`
- **Contrato:** `export default function Nombre({ actividad, onComplete })`.
- **Estado `fase`:** `'inicio' | 'juego' | 'fin'`.
  - `inicio` → `<InicioJuego icono titulo instruccion color reglas onJugar />` (de `./comun.jsx`).
  - `juego` → la pantalla del juego. Reutiliza `Marcador`, `Chispas` y `useCuentaRegresiva` de
    `./comun.jsx`, y `sonar('correcto' | 'incorrecto' | 'click' | 'victoria'…)` (también `agarre`, `escalada`, `resbalon`, `cima`, `disparo`, `impacto`, `rebote`) y `vibrar()` de `ui/sonido.js`.
  - `fin` → `<FinJuego aciertos total puntos mensaje onRepetir onContinuar />`. `onContinuar`
    llama a **`onComplete({ aciertos, total, detalle })`**. El reproductor calcula con eso las
    estrellas y el XP, y guarda el intento; `detalle` es libre (puntos, racha, tiempos).
  - **Puntos: máximo 10 en todos los juegos.** `FinJuego` muestra `puntajeObtenido(aciertos/total × máximo)` («X/10»; el máximo lo da `PuntajeJuego`
    desde `ActivityRenderer` con `puntajeMaxDe`) y no el puntaje propio del juego; `Marcador` ya no muestra puntos. No muestres en partida contadores
    de puntos ni «+N»: los avisos dicen «¡Correcto!» (con racha si aplica).
- **Si no hay datos válidos,** muestra un aviso en lugar de romperse:
  `if (!rondas.length) return <p className="tarjeta …">…</p>`.
- **Diseño:**
  - Funciona en celulares de 360 px, con tacto y con teclado, y en tema claro y oscuro.
  - **Regla para toda actividad nueva: pantalla completa en el celular (pedido del equipo).** El juego es lo único que se ve: nada de cabeceras ni párrafos de texto sobre él.
    Modelo a copiar: `features/camara/BaldosasGigantes.jsx` (con cámara) y `features/games/VozLaberinto.jsx` (sin cámara).
    - La tarjeta es hija directa de `.modo-juego` y contiene `.esc-camara > .esc-area > .escenario`; así `index.css` le da todo el alto de la pantalla.
    - Se decide al empezar con `matchMedia('(max-width: 640px) and (orientation: portrait)')` (`vertical`; girar el teléfono a mitad de partida no cambia el diseño).
      En vertical la escena ocupa todo (`style={{ width: '100cqw', height: '100cqh', aspectRatio: 'auto' }}`, tarjeta con `p-1.5!`), el título del juego va solo en un `sr-only`
      y **dentro de la escena**: marcador (puntos, vidas, avance), mensaje de estado en una línea y controles. La escena es una columna flex: lo que sobra se lo lleva el tablero (`flex-1 min-h-0`).
      El tablero se adapta a lo alto (p. ej. laberintos más altos que anchos, respuestas en filas).
    - En pantallas anchas el marcador y los controles van fuera de la escena (columna izquierda, hasta 5 hijos) y la escena es 4:3 (`[--ratio:1.333] aspect-[4/3]`).
    - Con cámara el video se ve nítido (sin opacidad) con degradados oscuros arriba y abajo para leer los textos.
    - Se prueba en un `iframe` de 390 px de alto ≈ 780 y en uno ancho; la página no debe hacer scroll.
  - Si usa sensores, cámara o micrófono, ofrece una alternativa táctil o de teclado.
  - **Cámara (manos):** usa `Escenario` de `features/camara/Escenario.jsx` (`manos={2}` solo si cuenta dos manos).
    MediaPipe corre en un Web Worker (`features/signs/manosWorker.js`, elige GPU o CPU según el equipo) y
    `useHandTracking` le manda cada cuadro nuevo; si no hay worker, detecta en el hilo principal. El cursor
    se suaviza con `dominio/camara/filtro.js` (One Euro). En el bucle del juego mueve los nodos directo
    (refs + `style`), sin `setState` por cuadro: React solo dibuja cuando algo cambia (acierto, ronda).
  - Las animaciones propias van en una constante `ESTILOS` con sus `@keyframes`, dentro del mismo archivo.
  - **Pantalla horizontal:** el diseño de dos columnas (cabecera a la izquierda, escenario a la derecha con todo el alto) empieza desde 640 px de ancho en horizontal.
  - **Celular en horizontal (poco alto, ≤ 500 px):** la rejilla genérica de `index.css` (escenario a la izquierda, resto a la derecha) también empieza en 640 px (`min-width: 40rem`); la barra de arriba del juego (`cab-juego`/`main-juego` en `LessonPlayer` y `PracticeActivity`) baja a 2,75 rem y la barra inferior del estudiante (`nav-inferior`) pone ícono y nombre en una fila. Para revisar: mide cada tipo en 740×360 y 915×412.
  - **Celular en vertical (`Escenario vertical`):** la escena pasa a 4:5 (`.esc-vertical`). Hoy ningún juego lo usa (lo usaba «Dirige al robot», retirado).
    Si otro juego de cámara lo adopta, dibuja su tablero en 4×5 y pasa `vertical` a `Escenario`.
    Al probar en el iframe de 390 px, una recarga en caliente (HMR) a mitad de partida deja el estado inconsistente: recarga el iframe antes de dar por malo un comportamiento.
  - **Pantalla completa:** el área de juego va en `<div className="escenario … [--ratio:ancho/alto]">`.
    `useEscenarioLibre` (`ui/hooks/`, desde `ActivityRenderer`) mide el alto libre real (`--alto-libre`) y
    `index.css` lo usa: en pantallas horizontales el escenario va a la izquierda con todo el alto y el resto
    del juego (pregunta, opciones, botones) pasa a una columna derecha, salvo que el padre sea `.grid`.
    En celular vertical prioriza el juego (los controles de abajo pueden quedar con algo de scroll).
    Las pistas de teclado (ícono `Keyboard`) se ocultan solas en pantallas táctiles. No fijes alturas en px.
    Si el escenario es HTML (no SVG) y debe llenar el alto, agrega `escenario-lleno` (toma `aspect-ratio: --ratio`).
    Para revisar todos los juegos: arma una lección con `ejemploDeTipo` de cada tipo de `NOMBRES_TIPO` y mide
    cada uno en 1280×650, 1260×566 y 360×740 (que el escenario exista y que la página no haga scroll).

### 4. Registro (todos obligatorios salvo el último)
1. [ActivityRenderer.jsx](src/features/lesson/ActivityRenderer.jsx):
   - Agrega `'tipo': lazy(() => import('../games/Nombre.jsx'))` en `TIPOS`.
   - Agrega el nombre visible en `NOMBRES_TIPO`.
   - Si es un juego a pantalla completa, agrégalo al conjunto `JUEGOS`.
2. [formularios.jsx](src/features/admin/formularios.jsx): agrega una entrada en `TIPOS` con
   `{ nombre, ayuda, nuevo: {plantilla}, campos: [...] }`. Así el docente lo crea y edita sin JSON.
3. [ui.jsx del admin](src/features/admin/ui.jsx): agrega el emoji en `ICONO_TIPO` y el tipo en
   el grupo del selector (`'juegos'`, etc.).
4. Validación de datos: en los juegos nuevos, exporta `problemasX(actividad)` desde su `…Logica.js` (devuelve una
   lista de textos; vacía = datos buenos) y regístralo en [validadores.js](src/dominio/juegos/validadores.js)
   (`PROBLEMAS_POR_TIPO`, junto a los centinelas `// @nuevos-imports` y `// @nuevos-validadores`). Con eso lo usan
   solos `validacion.js` (antes de guardar), `scripts/validate-curriculo.mjs` (su `default:`) y `plantillas.js`.
   Los tipos antiguos siguen con su `case 'tipo':` en `validate-curriculo.mjs`.
5. *(Opcional)* Para la IA, agrega una entrada en `GENERADORES` de
   [actividades.js](src/dominio/ia/actividades.js). Si el juego usa preguntas, reutiliza `juegoPreguntas(…)`.
   Para la «Zona de juegos», agrégalo al generador `scripts/generar-juegos.mjs`.

Si los datos usan `rondas` o `preguntas`, los juegos en pareja ya los aprovechan solos (`recolectarPreguntas`).

### Atajo: juegos «de rondas» (`MarcoRondas`)
Los juegos de ejercicios generados (dinero, medidas, reloj de rondas, calendario, mapa,
inglés…) no repiten el ciclo inicio → juego → fin: usan
[MarcoRondas.jsx](src/features/games/MarcoRondas.jsx) con `<MarcoRondas juego={{ icono, titulo, reglas, generar, Ronda, evaluar, pista, explicacion, pregunta, correcta, voz?, lang? }} />`.
- Da 2 intentos por ronda, pista, explicación, puntos y racha, `FinJuego` y un diseño sin scroll
  (escenario a la izquierda y controles a la derecha; en celular vertical, uno debajo del otro).
  En pantallas anchas la tarjeta es una rejilla: el panel (marcador, pregunta y respuestas) va a la izquierda y el dibujo a la derecha; los dos miden lo mismo de alto y el dibujo ocupa todo el ancho y el alto libre.
  Las escenas HTML (sin `.mj-svg`) se agrandan con `zoom` (`useEscalaHtml`), salvo las que llevan la clase `mj-llena`: se adaptan solas con unidades `cqmin` (p. ej. la hoja de `Calendario`).
  Para una ayuda en varias líneas pasa un nodo a `ayuda` (columna: idea, lectura y operación en pastilla), no un texto largo.
  `ElReloj`, `Fracciones` y `TrazarLetras` repiten ese diseño con sus prefijos (`rl-`, `fr-`, `tz-`).
- `Ronda({ ronda, ctx })` dibuja con `EscenaJuego`, `Opciones`, `Paso`, `Comprobar`, `Marcado` y `PistaTeclado`;
  `ctx.responder(valor)` evalúa. Los estilos propios usan el prefijo `mj-`.
  Los `<style>` del juego van en `juego.estilos` o fuera de `EscenaJuego` (en un fragmento), **nunca como hijos**: al calificar, el panel cambia por el mensaje y sus hijos se desmontan, así que la escena perdía el estilo (pasó en «Armar oraciones»).
  En las `@media` escribe `and (` con espacio (sin él, la regla es inválida).
- Las escenas de solo texto usan la tarjeta `.mj-card` (llena el recuadro). Dentro de `.modo-juego` el marco `.mj-figura`
  es un contenedor de tamaño: dimensiona letras y emojis con `clamp(mín, N cqmin, máx)`, no con `rem` fijos ni `@media` de alto.
- **Pensado para niños pequeños:** lo que se toca debe verse y poder tocarse con facilidad (fichas grandes, con borde de color y sombra; no las encojas de más en pantallas bajas: `ArmarOraciones` mantiene ≥ 1,15 rem).
  Los juegos de nivel fácil/medio dan una guía (p. ej. `ronda.guia` + `ayudaCortar` en `silabasLogica.js`: «Tiene 2 sílabas: pon 1 corte»); el nivel difícil no.
  Una zona tocable dentro de un SVG (`role="button" tabIndex={0}`) debe quitar el marco de enfoque del navegador (`outline: none`) y marcar el enfoque de teclado solo con `:focus-visible` y un resaltado suave
  (ver `.sil-zona` en `SilabasPalmas.jsx`): tras un clic aparecía un borde blanco grueso.
- **Pantalla completa (todos los juegos):** `ActivityRenderer` envuelve cada juego en `.modo-juego`; con `ajustar` (vista del
  estudiante, práctica y vista previa de plantillas) lo mete además en `ui/componentes/AjusteAPantalla.jsx`, que lo reduce
  (hasta 0,7) para que quepa sin scroll. Las reglas de alto y columnas viven en `src/index.css` (`.modo-juego …`).
- La lógica común está en [rondasComun.js](src/dominio/juegos/rondasComun.js): `rondasDe`, `opcionDe`,
  `conDistractores` (respuesta + distractores únicos), `partidaAlternada`, `problemasRondas`.
- Los campos del docente que ya existen: `rondas` (3–15), `modo`, `nivel`, `pares` (`[a, b]`; pueden venir vacíos)
  y `strs`. Si el docente escribe sus propios datos, valida mínimos en `problemasX` (p. ej. «al menos 4 parejas»).
- Para registrar un tipo nuevo en todos los puntos del paso 4 de una vez, escribe un script temporal que edite
  los archivos respetando CRLF (hay centinelas `// @nuevos-tipos|nombres|juegos` en `ActivityRenderer.jsx`).

### Estilo infantil (colores para primaria)
Las plantillas se rediseñan **una por una** (a pedido del equipo) con colores llamativos para niños. Ya tienen el tema: «Separar en sílabas», «El ahorcado», «Detective de ortografía», «El reloj», «Simular tienda» (`dinero`), «Medir con regla y balanza» (`medidas`), «Figuras y simetría», «Recta numérica», «Multiplicación con arreglos», «Gráficos de barras», «Calendario» y «Fracciones»; también los juegos de acción, sensores, apps y cámara de cabeza (preguntas y tarjetas, carreras, resortera, pesca, monstruo, zona segura, francotirador, kart, beat, fútbol, espacio, sopla, radio, palmas, chat, DJ, oferta, directo, dibujo, nariz y sí/no; los de acción comparten `games/marcoInfantil.js`); y además los de rondas (oraciones, mapas, inglés y láminas: `cssRondasInfantil` de `marcoInfantil.js` en `juego.clase` + `juego.estilos`), opción múltiple, ordenar palabras, completar la letra, karaoke y pronunciación (estos dos ocupan todo el ancho también en la vista previa), cámara con manos y laberintos; el estado de todas está en `contenido/OPTIMIZACION-PLANTILLAS.md`. No cambies colores de piezas compartidas (`MarcoRondas`, `comun.jsx`) para un solo juego.
- **Dónde va:** un bloque `ESTILOS` dentro del archivo del juego, con una clase propia. En los de `MarcoRondas` se pasa `juego.clase` (se agrega a la tarjeta `.mj`), `juego.estilos` (texto CSS que se inyecta en la tarjeta; lo normal es `cssRondasInfantil(clase, PALETAS.x, { figuraClara?, opColores? })`) y, si hace falta, `juego.avance = [base, porLetra]`. Las animaciones de entrada usan `animation-fill-mode: backwards` (con `both` el botón ya no se hunde con `:active`) y no pisan las de acierto/fallo existentes. Cada juego usa su paleta (rosa, celeste, violeta, turquesa, verde, índigo, naranja) con el mismo lenguaje **moderno** (referencia: «Fracciones» y `marcoInfantil.js`): degradado pastel suave de fondo; cinta de la consigna con degradado de dos tonos fuertes (`fuerte` → `fuerte2`) y letra blanca; chips blancos con texto de color; bordes finos de 2 px; sombras **difusas** de color (`0 14px 30px -16px color`), nunca sólidas (`0 4px 0`); respuestas blancas teñidas (cada una con su color) que suben al pasar el mouse y se hunden un poco al tocarlas. **Contraste:** todo fondo con letra blanca debe dar ≥ 4,5:1 (tonos -700: `#0f766e`, `#c2410c`, `#15803d`, `#0369a1`, `#be185d`, `#4f46e5`, `#7c3aed`); correcta = degradado `#059669 → #047857`.
- **Colores:** las respuestas alternativas pueden ir cada una de un color (`nth-child`), pero las palabras de una misma oración van iguales para que se lea como frase. Correcta = verde sólido, fallada = apagada. En tema oscuro la escena/hoja se queda clara cuando lleva dibujos o fotos (monedas, billetes, figuras) para que se vean bien.
- **Trampas:** estas reglas no van en capa y ganan a Tailwind. En la vista previa (`.vista-completa .ajuste-caja > .modo-juego > .tarjeta`) otra regla deja la tarjeta transparente: sobrescribe con ese mismo selector y `!important`. Los juegos con tarjeta propia (Detective, El reloj) también necesitan `.modo-juego > .tarjeta.<clase> { height: var(--alto-juego) }` para llenar la pantalla.
- **Celular (≤ 640 px):** quita marcos (tarjeta con `padding: .5rem`, figura sin padding) para que el contenido use casi todo el ancho.
- **Sin barras de tiempo** en estos juegos (se quitó la barra «BONUS» y el bono de rapidez del Detective).
- **Barra de avance:** `AvanceAuto` (`games/comun.jsx`) dura `RITMO_AVANCE` (0,6) del tiempo que pide cada juego, con mínimo de 1,2 s; afecta a todos.

### Plantilla de plataformas («Salta y responde», `salta-responde`)
Sirve para cualquier materia y grado: usa el formato `rondas` (+ `segundos` 15–90). El niño salta, toma la ficha con la respuesta correcta (las malas quitan una vida) y llega a la puerta.
- Lógica pura en [plataformasLogica.js](src/dominio/juegos/plataformasLogica.js): física (`paso`: plataformas de un solo sentido, «coyote» y «buffer» de salto, sin salto variable para que el alcance sea fijo),
  `PLANTILLAS` de nivel (3, a veces espejadas) y `generarNivel`. `tests/plataformas.test.mjs` comprueba que cada plantilla se pueda recorrer saltando (`plataformasAlcanzables`): si agregas una, respeta `SUBIDA_MAX`.
- Componente [SaltaResponde.jsx](src/features/games/SaltaResponde.jsx): SVG de 16×12 unidades; el bucle mueve el niño directo en el DOM y lee **siempre `refs.current.nivel`** (no el nivel del cierre: al reiniciar, un cuadro con el nivel viejo quitaba vidas).
  **Celular en vertical** (`matchMedia` al empezar): mundo alto 12×16 (`MUNDO_VERTICAL`, `PLANTILLAS_VERTICALES`, escenario 3:4) y fila de botones táctiles.
  `generarNivel(n, r, evitar, vertical)` devuelve `mundo`; `paso(…, mundo)` lo usa para los límites.
  Las respuestas de hasta 4 caracteres se ven en la ficha; las largas se muestran como A–D y se leen en una lista. También se juega con teclado.

### Francotirador de respuestas (`francotirador`)
Formato `rondas`. Carteles de madera con las respuestas se deslizan por rieles (uno por cartel, nunca se tocan) y, con 3 o más opciones, el del riel de abajo puede asomar detrás de una caja en el suelo
(la caja no debe tapar otro riel). Mira con lente de aumento (`<use>` de la escena con `clipPath`) y leve vaivén; con el dedo la mira queda arriba del dedo y dispara al soltar, con el mouse apunta y clic, con teclado flechas/WASD + Espacio.
Lógica pura en `dominio/juegos/francotiradorLogica.js` (`planDianas`, `posicionDiana`, `dianaBajo`, `vaivenMira`); en celular vertical usa `MUNDO_VERTICAL` (400×560). El disparo calcula el punto con la mira **actual**
(no la del último cuadro: con el mouse la mira acaba de saltar).

## Cómo se implementa un juego en pareja

Dos estudiantes juegan en tiempo real, cada uno en su dispositivo. Hoy hay 7 juegos: cohetes,
cuerda, memoria, raya, pulsador, apuesta y territorios. Los tres últimos son para jóvenes:
`desde: 8` los muestra desde 8.º.

### Piezas
| Pieza | Archivo |
|---|---|
| Lógica pura y pruebas | [parejaLogica.js](src/dominio/pareja/parejaLogica.js) (o un archivo nuevo en `dominio/pareja/`) + `tests/pareja.test.mjs` / `tests/configPareja.test.mjs` |
| Módulo del juego | `src/features/pareja/juegos/<Nombre>.jsx` |
| Registro único | [juegos/index.js](src/features/pareja/juegos/index.js) (`JUEGOS`), que usan `Pareja.jsx` y `PanelPareja.jsx` |
| Ajustes y límites para el docente | `AJUSTES_JUEGO` y `MINIMO_PROPIAS` en [configPareja.js](src/dominio/pareja/configPareja.js) |
| Piezas de interfaz | [comunPareja.jsx](src/features/pareja/comunPareja.jsx): `FilaJugador`, `Pista`, `Opciones`, `COLOR_ROL`, `otroRol`, `useRespuestaRapida` |
| Salas | `aplicacion/salas.js`: `actualizarJugador`, `actualizarTablero` y `jugarTablero` |
| Reglas | `firestore.rules`: lista `juego in [...]` y campos del jugador |

### Contrato del módulo (`export default { … }`)
```js
export default {
  id: 'mijuego',                       // = clave en JUEGOS, AJUSTES_JUEGO y firestore.rules
  nombre: 'Mi juego', emoji: '🎯',
  descripcion: 'Una o dos frases para el estudiante.',
  gradiente: 'from-[#047857] to-[#0e7490]', // hex arbitrario: se ve bien en tema oscuro
  // Se llama al crear la sala y en cada revancha. cfg = configJuego(data, id, grado)
  //   → { cantidad, materias, preguntas (propias del grado), pares, soloPropias }
  contenido: (data, grado, cfg = {}) => ({
    preguntas: preguntasParaDuelo(data, grado, cfg.cantidad || 10, Math.random,
      { materias: cfg.materias, propias: cfg.preguntas, soloPropias: cfg.soloPropias }),
    tab: crearMiJuego(),               // solo si hay estado compartido (tablero); turno?: 'j1' | 'j2'
  }),
  enCurso: (sala, rol) => …,           // true si la partida ya empezó (reconexión: recupera el reloj)
  final(sala, rol, { forzar }) {       // null mientras sigue; forzar = «Ver resultado sin esperar»
    return { res: 'gano' | 'pierdo' | 'empate',
             filas: [{ rol, valor: '9 pts', detalle: '5 casillas' }, …],
             xp: … };                  // XP que gana ESTE jugador
  },
  Juego,                               // componente de la partida
};
```

**Props de `Juego`:** `{ sala, rol, yo, rival, codigo, listo, tInicio, setForzar, onError }`.
- `sala`:
  - `preguntas`.
  - `tabla`: el `tab` ya convertido de JSON.
  - `turno`: `'j1' | 'j2'`.
  - `rev`: cambia en cada revancha. `Juego` se monta con `key={sala.rev}`; si guardas estado
    local, reinícialo cuando cambie `rev`.
  - `j1` y `j2`: `{ nombre, ronda, aciertos, ms, pts }`.
- `listo`: es `false` durante la cuenta regresiva.
- `tInicio.current`: marca el inicio de la partida, para medir `ms`.
- `onError(texto)`: muestra un aviso, por ejemplo cuando se pierde la conexión.

### Tres formas de sincronizar (elige la del ejemplo más parecido)
| Modo | Cómo escribe | Ejemplos |
|---|---|---|
| **Cada uno a su ritmo** con las mismas preguntas | `useRespuestaRapida(...)` o `actualizarJugador(codigo, rol, { ronda, aciertos, ms, pts? })` | Cohetes, Cuerda, Apuesta |
| **Por turnos** con estado compartido | Solo actúa quien tiene `sala.turno === rol`: `actualizarTablero(codigo, nuevaTabla, siguienteTurno)`. Las transiciones son funciones puras (`crearX`, `elegirX`, `responderX`, `finX`) | Raya, Memoria, Territorios |
| **A la vez sobre un tablero** (gana el primero) | `jugarTablero(codigo, (tabla) => nuevaTabla \| null)`: una transacción que evita que ambos ganen el mismo punto | Pulsador |

### Límites (los valida Firestore: si los superas, la escritura falla)
- **Jugador:** solo `id, nombre, avatar, emoji, ronda (0–60), aciertos (≤ ronda), ms, pts (−200…200)`.
  Un campo nuevo exige cambiar `jugadorValido` en las reglas.
- **Tamaños:** `tab` < 8000 caracteres y `json` (preguntas) < 20000. `caberEnSala` recorta a
  18000; usa textos cortos.

### Pasos para un juego nuevo
1. Escribe la lógica pura y sus pruebas en `dominio/pareja/`.
2. Crea el módulo en `features/pareja/juegos/<Nombre>.jsx` siguiendo el contrato.
3. Regístralo en `features/pareja/juegos/index.js`.
4. Agrégalo a `AJUSTES_JUEGO` (`emoji, corto, tipo: 'preguntas' | 'pares', cantidad, min, max, unidad, desde?`)
   y a `MINIMO_PROPIAS` en `configPareja.js`. Con eso aparece solo en el panel del docente y en
   la pantalla «Juegos en pareja» del estudiante.
5. Agrega el id a `juego in [...]` (y los campos nuevos, si los hay) en `firestore.rules`, y despliega:
   `npx firebase-tools deploy --only firestore:rules`.
6. `tests/configPareja.test.mjs` comprueba que el id esté en los registros (pasos 3–5).
7. Juega una partida completa en dos navegadores contra el emulador, incluida la revancha.

### Reglas que ya cumplen todos
- **Origen de las preguntas:** salen de las lecciones del grado (`recolectarPreguntas`). Solo se
  toman de grados vecinos de la misma etapa (un estudiante de BGU nunca recibe preguntas de 1.º),
  y primero van las preguntas propias del docente.
- **Configuración del docente:** vive en `data.pareja` y se publica con el resto del contenido.
  El formato está en el encabezado de `configPareja.js`.

## Juegos con cámara y micrófono

- **Cámara (`features/camara/`):** globos, cuenta con tus dedos, clasifica con pinza, test de visión, ordena la secuencia con pinza (`camara-secuencia`), apunta con la nariz (`camara-cabeza`, antes «Responde con la cabeza»), sí o no con la cabeza
  (`camara-sino`) y, para el proyector, la escalada (`camara-escalada`) y «Dispara la respuesta» (`camara-baldosas`; ver «Para el proyector»).
  - «Sí o no con la cabeza» (`SiNoCabeza.jsx`, `sinoLogica.js`): usa `useCara`; asentir (oscilación vertical de la nariz respecto de los ojos) = verdadero,
    negar (oscilación horizontal) = falso; pide 3 cambios de dirección amplios (dos cabeceos completos) en una ventana de 2 s y quietud entre respuestas. Formato `afirmaciones`.
  - **Pantalla completa en celular vertical:** los juegos de rostro (nariz y sí/no) llevan `esc-llena` en su `.escenario`: en vertical
    ocupa todo el alto libre (no 4:3) y el video se recorta con `object-cover`. Un punto dibujado sobre la cara debe pasar por
    `camara/coordenadas.js` (`puntoEnPantalla`: espejo + recorte). «Cofre de las palmas» crece en vertical con un viewBox más alto y
    «Dibuja la figura» junta herramientas y grosores en una fila (en celular oculta la ayuda) para agrandar la hoja.
  - Con Tailwind 4, `-translate-x-1/2` usa la propiedad CSS `translate`: una animación propia con `translate:` lo pisa (las burbujas se salían);
    incluye el `-50% -50%` en los `@keyframes` o anima con `transform`.
  - «Apunta con la nariz» (`CabezaResponde.jsx`) no usa manos: `camara/useCara.js` corre MediaPipe `FaceDetector`
    (BlazeFace, ~230 KB, en el hilo principal) y `dominio/juegos/cabezaLogica.js` calcula el giro con la nariz respecto
    de los ojos (calibra el frente, histéresis, sostener 650 ms y volver al centro). Un puntero amarillo sigue la nariz en el video y lanza un rayo hacia el lado al que apunta. `ModoCamara` recibe `precargar`.
  - En la partida no narres la posición ni repitas el texto de la opción donde está el jugador («Carril del medio «Rojo»», «Emisora: …»): adelanta la respuesta y sobra.
  - En una caja con efecto (`key` que cambia para reanimar) y `Chispas` como hermano, usa claves distintas
    (`caja-…` / `chispa-…`): con la misma clave React deja copias viejas de la caja.
  - Usan **MediaPipe `HandLandmarker`** (`@mediapipe/tasks-vision`) en el navegador (WebAssembly, GPU y, si no hay, CPU),
    unas 15 veces por segundo; el video nunca sale del dispositivo. Los archivos se preparan en `public/mediapipe/`
    con `scripts/setup-mediapipe.mjs` (corre solo antes de `dev` y `build`); si faltan, se piden al CDN.
  - `signs/useHandTracking.js` abre la cámara (`getUserMedia`) y entrega los 21 puntos de cada mano.
  - `camara/Escenario.jsx` los convierte en **un cursor único** `{ visible, x, y, pinch, dedos }` (más `sx`/`sy` suavizados y
    `dwell` para el anillo de espera). El índice (punto 8) da la posición, espejada y recortada al 70 % central;
    la pinza es pulgar–índice sobre el largo de la palma, con histéresis (cierra < 0,32, abre > 0,5); los dedos salen de
    `dominio/senas/handShape.js`. El mouse y el dedo en pantalla alimentan el mismo cursor: **todo juego con cámara
    debe poder jugarse sin ella** (`ModoCamara` ofrece «Jugar tocando la pantalla»).
  - Cada juego lee `cursorRef.current` en su propio `requestAnimationFrame`. Para un toque (sin cámara) usa `c.x`/`c.y`
    en el cuadro de la pinza: `sx`/`sy` van un cuadro atrasados.
  - Puntos y rapidez: `dominio/camara/puntuacion.js` (`puntosAcierto`, `rapidezDe`, `aciertosNetos`). 3 vidas.
  - La lógica geométrica va en `dominio/juegos/` con pruebas (laberinto, posiciones de casilleros, etc.).
  - La cámara necesita **HTTPS o localhost** (`npm run dev:movil`).
  - **Pantalla completa:** `Escenario` envuelve el 4:3 en `.esc-camara > .esc-area`. Dentro de `.modo-juego`, la tarjeta que
    tiene `.esc-camara` (o `.cd-numeros`, los números del modo táctil de «Cuenta con tus dedos») mide el alto de la pantalla; el
    escenario toma el resto (`min(100cqw, 133cqh)`, siempre 4:3) y es un contenedor: las tarjetas y textos de adentro se
    dimensionan con `cqw`, no con `rem` fijos. Desde 900 px en horizontal la cabecera pasa a una columna a la izquierda
    (desde 1280 px con una columna espejo que centra el escenario). Para un juego nuevo: `Escenario` debe ser hijo directo de la
    tarjeta, sin alto ni `max-w` propios, y el texto de estado de abajo con alto constante (`min-h-7`) para que el escenario no
    cambie de tamaño al aparecer un aviso.
  - **Escena ancha (`esc-ancha`):** pinza (clasificar, secuencia), escalada y «Dispara la respuesta» llevan `esc-ancha` en el `.escenario`: en horizontal llena todo el ancho y alto libres (hasta 2:1), sin la columna espejo.
    Por eso sus medidas internas usan `var(--u)` (= `min(1cqw, 1.333cqh)`, definido en `.escenario` en `index.css`) en lugar de `cqw`: en 4:3 es lo mismo y no se infla si la escena es más ancha.
    El texto de las respuestas también se achica según su largo.
  - Cabecera: `Marcador` + consigna (`Marcador` acepta hijos: controles y contadores van en su fila, a la izquierda). No repitas la instrucción en una etiqueta; el «cómo se juega» va en el texto de ayuda de
    abajo. «Cambiar modo» es `BotonCambiarModo` (pide un segundo toque para no salir por accidente).
- **Para el proyector, con la mano abierta y el puño:** `camara-escalada` («Escalada del conocimiento», `EscaladaConocimiento.jsx`) y `camara-baldosas` («Dispara la respuesta», `BaldosasGigantes.jsx`: el id y los archivos conservan el nombre antiguo «baldosas»;
  `equipos: 1 | 2` = un jugador con vidas o dos equipos por turnos) comparten el gesto de elegir de `dominio/camara/eleccionMano.js`: se pasa la mano abierta sobre una respuesta (≥ 250 ms sobre la misma, `ABIERTA_MIN_MS`; se resalta con «¡Dispara!»)
  y se cierra el puño. En «Dispara la respuesta» la mano abierta es la mira (🎯) y el puño dispara: sale un proyectil hasta la diana (`DISPARO_MS`) y la respuesta se aplica al impactar; abajo hay un lanzador (flecha) que gira hacia la mira (`ORIGEN_Y`, `ANGULO_MAX`) y de él sale la flecha disparada (`disparar` → `responder`).
  `avanzarPuno` no elige con un puño sin haber abierto antes, ni con un puño de un solo cuadro; cerrar la mano pasa por gestos intermedios, por eso hay `GRACIA_MS`. La posición es el centro de la palma (`posicionMano`), no la punta del índice, que se mueve al cerrar.
  Usan `useHandTracking` con 1 mano pero NO `Escenario` (dibujan su propia escena dentro de `.esc-camara > .esc-area`; la tarjeta debe ser hija directa de `.modo-juego`). El aviso de error de cámara compartido es `camara/ErrorCamara.jsx`.
  Reglas puras en `escaladaLogica.js` y `baldosasLogica.js` (partida, turnos y ganador) con `tests/eleccionMano.test.mjs`, `tests/escalada.test.mjs` y `tests/baldosas.test.mjs`.
  **Celular en vertical** (ambos juegos, `matchMedia` al empezar): la escena llena la pantalla y no hay cabecera de texto (marcador, pregunta y aviso van dentro); las respuestas se apilan en filas y la mano elige por su altura (`FILAS`). El video de la cámara se ve nítido, con degradados para leer los textos.
  Sin cámara se toca la respuesta o se usan las teclas 1–4. Para probar en el navegador sin cámara real: modo táctil.
  No hay seguimiento de cuerpo entero: se probó con `PoseLandmarker` (modelo de ~6 MB, worker aparte) y se retiró porque el gesto de la mano es más claro para niños. Si se quisiera volver, hay que agregar un worker y el modelo en `scripts/setup-mediapipe.mjs`.
- **Dibujo:** «Dibuja la figura», `games/DibujaFigura.jsx` (`dibuja-figura`, sobre `MarcoRondas`): hoja blanca con lápiz, bote de pintura (`rellenar`), borrador, deshacer,
  15 colores + «Más colores» (`input type=color`) y 3 grosores. `dibujoLogica.js` reconoce figuras sin IA (cierre, vértices, curvatura, lados y ángulos) usando solo los trazos del lápiz;
  modos dibujar, completar el lado que falta, mixto y libre (consignas del docente, sin calificar, «Guardar dibujo» en PNG). La portada siempre
  ofrece «Dibujo libre» (`InicioJuego` acepta `extra`; `MarcoRondas` acepta `juego.extraInicio`, `empezar` y `sinIntentos`).
- **Plantillas de verdadero o falso:** `ejemploDeTipo` rellena `afirmaciones` con afirmaciones reales del contenido (para «Ver» de `camara-sino`).
- **Palmas:** `games/CofrePalmas.jsx` (`ritmo-palmas`): `palmasLogica.js` detecta golpes por subida brusca de energía que se apaga en < 140 ms, sin tono
  (`periodicidad` de `soplido.js`) y agudos (`frecuenciaDe` ≥ 1 kHz: un golpe en la mesa o «¡pa!» son graves): la voz y los ruidos largos no cuentan. Refractario 150 ms; ignora el micrófono mientras el juego habla o toca. Modos: una palma por sílaba (`silabasLogica.js`) o repetir un ritmo (intervalos con 35 % de tolerancia).
- **Voz (órdenes habladas):** `games/VozLaberinto.jsx` (`voz-laberinto`, «Laberinto de voz»): el estudiante guía a un personaje animado (ratón, gatito, perrito o conejito; `personaje`) por un laberinto diciendo **solo** las palabras de los botones:
  «izquierda», «derecha», «arriba» y «abajo» (sin sinónimos: `ordenesDe` ignora todo lo demás). Son **desde la vista del jugador** (como se ve la pantalla), no desde la del personaje —para niños es menos confuso—: avanza una casilla hacia ese lado si no hay pared (si hay, es un choque). `VIDAS_VOZ` = 5 por laberinto: las quitan los choques **y** las respuestas mal.
  Usa `ui/hooks/useSpeechRecognition.js` (continuo, `es-EC`) y no usa la cámara. **Para que fluya, reacciona al texto provisional** (`textoParcial`) sin esperar a que termine la frase: `adelantadas` cuenta las órdenes ya ejecutadas y al llegar el texto final solo se agregan las que faltan.
  Dificultad = tamaño (`NIVELES_VOZ`: fácil 5×4, medio 7×5, difícil 9×7, experto 11×8); el modal «Usar esta plantilla» de `PanelPlantillas.jsx` muestra un selector «Dificultad» para cualquier plantilla con campo `nivel`.
  Pantalla completa como «Dispara la respuesta» (`.esc-camara > .esc-area > .escenario`, `matchMedia` al empezar): en celular vertical los laberintos son más altos que anchos (`armarPartida(…, vertical)`) y marcador, mensajes, micrófono y palabras van dentro de la escena (columna flex: el laberinto toma lo que sobra); en pantallas anchas van en la columna izquierda.
  Las palabras son una **cruceta** (`BOTONES` con `celda`: arriba y abajo al centro, izquierda y derecha a los lados) con el micrófono y la «Pista» en una columna al costado; lo que va entendiendo la voz se muestra en la línea de estado.
  **Celular horizontal:** la tarjeta mide `100dvh − 7,5 rem` (regla común de los juegos a pantalla completa), así que la escena queda baja (~220 px en 360 px de alto): la cruceta y el estado se compactan con `[@media(max-height:520px)]:` y el cuadro de pregunta usa `@container (max-height: 340px)` (sin título, letra menor y respuestas en 2 columnas). Comprueba que `tarjeta.scrollHeight` ≤ su alto.
  **Llaves y puerta:** la meta es una puerta 🚪 que solo abre con todas las llaves 🔑 (`llaves` 0–5 por laberinto; con 0 ya está abierta). Al pisar una llave el juego se pausa y sale un cuadro de pregunta dentro de la escena (`.absolute inset-0` en `.escenario`): acertar la recoge, fallar quita una vida y deja probar otra respuesta. Las preguntas son solo las del docente (`preguntas`, formato `OPC`): hacen falta laberintos × llaves (máx. 5 laberintos); `repartirPreguntas` no las repite mientras alcancen y `problemasVozLaberinto` avisa cuántas faltan. Ya no hay operaciones automáticas. Se responden tocando o **por voz** con el estilo que elige el docente (`respuestas`: `numeros` «1, 2», `letras` «A, B», `opcion` «opción 1»; `respuestaDeVoz`). El personaje puede ser una imagen propia (`personajeImagen`, data URL reducida a 128 px por el campo `imagen` de `formularios.jsx`); `colocarLlaves` solo usa casillas alcanzables sin cruzar la puerta (y fuera del camino directo si se puede) y `recorridoOptimo` calcula las órdenes mínimas pasando por todas las llaves.
  Reglas puras en `dominio/juegos/vozLaberintoLogica.js` (`ordenesDe`, `aplicarOrden`, `siguienteOrden` = la pista, `PERSONAJES`) con `tests/vozLaberinto.test.mjs`; reutiliza de `robotLaberintoLogica.js` (del juego retirado «Dirige al robot») `generarLaberinto`, `camino`, `preguntasPropias`, `preguntasDePuertas` y `OPERACIONES`; el resto de ese archivo y su prueba quedaron sin uso en el juego. Sin micrófono o sin soporte (Firefox) se juega tocando las palabras o con flechas.
  Para probarlo sin voz real: sustituye `window.SpeechRecognition` **y** `webkitSpeechRecognition` antes de cargar el módulo (Chrome usa la primera) y llama a su `onresult` (con `isFinal` falso para el texto provisional).
- **Laberinto de portales** (`camara-portales`, `LaberintoPortales.jsx`, lógica en `dominio/juegos/portalesLogica.js`, prueba `tests/portales.test.mjs`): la mano frente a la cámara (cursor de `Escenario`) guía a un personaje por un laberinto: **solo camina con el puño cerrado** (`cursor.puno`, de `gestoMano`; `PUNO_MIN_MS` sostenido y `PUNO_GRACIA_MS` de tolerancia) y con la mano abierta se queda quieto; da un paso cada `PASO_MS` hacia la mano (`ordenHacia`, que respeta las paredes; no hay choques). Llaves con pregunta (se elige dejando el dedo `DWELL_MS` sobre la respuesta o con pinza; `preguntas` = laberintos × llaves, igual que «Laberinto de voz») y puerta que abre con todas. **Portales** 🌀 por parejas (`portales` 0–3 por laberinto, `colocarPortales`): al pisar uno se aparece en el otro (`pasoConPortales`), lejos por el laberinto. Para no confundir a los niños, al salir se muestran flechas amarillas en los lados abiertos (`salidasDe`) y el personaje no camina hasta pasar `PORTAL_ESPERA_MS` y abrir la mano (o soltar), así no se va solo hacia donde quedó la mano. Reutiliza de `vozLaberintoLogica.js` el personaje (emoji o `personajeImagen`), `colocarLlaves`, `repartirPreguntas` y `aplicarOrden`. La escena es `Escenario` (4:3, o `vertical` 4:5 con el laberinto girado); el marcador va dentro y el botón «Cambiar modo» detiene `onPointerDown` para no activar el cursor. Sin cámara camina mientras se mantiene presionado y se arrastra (mouse o dedo en pantalla), y también con las flechas y 1–4.
- **Micrófono:** `games/SoplaAvanza.jsx` (Web Audio, `AnalyserNode` sin conectar a los altavoces); su lógica pura está en
  `dominio/juegos/soplido.js`. La voz no empuja el barco: `periodicidad` (autocorrelación, la voz tiene tono y el soplido es ruido) ≥ 0,5 anula la fuerza mientras se habla y 400 ms después. Sin micrófono ofrece un botón.
- Las pruebas con cámara real no se pueden automatizar: en Edge solo se prueban con el mouse y el teclado.

## App del estudiante (`features/home/`, `features/lesson/`, `ui/layout/AppShell.jsx`)

- **Menú lateral (`Riel`, escritorio ≥ 1024 px):** en el estudiante arranca abierto con los nombres visibles si la ventana mide ≥ 1280 px
  (`fijo`); un botón «Plegar menú» / «Mantener abierto» lo cambia y se recuerda en `aa:riel-fijo`. El panel del docente no usa `fijo`
  (sigue desplegándose solo al pasar el mouse). En `SubjectPage` la ruta «‹ Asignaturas › Nombre» reemplaza al botón grande de volver.
- **Inicio (`Home.jsx`):** la tarjeta «Continuar» muestra la meta diaria (`META_DIARIA_XP`, `xpDelDia`) y, si hay racha en riesgo
  (`rachaEnRiesgo`: jugó ayer y hoy aún no), el aviso «¡Juega hoy para no perder tus N días seguidos!». Esas reglas puras están en
  `dominio/progreso/gamificacion.js` con prueba en `tests/progreso.test.mjs`.
- **Lecciones de una asignatura (`SubjectPage.jsx`):** mismo recorrido en tarjetas que «Crear juegos» del docente: rejilla de **unidades** (portada `ui/componentes/PortadaUnidad.jsx`, compartida con el panel; avance «N de M temas» y barra) → al tocar una, sus **temas** (`?unidad=<id>`; con una sola unidad se muestran directo). Cada tema es una tarjeta con portada, sello (✓ hecho con estrellas, candado o «Aquí vas» con el borde de color), juegos, XP y botón «Empezar» / «Jugar de nuevo»; uno bloqueado dice «Primero termina «X»» con enlace. Arriba no hay banner: una sola barra blanca como la de «Crear juegos» (volver, ícono, ruta pequeña, título con avance «N/M», pestañas Temas/Recursos en un control segmentado y «Continuar»/«Empezar»; en celular las pestañas y el botón bajan a una segunda fila). La pestaña «Recursos» también va en tarjetas. El color de cabecera y portadas sale de `degradadoDeColor` (`dominio/comun/colores.js`): gira el tono (cálidos hacia el coral, fríos hacia el violeta) en lugar de oscurecerlo, porque el ámbar oscurecido se veía café.
- **Botón «atrás» del celular:** `ui/componentes/GuardiaSalida.jsx` (montado en `App.jsx`) marca la primera entrada del historial;
  «atrás» retrocede pantallas y, cuando saldría de la app, pregunta «¿Quieres salir de la app?» (Cancelar / Salir). Al entrar al panel
  desde el inicio de sesión se navega con `replace`, para que «atrás» no vuelva al login.
- **Reproductor (`LessonPlayer.jsx`):** el avance se guarda al terminar cada actividad en `aa:avance:<perfilId>:<leccionId>`
  (`{ indice, resultados }`) y se borra al completar la lección. Al volver aparece un aviso flotante «Seguimos donde te quedaste» (se oculta
  solo; es `fixed` para no cambiar el alto de los juegos a pantalla completa) con «Empezar de nuevo». La «X» sale directo si `indice === 0`;
  si no, pide confirmación aclarando que el avance se guarda.
- **Barra superior (`AppShell`):** el logo solo se ve en tablet (`sm`–`lg`): en escritorio ya está en el menú lateral (`Riel`). La barra va en una franja sticky de alto fijo con el fondo de la app (el contenido no se ve cortado al bajar). En celular y tablet
  se encoge de forma continua mientras se desplaza (una píldora de íconos; el buscador queda como una lupa) y luego desaparece, como las historias de WhatsApp: `useBarraAlDesplazar` escribe `--p`/`--q` (de `dominio/comun/desplazamiento.js`) y `index.css` (`.barra-movil`) anima con ellos.
- **Tema claro y oscuro:** usa las variables (`text-tinta`, `text-suave`, `border-borde`, `bg-superficie`, `bg-slate-100`…) y no colores
  fijos en `style` (`#eef0f4`): el modo oscuro invierte la paleta de Tailwind y no toca los hex. Revisa siempre ambos temas.

## Panel del docente (`#/admin`, `features/admin/`)

- **Usuarios:** docentes sin conocimientos técnicos. Lenguaje simple, sin ids ni jerga, y pasos
  numerados. Interfaz limpia: botones con texto antes que iconos sueltos, listas en tabla y edición en panel lateral. Las opciones avanzadas van plegadas en `<details>` («Más ajustes», «Más opciones»).
- **Archivos:**
  - `Admin.jsx`: sesión, borrador con deshacer y rehacer, publicar y secciones (`SECCIONES`, con `grupo` para el menú).
  - `MarcoAdmin.jsx` (estilo «suite», el mismo de la app del estudiante): menú lateral (`ui/layout/Riel.jsx`): abierto por defecto con ≥ 1280 px (botón «Plegar menú», preferencia compartida `aa:riel-fijo`); plegado mide 64 px y se despliega sobre el contenido al pasar el mouse (o con Tab). Un área de `GRUPOS` con varias secciones (Contenido, Organización) es solo una etiqueta (`seccion: true`) y cada sección es una fila con el `Icono` de `SECCIONES`; las áreas con una sola sección (Inicio) son una fila. El pie trae «Ver como estudiante» y el nombre y rol. Al agregar una sección, dale `Icono`. No hay columna secundaria: el contenido va en una tarjeta a todo el ancho, con título fijo. En celulares: ☰ con todo el menú y pestañas de las secciones del área.
  - `PanelResumen.jsx`: pantalla inicial: franja de estado (errores / sin guardar / guardado), cifras con ícono (`dominio/contenido/resumen.js`), contenido por grado agrupado por etapa (`etapaDe`) con barras, y «¿Qué quieres hacer?» con accesos rápidos.
  - `PanelPlantillas.jsx`: catálogo de los tipos de `TIPOS` (la barra de «Ver», `VistaPlantilla`, lleva el logo de Prolipa grande: 48 px en pantallas anchas y 40 px en celular). Cada tarjeta lleva el emoji de `ICONO_TIPO` (`ui.jsx`) y el color de su categoría (`tono`); un tipo nuevo necesita su emoji ahí. «Ver» (`VistaPlantilla`) juega un ejemplo real
    (`ejemploDeTipo`) y «Usar» lo agrega a una lección existente o nueva (`agregarActividad`, `crearLeccionCon`).
    `VistaPlantilla` también se abre desde «+ Agregar actividad».
    **Categorías:** `CATEGORIAS` en `ui.jsx` (9, **por forma de jugar**, no por materia: preguntas y tarjetas, ejercicios con rondas, explorar y ubicar,
    lectura/voz, acción, tipo app, sensores, cámara y robot), cada tipo en **una sola**; las usan este catálogo y `SelectorActividad`. Un tipo nuevo
    debe agregarse a una categoría (si no, cae en «Otros»). Se muestran en una fila con desplazamiento horizontal y la lista va **paginada** (`POR_PAGINA` = 12, `paginar`
    de `dominio/comun/utilidades.js`): números en escritorio y «Página N de M» en celular; al buscar o cambiar de categoría vuelve a la página 1.
  - `PanelGrados` y `PanelMaterias`: tabla (cada fila lleva un ícono de lápiz «Editar» al final; toda la fila también abre el panel) + `PanelEdicion` (panel lateral de `compartido.jsx`, con `Estado`,
    `Interruptor` e `InterruptorVisible`). Cada sección administra solo lo suyo: ocultar una asignatura en un
    grado se hace desde el panel del grado (`materiasOcultas`).
  - `PanelPareja`: tabla (cada juego con su emoji y degradado `gradiente`) con un botón «Ver» y un interruptor por juego. «Ver» abre `VistaPareja.jsx`: el juego real jugable en una sala en memoria
    (`adaptadores/local/salasPrueba.js`, códigos `PRUEBA-…`; `aplicacion/salas.js` desvía `actualizarJugador`/`actualizarTablero`/`jugarTablero` a ella según el código), sin Firebase ni segundo
    dispositivo; en los juegos por turnos el docente controla a los dos jugadores. Un juego nuevo funciona ahí sin cambios si usa esas tres funciones; al tocar uno, su configuración (activo, grados, asignaturas y «Más ajustes») se abre a todo el ancho.
    A la derecha, «Tus preguntas» (o «Tus parejas de cartas») por grado, con «Usar solo mis preguntas»; se guardan en `data.pareja` y aparecen primero en las partidas.
  - El menú del perfil (encabezado de `MarcoAdmin`) tiene «Ver como estudiante», «Modo nocturno» y «Cerrar sesión», y además «Descargar una copia» / «Cargar una copia»
    (sección «Copia de seguridad»). El título del encabezado es el nombre de la vista actual y, en escritorio, debajo va el área. Para el docente, publicar se llama **«Guardar»** (botón «Guardar» / «Guardado», aviso «Sin guardar»
    en el encabezado y «Descartar» junto al botón); no hay banner de borrador que tape el contenido. Las actividades se editan solo con formularios
    (el JSON queda únicamente para tipos sin formulario).
  - **Inicio de sesión único:** todos entran por la pantalla de inicio de la app (`EntrarCuenta.jsx`,
    «Usuario o correo»). Un correo entra con Firebase y va a `#/admin` (con «Olvidé mi contraseña»); un
    usuario Prolipa de docente o admin guarda `aa:sesion-panel` y va a `#/admin` (no crea perfil de
    estudiante); un estudiante entra a la app. `Admin.jsx` sin sesión redirige a `/`. `Login.jsx` ya no se
    muestra como pantalla; de ahí solo se usa `FormularioProlipa` (dentro de «Mis cursos»).
  - `compartido.jsx`: contexto `Acciones` (`pedir`, `vista`, `ir`), estilos `btn`/`inp`, `Campo`, visibilidad.
  - **«Crear juegos»** (`PanelContenido`, antes «Lecciones y actividades»): el docente crea los juegos de cada grado. Al abrirla sale un aviso con el orden de trabajo (grado y asignatura → unidad → lecciones);
    **no hay guía de pasos fija** (se probó y se quitó). **Vocabulario del docente:** «tema» (= lección), «juego o actividad» (= actividad); «unidad» es opcional (se crea sola). Botón principal «Nuevo tema» (`NuevaLeccion`);
    «Probar como estudiante» abre la vista previa. No vuelvas a poner «lección» ni «XP» en la interfaz (se dice «puntos»). Cada juego del tema es una tarjeta con su emoji (`ICONO_TIPO`) y los botones visibles «Editar» y «Probar»;
    el tema y la unidad explican en una línea qué son.
  - `PanelContenido` (el editor de lección no cambia la asignatura: se fija con el filtro) y `PanelIA`. Los respaldos se siguen creando al guardar,
    pero ya no hay pantalla de «Versiones anteriores».
  - `ui.jsx` → `SelectorActividad`: abre en «Más usadas» (`MAS_USADAS`, compartida con `NuevaLeccion`), pestañas con conteo,
    tarjetas compactas y una barra inferior con «Ver cómo se juega» y «Agregar» (doble clic agrega).
  - `formularios.jsx`: `TIPOS` y `Campos`, el editor genérico por campos.
    Los campos de texto con «(opcional…)» en la etiqueta se pliegan como «+ Explicación»; las opciones se marcan con el botón «Correcta».
  - `NuevaLeccion.jsx` («Nuevo tema»): crear en un paso (nombre + primer juego, con la descripción del juego elegido). Si la asignatura no tiene unidad en el grado, se crea sola (`crearLeccionCon`).
  - En la app del estudiante, las lecciones de una asignatura se muestran como «Temas» (pestañas Temas / Recursos).
  - `ui.jsx`: `Confirmar`, `EmojiInput` y `SelectorActividad`.
- **Antes de publicar:** se ejecuta `validarCurriculo` (`dominio/contenido/validacion.js`).
  Cada problema trae `donde` para saltar a corregirlo.
- **Seguridad:**
  - Publica quien tiene el documento `admins/<uid>` o un docente con cuenta Prolipa (reclamo `prolipa`); se vuelve a comprobar en el servidor antes de escribir.
  - La escritura es atómica (`writeBatch`).
  - Antes de publicar se guarda un respaldo en `respaldos/` (máximo 5). Si el respaldo falla, no se publica.
  - La sesión se cierra tras 30 minutos sin actividad.
- **Modo local:** sin Firebase, el panel solo se abre en dev, en `localhost` o con `VITE_ADMIN_LOCAL=true`.

## Firebase

- **Colecciones:** `contenido`, `respaldos`, `ajustes` (p. ej. `ia`), `salas` y `admins`.
  - `firestore.rules` valida la forma de cada documento (p. ej. `pts` es un entero en [-200, 200]).
- **Emulador para pruebas:** `npx firebase-tools emulators:start --only firestore --project demo-prolipa`.
  Para usarlo, agrega `"emuladorFirestore": "127.0.0.1:8080"` a la configuración servida
  (`adaptadores/firebase/cliente.js` llama a `connectFirestoreEmulator`).
- **No** leas ni escribas los datos de producción con el token de la CLI.

## Base MariaDB (cuentas y banco Prolipa)

- **Base:** `innovacion_prolipa` (MariaDB 10.6, remota). Esquema normalizado en `basedatos/esquema.sql`
  (lo **borra y recrea todo**). Contenido tomado de la base local de Laragon `local_prolipa`
  (libros → temas → preguntas → opciones, juegos) + usuarios **provisionales de prueba** (bcrypt).
  - Cambios sobre la base existente: archivos idempotentes en `basedatos/migraciones/*.sql`, aplicados con
    `node scripts/bd-migrar.mjs` (no borra nada). Agrega cada tabla nueva también a `esquema.sql`.
- **Credenciales:** solo en `.env.local` (ignorado por git) y en las variables de Vercel:
  `BD_HOST, BD_PUERTO, BD_USUARIO, BD_CLAVE, BD_NOMBRE, SESION_SECRETO`, `FIREBASE_CUENTA_SERVICIO`
  (JSON de la cuenta de servicio de Firebase, en una línea o en base64), `AZURE_VOZ_CLAVE` y `AZURE_VOZ_REGION` (voz natural) (+ `ORIGEN_*` para el script).
- **API** (`servidor/` + `api/*.js`): el mismo código corre como funciones de Vercel y como middleware
  de Vite en `npm run dev`/`preview` (`servidor/vite.js`). Rutas: `salud`, `sesion`, `voz` (ver *Voz natural*), `progreso`
  (GET/PUT, 409 si el servidor tiene uno más reciente), `mi-curso`, `cursos` (GET/PUT), `panel-firebase` (POST),
  `banco`, `banco-materias`.
  Mapa de `servidor/`: `rutas.js` (enrutador común), `bd.js` (MariaDB), `token.js` (sesión), `limite.js`, `firebase.js` (token personalizado), `nodo.js` (adaptador de Vercel) y `vite.js` (middleware de desarrollo).
  Límite de intentos (`servidor/limite.js`, tabla `intentos_acceso`): 5 fallos por usuario o 20 por IP
  en 15 min → 429 durante 15 min.
- **App:** puerto `puertos/cuentas.js` → `adaptadores/api/servidorApi.js` → `aplicacion/cuentas.js`.
  «Entrar con mi cuenta Prolipa» (`EntrarCuenta.jsx`) crea un perfil local con `cuenta`; el token va en
  `aa:token:<perfilId>` y el progreso se sube con debounce (`ProgressContext`). Solo se entra con cuenta
  (sin «Crea tu perfil»); el grado de un estudiante lo asigna su curso (`gradoEditable`, `gradoAlEntrar`).
  El banco de preguntas de la base NO se muestra en la app (solo los temas creados en el panel); la API
  `banco`/`banco-materias` sigue disponible.
- **«Mis cursos» (asignaturas por curso):** tabla `curso_materias` (`materia_id` = id de la app, sin FK).
  - Panel: el docente entra en `#/admin` con «Soy docente» (cuenta Prolipa, `entrarPanel`, sesión en
    `aa:sesion-panel`). **El docente es administrador:** `abrirPanelCompleto` pide `POST /api/panel-firebase`,
    que firma (`servidor/firebase.js`, RS256 sin dependencias) un token personalizado de Firebase con uid
    `prolipa-<id>` y el reclamo `prolipa` = rol; el cliente entra con `signInWithCustomToken` y
    `firestore.rules` (`esAdmin()`) acepta ese reclamo. Al abrir el panel se revisa en la base que la cuenta
    siga activa y sea de docente (`cursosDocente`); si no, se cierra la sesión.
  - Sin `FIREBASE_CUENTA_SERVICIO` (503) el docente queda en la fase `'docente'`: solo `PanelCursos.jsx`.
    El admin con correo también tiene la sección «Mis cursos» (pide la cuenta Prolipa ahí mismo). Las
    asignaturas se guardan al momento con `PUT /api/cursos`, no con «Guardar».
  - Alcance (servidor, rol leído de la base): docente = sus cursos (`curso_usuarios`); admin = los de su
    institución. Estudiantes → 403.
  - Estudiante: `sesion` y `GET /api/mi-curso` devuelven `materias` (null = el docente no eligió → ve todas).
    Se guarda en `perfil.materiasCurso` y `CurriculoDelCurso` (`App.jsx`) aplica `soloMateriasDelCurso`
    solo en el grado del curso. Docentes y vista previa (borrador) ven todo.
- **Datos de prueba:** `node scripts/bd-datos-prueba.mjs` (idempotente). Usuarios `est.g4`, `est.g8`,
  `docente.prueba`, `admin.prueba`… con clave `Prueba2026`. No copiar la tabla `usuario` de `local_prolipa`.

## Puntaje y reportes del docente

- **Diseño de «Crear juegos»:** a la izquierda, cada unidad es una tarjeta con sus temas (ícono, nombre y cantidad de juegos); a la derecha, el encabezado del tema (camino asignatura · unidad, «Probar como estudiante» como único botón azul), el recuadro de datos del tema y la lista de juegos. Cada juego abierto tiene tres pestañas: **Contenido**, **Nota** (puntaje máximo) y **Horario**. Vocabulario para no confundir: el tema da «experiencia» y monedas (`xp` y `monedas`, premio de juego); el juego tiene «nota máxima» (`puntajeMax`). No los llames los dos «puntos».
- **Puntaje máximo por juego:** cada actividad lleva `puntajeMax` (1–10, sin dato = 10; lo pone el docente en «Crear juegos» y en «Usar plantilla»: `PuntajeActividad.jsx`). El estudiante gana `aciertos/total × puntajeMax`. Reglas puras en `dominio/progreso/puntaje.js` (`puntajeMaxDe`, `puntajeObtenido`, `armarIntento`, `reporteACsv`) con `tests/puntaje.test.mjs`; `validacion.js` rechaza valores fuera de 1–10.
- **Reporte:** al terminar una actividad, `features/lesson/useReporteIntento.js` (usado por `LessonPlayer` y `PracticeActivity`) arma el intento con hora de inicio/fin y lo manda con `aplicacion/reportes.js` a `POST /api/reportes`. Solo cuentas Prolipa; sin conexión queda en la cola `aa:cola-reportes` y se reintenta (el servidor ignora repeticiones por `id_cliente`). Tabla `reportes_juego` (migración `002`). El servidor recorta el puntaje al máximo (`servidor/reportes.js`).
- **Panel:** sección «Reportes» (`PanelReportes.jsx`, `GET /api/reportes` con filtros curso, materia, desde y hasta; el alcance es el de «Mis cursos»). Descarga CSV con `;` para Excel. Solo aparecen estudiantes que están en un curso (`curso_usuarios`).

## Voz natural (Azure, generada una vez)

- **Qué es:** la app habla con la voz neuronal «Andrea» (`es-EC-AndreaNeural`; inglés: `en-US-JennyNeural`) en lugar de la voz robótica del navegador. Cada texto se genera **una sola vez** para todos y se guarda; después suena al instante y sin internet. Si no hay audio (sin clave, sin conexión, sin sesión, idioma sin voz o tarda más de 2,5 s) habla la voz del navegador, como antes.
- **Piezas:** reglas puras `dominio/voz/vozNatural.js` (clave = `voz|tono|texto limpio`, su SHA-256 es el nombre del audio; SSML; marcas para resaltar palabras) · servidor `servidor/voz.js` (Azure REST, sin SDK) y la ruta `/api/voz` en `rutas.js` (GET `?h=huella` sin sesión; POST `{ texto, lang, tono }` con sesión Prolipa genera y guarda en la tabla `voz_audios`, migración `003`) · puerto `puertos/voz.js` → `adaptadores/api/vozApi.js` (Cache Storage `aa-voz-v1`) → `aplicacion/voz.js` → `ui/hooks/useSpeechSynthesis.js`.
- **El hook** pone todo en una sola cola (natural o navegador), mantiene `onPalabra` (con audio se estima la palabra por el avance: `marcasDePalabras`), `onFin`, `cancelar`, `lento` (velocidad 0,78) y `voz` aguda/grave (tono en SSML). Los juegos no cambian. En iOS el audio se «desbloquea» con un silencio en el primer toque.
- **Perfil:** «Voz del tutor» → «Natural (recomendada)» por defecto; si el estudiante elige una voz del dispositivo, se usa esa y no la natural.
- **Configuración (solo servidor):** `AZURE_VOZ_CLAVE`, `AZURE_VOZ_REGION` (p. ej. `eastus`) y opcional `VOZ_LIMITE_MES` (por defecto 450 000 caracteres; el plan gratuito F0 da 500 000). En `.env.local` y en Vercel. Sin ellas, `/api/voz` responde 503 y todo sigue con la voz del navegador. Tras cambiar `servidor/` hay que reiniciar `npm run dev`.
- **Pruebas:** `tests/voz.test.mjs` (Azure y base falsos).

## IA (Gemini)

- La clave la configura el docente en «Tutor IA». Se guarda en localStorage y, si el docente lo
  elige, se comparte en `ajustes/ia`.
- `aplicacion/ia.js` arma las consignas y valida las respuestas; `adaptadores/ia/gemini.js` hace el
  `fetch` y prueba modelos de respaldo si el elegido falla.
- **Funciones:** `generarActividad` y `generarPrueba` (panel), `pedirPista` y `explicarRespuesta` (tutor en las lecciones).

## Convenciones y cuidado

- **Commits y push:** solo cuando el usuario lo pida. El mensaje va en español y termina con la
  línea `Co-Authored-By` que indique el sistema. Responde siempre en español.
- **`public/curriculo-data.json` tiene un formato propio (CRLF, compacto).** No lo reescribas con
  `JSON.stringify`, porque genera diffs de miles de líneas.
  - Haz ediciones puntuales de líneas y valida después.
  - `generar-juegos.mjs` lo reformatea entero: si solo lo ejecutaste para probar, restaura el
    archivo con `git checkout -- public/curriculo-data.json`.
- **Archivos generados, no editar a mano:** `src/tema-oscuro.css` y las geometrías de mapas
  (`dominio/juegos/mapas/*Geometria.js`, `mapaGeometria.js`, `mapaAmericaGeometria.js`). Los datos de
  `dominio/juegos/mapas/<continente>.js` y `laminas/` sí se editan a mano.
- **Saltos de línea:** muchos archivos están en CRLF y git usa `core.autocrlf=true`. Los scripts
  que editan archivos deben conservar el salto de línea original.
- **Colores:** usa valores hexadecimales arbitrarios (`from-[#047857]`) para degradados oscuros;
  las clases `-700` se aclaran en el tema oscuro (`src/tema-oscuro.css`, generado por script).
  El modo nocturno usa grafito neutro, sin tinte azul (`:root.oscuro` en `src/index.css`, que también neutraliza `slate-50…400`).
- **Contraste:** las pantallas deben verse bien en tema claro y oscuro, y en celulares de 360 px.
- **Juegos:** reutiliza `features/games/comun.jsx` (`InicioJuego`, `FinJuego`, `Marcador`,
  `Chispas`, `useCuentaRegresiva`) y `ui/sonido.js` (`sonar`, `vibrar`).
- **No hay ESLint en el proyecto.** Para revisar imports y variables sin uso, ejecuta ESLint 9 con
  `eslint-plugin-react` y `react-hooks` desde una carpeta temporal.

## Pruebas en navegador

Edge headless controlado por CDP (sin Playwright): `vite preview` en el puerto 4173 y scripts
temporales que manejan dos navegadores.
- **Juegos en pareja:** se prueban contra el emulador, interceptando `firebase-config.json` con
  `Fetch.requestPaused`.
- **Panel en modo local:** responde 404 a `firebase-config.json`.
- **Perfil de prueba:** `localStorage` `aa:perfiles` + `aa:perfil-activo`. Para entrar a la app del estudiante el perfil debe traer
  `cuenta: { id, usuario, rol: 'estudiante' }` (sin ella se muestra el login). Si ya hay un servidor `vite` abierto (puerto 5173), `npm run dev`
  se niega a arrancar otro: usa el existente. Para ver el celular sin cambiar el tamaño de la ventana, carga la app en un `iframe` de 390 px
  y alterna el tema con la clase `oscuro` de su `<html>`. Al terminar, borra tus claves de prueba y no pises perfiles reales del navegador.
- **Probar un juego aislado:** monta `ActivityRenderer` (no el componente suelto) en un arnés temporal con `iframe`s del tamaño del celular (390×780 vertical, 740×360 y 844×390 horizontal) en un `vite --port 5199 --strictPort` propio: así entran `.modo-juego` y `useEscenarioLibre`, y las medidas son las reales. Borra el arnés y cierra tu servidor (por PID) al terminar.

## Pendientes conocidos (deuda técnica)

- Componentes de juegos muy largos (600–1000 líneas: `DjMezclas`, `KartRespuestas`,
  `ZonaSegura`…). Conviene pasar más lógica a `dominio/juegos/` cuando se toquen.
- Avisos de `react-hooks/exhaustive-deps` en `KartRespuestas`, `Race`, `SoplaAvanza`
  y `Tutor`. Son intencionales en bucles de juego; revísalos uno por uno y pruébalos en navegador antes de cambiarlos.
- `README-ADMIN.md` está desactualizado (habla de «Publicar», de la pantalla «Respaldos» y de editar JSON con plantillas).
- La lista de tipos de actividad del `README.md` está desactualizada: incluye tipos retirados y le faltan los nuevos.
  Además dice «sin backend / 100 % cliente», lo que ya no es cierto (`servidor/`, `api/` y MariaDB).
- Publicar en Firestore real requiere una sesión de administrador; no hay prueba automática de esa ruta.
