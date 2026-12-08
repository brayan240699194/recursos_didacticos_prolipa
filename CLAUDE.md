# CLAUDE.md — Recursos didácticos Prolipa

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
| `npm test` | `node --test tests/*.test.mjs` (≈280 pruebas, sin dependencias extra) |
| `npm run validate:data` | Valida `public/curriculo-data.json` (campos, robots con solución) |
| `npm run build` / `npm run preview` | Compilar y servir `dist/` (puerto 4173) |
| `node scripts/validar-bancos.mjs` | Valida los bancos `contenido/bancos/*.json` |
| `node scripts/generar-juegos.mjs` | Regenera la unidad «Zona de juegos» de cada grado (ver *Cuidado*) |
| `npx firebase-tools deploy --only firestore:rules` | Publica `firestore.rules` (la CLI ya tiene sesión iniciada) |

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
| `src/dominio/` | Reglas puras: `juegos/`, `pareja/`, `robotica/`, `senas/`, `ortografia/`, `camara/`, `lecciones/`, `progreso/` (XP, rachas, insignias), `contenido/` (catálogo, visibilidad, currículo, validación), `ia/`, `perfil/`, `comun/` (`texto.js`, `utilidades.js`: `mezclar`, `limitar`) | Solo `dominio/`. Sin React ni APIs del navegador |
| `src/puertos/` | Contratos con JSDoc: `contenido.js`, `salas.js`, `ia.js` | Nada |
| `src/adaptadores/` | `firebase/` (cliente, contenidoFirestore, sesion, ajustes, salas) · `local/` (almacenamiento, contenidoLocal) · `web/` (curriculoBase) · `ia/` (gemini) | `dominio/`, `puertos/`, `adaptadores/`, paquetes |
| `src/aplicacion/` | Casos de uso: `contenido.js` (cargar, publicar, respaldos, sesión), `ia.js`, `salas.js`, `almacenamiento.js` | Todo menos pantallas |
| `src/app/` | `App.jsx` (rutas), PWA, tema, instalación, `contexto/` (CurriculumContext, ProgressContext) | `aplicacion/`, `dominio/`, `ui/`, `features/` |
| `src/ui/` | `componentes/`, `layout/`, `hooks/` (voz), `sonido.js` (Web Audio + vibración) | — |
| `src/features/` | Pantallas por módulo (admin, home, lesson, games, pareja, camara, reading, robotics, science, signs, spelling, finance, topics, profile) | `aplicacion/`, `dominio/`, `ui/` |

**`tests/arquitectura.test.mjs` hace cumplir estas reglas:** dominio puro, pantallas sin
`adaptadores/` ni `firebase`, y adaptadores que cumplen su puerto. Si `npm test` falla ahí,
corrige el import; no relajes la prueba.

- **Lógica nueva:** si es pura (cálculos, reglas de un juego), va en `dominio/` con su prueba en `tests/`;
  el componente en `features/` solo dibuja y maneja eventos.
- **Servicio externo nuevo:** contrato en `puertos/`, implementación en `adaptadores/` y uso desde `aplicacion/`.

## Contenido (currículo)

- **Forma de los datos:** `{ version, actualizado, catalogo, _instrucciones, areas, materias, insignias, grados }`
  → `grados[].unidades[].lecciones[].actividades[]`. Cada lección tiene `modulo` (id de materia), `xp` y `monedas`.
- **Grados:** `g1`…`g10` y `bgu1`…`bgu3`, con `numero` de 1 a 13.
  Etapas: 1–4 (elemental), 5–7 (media), 8–10 (superior), BGU.
- **Áreas (catálogo v2, `dominio/contenido/catalogo.js`):** lengua, matematica, ciencias, sociales,
  extranjera, tecnologia, inclusion, vida, proyectos.
  - `migrarCatalogo` actualiza contenido publicado antiguo y no se vuelve a aplicar si ya está al día.
- **Prioridad al cargar (`aplicacion/contenido.js → cargarCurriculo`):**
  1. Borrador (`#…?borrador=1`, vista previa del docente).
  2. Publicado en Firestore (`contenido/meta` + `contenido/grado_<id>`, cada uno como texto JSON).
     En modo local se usa en su lugar lo guardado en este navegador.
  3. Base `public/curriculo-data.json`.
  - Siempre pasa por `conDemos` (`dominio/contenido/curriculo.js`): migra el catálogo, oculta tipos
    retirados (`tildes`, `construir-palabra`, `entrenar-ia`) y agrega demos y materias que falten.
  - Lo publicado tiene prioridad sobre el JSON base: si alguien edita el JSON, no se verá mientras
    haya contenido publicado.
- **Visibilidad:** `visible: false` oculta sin borrar, en cascada (grado → unidades → lecciones;
  materia → sus lecciones). Los estudiantes reciben `soloVisible(data)`.
- **Bancos y generador:**
  - `contenido/bancos/<grado>.json` tienen, por asignatura, `tema`, 5 preguntas, 5 afirmaciones,
    5 pares, 6 palabras y una secuencia opcional. El formato está en `contenido/GUIA-BANCOS.md`.
  - `scripts/generar-juegos.mjs` crea con ellos la «Zona de juegos», con 5 juegos por materia.
  - Matemática, Robótica, Señas y Pensamiento se generan por código: `dominio/juegos/calculo.js` y
    `dominio/robotica/engine.js`.

### Tipos de actividad (42)
Para agregar un tipo nuevo hay que tocar:
1. El componente en `features/…` (si tiene lógica, va en `dominio/juegos/`).
2. El mapa `lazy()` de `features/lesson/ActivityRenderer.jsx`.
3. El formulario en `TIPOS` de `features/admin/formularios.jsx`.
4. El ícono en `ICONO_TIPO` de `features/admin/ui.jsx`.
5. El `case` en `scripts/validate-curriculo.mjs`.
6. Si la IA debe generarlo, `GENERADORES` en `dominio/ia/actividades.js`.

## Juegos en pareja (`features/pareja/`, lógica en `dominio/pareja/`)

- **Juegos:** cohetes, cuerda, memoria, raya, pulsador, apuesta, territorios.
  - Los tres últimos son para jóvenes y se muestran desde 8.º (`desde: 8`).
  - Registro en `JUEGOS` (`Pareja.jsx`); cada módulo exporta `{ id, nombre, emoji, descripcion, gradiente, contenido(data, grado, cfg), enCurso, final, Juego }`.
- **Salas:** Firestore `salas/<código de 5 letras>`, sin cuentas. El id de jugador es anónimo y
  queda en localStorage.
  - Los juegos por turnos usan `actualizarTablero`; el pulsador usa `jugarTablero`, que es una
    transacción. Una sala debe ocupar como máximo 18000 caracteres (`caberEnSala`).
- **Preguntas:** se arman al jugar a partir de las lecciones del grado (`recolectarPreguntas`):
  - Opción múltiple y `rondas`, verdadero o falso, unir/memoria («¿Qué corresponde a «X»?») y atrapar.
  - Solo se toman de grados vecinos de la misma etapa: un estudiante de BGU nunca recibe preguntas de 1.º.
  - Primero van las preguntas propias del docente.
- **Configuración del docente:** `data.pareja`, publicada con el resto. Ver el encabezado de
  `dominio/pareja/configPareja.js`.
- **Juego nuevo:** también hay que agregar su id a la lista `juego in [...]` de `firestore.rules`
  y volver a desplegar las reglas.

## Panel del docente (`#/admin`, `features/admin/`)

- **Usuarios:** docentes sin conocimientos técnicos. Lenguaje simple, sin ids ni jerga, y pasos
  numerados. Las opciones avanzadas van plegadas en `<details>` («Más ajustes», «Más opciones»).
- **Archivos:**
  - `Admin.jsx`: sesión, borrador con deshacer y rehacer, publicar, pestañas y menú.
  - `compartido.jsx`: contexto `Acciones` (`pedir`, `vista`, `ir`), estilos `btn`/`inp`, `Campo`, visibilidad.
  - `PanelContenido`, `PanelPareja`, `PanelMaterias`, `PanelGrados`, `PanelIA`, `PanelRespaldos` y `Login`.
  - `formularios.jsx`: `TIPOS` y `Campos`, el editor genérico por campos.
  - `ui.jsx`: `Confirmar`, `EmojiInput` y `SelectorActividad`.
- **Antes de publicar:** se ejecuta `validarCurriculo` (`dominio/contenido/validacion.js`).
  Cada problema trae `donde` para saltar a corregirlo.
- **Seguridad:**
  - Publica solo quien tiene el documento `admins/<uid>`; se vuelve a comprobar en el servidor antes de escribir.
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
- **Saltos de línea:** muchos archivos están en CRLF y git usa `core.autocrlf=true`. Los scripts
  que editan archivos deben conservar el salto de línea original.
- **Colores:** usa valores hexadecimales arbitrarios (`from-[#047857]`) para degradados oscuros;
  las clases `-700` se aclaran en el tema oscuro (`src/tema-oscuro.css`, generado por script).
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
- **Perfil de prueba:** `localStorage` `aa:perfiles` + `aa:perfil-activo`.

## Pendientes conocidos (deuda técnica)

- Componentes de juegos muy largos (600–1000 líneas: `DjMezclas`, `KartRespuestas`, `Linterna`,
  `ZonaSegura`…). Conviene pasar más lógica a `dominio/juegos/` cuando se toquen.
- Avisos de `react-hooks/exhaustive-deps` en `CajaFuerte`, `KartRespuestas`, `Race`, `SoplaAvanza`
  y `Tutor`. Son intencionales en bucles de juego; revísalos uno por uno y pruébalos en navegador antes de cambiarlos.
- La lista de tipos de actividad del `README.md` está desactualizada: incluye tipos retirados y le faltan los nuevos.
- Publicar en Firestore real requiere una sesión de administrador; no hay prueba automática de esa ruta.
