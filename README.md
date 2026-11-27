# Aula Aventura

PWA educativa gamificada desde **1.º de Educación General Básica hasta 3.º de Bachillerato (BGU)**, 100 % del lado del cliente (sin backend), funciona **sin internet** y está pensada para computadoras escolares de bajos recursos, tablets y celulares.

**Asignaturas** (agrupadas por área en la pantalla de inicio):

- **Lenguaje y comunicación:** Lectura · Ortografía · Inglés · Lengua de señas (inclusión)
- **Ciencia, tecnología y lógica:** Matemática · Ciencias · Robótica · Desarrollo del pensamiento · Inteligencia artificial
- **Historia y sociedad:** Estudios Sociales · Ciudadanía digital
- **Habilidades para la vida:** Inteligencia emocional · Educación financiera · Ecología
- **Proyectos integrados**

**Navegación:** Inicio → bloque de la asignatura → pestaña *Lecciones* (ruta guiada, se desbloquean en orden) o *Recursos* (cada actividad suelta para practicar).

**Minijuegos dinámicos:** Explota el globo · Lluvia de palabras · Sopa de letras · Arma la palabra · Conecta parejas · *(Básica Superior y Bachillerato)* Carrera de preguntas contra un robot · ¿Verdadero o falso? deslizando tarjetas · Ordena la secuencia / línea de tiempo · Cálculo relámpago con ejercicios infinitos (enteros, potencias, raíces, ecuaciones, porcentajes) · Robot programable · Clasificar arrastrando · Memoria · Simuladores. Además: karaoke de lectura con voz, práctica oral, dictado, tildes, señas con cámara y más.

## Stack

| Capa | Tecnología | Por qué |
|---|---|---|
| UI | React 19 + Vite | Rápido, *code-splitting* por actividad |
| Estilos | Tailwind CSS 4 + Nunito local + íconos Lucide | Sin depender de Google Fonts (offline), íconos vectoriales consistentes |
| Robótica | Motor propio (`engine.js`) + bloques táctiles | ~10 KB frente a ~1 MB de Blockly |
| Voz | Web Speech API (reconocimiento + síntesis) | Nativa del navegador, sin servidor propio |
| Señas | MediaPipe Hand Landmarker (WebAssembly) | Corre en el navegador; el video no sale del equipo |
| Simuladores | SVG + React | Livianos, nítidos en cualquier pantalla |
| Persistencia | `localStorage` (perfiles/progreso) + IndexedDB (historial de respuestas) | Sin backend |
| Offline | `vite-plugin-pwa` (Workbox) | Instalable, con caché automática |

## Inicio rápido

```bash
npm install          # requiere Node 20+
npm run dev          # http://localhost:5173
npm test             # pruebas: motor del robot, voz, gamificación, señas, ortografía y sopa de letras
npm run validate:data  # valida curriculo-data.json (y que cada nivel de robot tenga solución)
```

`npm run dev` y `npm run build` ejecutan antes `setup:senas`, que copia el runtime de MediaPipe y descarga una sola vez el modelo de manos (~7,5 MB) en `public/mediapipe/`. Si no hay internet, la app usa el CDN más adelante.

## Compilar y empaquetar

```bash
npm run build        # genera dist/ (la app completa, estática)
npm run preview      # prueba la versión de producción en http://localhost:4173
npm run serve:lan    # la sirve a toda la red del aula (http://IP-del-equipo:4173)
npm run package      # valida + compila + crea release/aula-aventura-v<versión>.zip
```

**Despliegue:** copia el contenido de `dist/` en cualquier hosting estático (GitHub Pages, Netlify, servidor del colegio, Apache/Nginx). Usa rutas relativas y `HashRouter`, así que funciona también dentro de una subcarpeta.

> ⚠️ **Micrófono, cámara e instalación como app** solo funcionan en **HTTPS** o en `localhost`. Si la sirves por la red local con `http://192.168.x.x`, el resto de la app funciona, pero voz y cámara usarán sus modos alternativos. Para el aula, lo ideal es un hosting HTTPS: cada equipo la abre una vez con internet, la instala y luego trabaja sin conexión.

## Estructura

```
├── public/
│   ├── curriculo-data.json     ← CONTENIDO EDITORIAL (se carga en tiempo de ejecución)
│   ├── icons/                  íconos PWA (generados con npm run icons)
│   └── mediapipe/              runtime + modelo de manos (generado, ignorado en git)
├── scripts/
│   ├── validate-curriculo.mjs  validador para el equipo editorial
│   ├── setup-mediapipe.mjs     prepara la Lengua de señas offline
│   ├── generate-icons.mjs      íconos PNG sin dependencias
│   └── package-dist.mjs        crea el .zip de distribución
├── tests/                      node --test (sin dependencias extra)
└── src/
    ├── app/                    App (rutas) y registro del Service Worker
    ├── context/                CurriculumContext (JSON) · ProgressContext (perfiles, XP, rachas, insignias)
    ├── services/               storage.js (localStorage + IndexedDB) · gamification.js (reglas puras)
    ├── hooks/                  useSpeechRecognition · useSpeechSynthesis
    ├── utils/                  text.js (alineación de pronunciación) · sound.js (efectos Web Audio)
    ├── components/             UI reutilizable (botones, confeti, modal, barra de progreso) y layout
    └── features/
        ├── home/               inicio por asignaturas, página de asignatura (lecciones/recursos), mi progreso
        ├── games/              minijuegos: globos, lluvia, sopa de letras, arma la palabra, conecta, carrera, desliza, ordenar, cálculo relámpago
        ├── spelling/           ortografía: dictado, completar la letra, tildes
        ├── lesson/             reproductor de lecciones, celebración, registro de actividades
        │   └── activities/     opción múltiple, clasificar (arrastrar y soltar), ordenar palabras, patrones, memoria
        ├── reading/            ★ SpeechPractice (Componente B) · karaoke de lectura · comprensión auditiva
        ├── robotics/           ★ engine.js + LogicGame (Componente A) · tablero SVG
        ├── science/            circuito eléctrico · ciclo del agua · fracciones
        ├── finance/            pagar con monedas (dólar)
        ├── signs/              lengua de señas: clasificador de mano, ilustración SVG, cámara
        ├── topics/             entrena una IA (k-NN) · respiración guiada
        └── profile/            selección de estudiante, perfil (iniciales + color), ajustes, respaldo
```

## Guía editorial (`public/curriculo-data.json`)

- `areas` y `materias`: catálogo de áreas y asignaturas (nombre, color, área). Puedes crear asignaturas nuevas.
- `grados → unidades → lecciones → actividades`. Cada lección indica su `modulo` (un id de `materias`), `xp` y `monedas`.
- Tipos de actividad: `lectura-karaoke`, `pronunciacion`, `escucha`, `opcion-multiple`, `globos`, `atrapar`, `sopa-letras`, `construir-palabra`, `unir`, `carrera`, `desliza`, `ordenar`, `calculo-rapido`, `clasificar`, `ordenar-palabras`, `memoria`, `patron`, `dictado`, `completar-letra`, `tildes`, `entrenar-ia`, `robot`, `simulador` (`circuito`, `ciclo-agua`, `fracciones`, `monedas`), `senas`, `respiracion`. El propio JSON trae la referencia de campos en `_instrucciones`.
- **Truco:** cualquier `opcion-multiple` con respuestas cortas se vuelve juego cambiando su tipo a `globos`.
- `insignias` también se editan ahí.
- Después de editar, ejecuta **`npm run validate:data`**: indica en qué lección y qué campo hay un error, y comprueba que cada nivel de robot se pueda resolver (`solucionEjemplo`).
- Puedes editar `dist/curriculo-data.json` en un sitio ya publicado **sin recompilar**: la app lo pide a la red primero y deja una copia guardada para trabajar offline.
- Audios propios (opcional): colócalos en `public/media/` y usa `"audio": "media/archivo.mp3"` en actividades `escucha`.

## Notas importantes

**Reconocimiento de voz.** La app no usa ningún servidor propio, pero el motor de Chrome y Edge envía el audio a su servicio en la nube, así que necesita internet. Cuando el navegador ofrece reconocimiento **en el dispositivo** (`processLocally`), la app lo activa sola y muestra «🔒 Reconocimiento en el dispositivo». Safari reconoce en el dispositivo en muchos idiomas. Firefox no lo soporta. Si no hay reconocimiento, aparece el modo **«¡Lo dije en voz alta!»**, así ningún niño queda bloqueado. La **síntesis de voz** usa las voces del sistema operativo y funciona sin internet.

**Lengua de señas.** El reconocimiento identifica configuraciones **estáticas** de la mano (qué dedos están extendidos), con lo que se pueden practicar el alfabeto manual, los números y algunas señas básicas. Las señas que requieren movimiento se enseñan con su descripción. **El contenido incluido es referencial**: antes de usarlo en el aula, valídalo con docentes o intérpretes de LSEC y con la comunidad sorda. Cuando no hay cámara, se practica con un modo de reconocimiento visual.

**Privacidad.** Todos los datos quedan en el dispositivo. La cámara se procesa localmente y no se graba. Desde «Perfil → Descargar respaldo» se exporta el progreso para llevarlo a otro equipo.
