# Optimización de plantillas (vista previa y juego)

Archivo de trabajo para revisar y mejorar, plantilla por plantilla, cómo se ven en **«Ver» / «Probar»** del panel (`VistaPlantilla`) y en la app del estudiante. Se lee y se actualiza a mano o pidiéndole a Claude: «optimiza la plantilla X».

## Objetivo

1. **Portada** (`InicioJuego`): llena toda la pantalla, centrada, sin scroll.
2. **Juego**: ocupa toda la pantalla; el juego es lo único que se ve. Sin cabeceras, párrafos de ayuda ni pistas que distraigan.
3. **Sin scroll** de la página ni del juego en PC y en celular, en vertical y en horizontal.
4. Tema claro y oscuro; táctil y teclado.

## Requisitos acordados (aplican a TODAS las plantillas)

1. **Misma estructura en todas:** barra superior delgada (logo Prolipa + nombre + acciones) · juego a pantalla completa · pie con «© Prolipa».
2. **Celular (vertical y horizontal):** el juego llena todo el alto libre entre la barra y el pie; sin espacios vacíos grandes ni scroll. El escenario crece y el resto (marcador, pregunta, botones) se compacta.
3. **Sin botón «Siguiente»:** al terminar una ronda se muestra el resultado y una **barra de avance** (≈ 1,5–3 s; más larga si hay explicación; el ritmo de todos los juegos se ajusta con `RITMO_AVANCE` en `games/comun.jsx`) que pasa sola a la siguiente ronda. Un toque sobre la barra o la tecla Enter adelanta. No debe haber botón «Siguiente» en ningún juego. (El botón final «Continuar» de la pantalla de resultados se mantiene.)
4. Menos distractores: sin consigna repetida, sin pistas de teclado en pantallas táctiles, sin textos largos sobre el juego.

## Cómo se revisa cada plantilla

| Vista | Tamaño |
|---|---|
| PC ancho | 1280×650 y 1598×740 |
| Laptop baja | 1260×566 |
| Celular vertical | 390×780 y 360×740 |
| Celular horizontal | 740×360, 844×390 y 915×412 |

Para cada una: (a) la portada llena la pantalla; (b) en juego hay un `.escenario`/escena y `document.scrollingElement.scrollHeight ≤ innerHeight`; (c) no hay texto que no sea del juego (instrucción larga, pista de teclado en táctil, repetición de la consigna); (d) en la pantalla final no hay scroll.

Método: arnés temporal con `ActivityRenderer` en `iframe`s (ver «Probar un juego aislado» en `CLAUDE.md`) o directo en `#/admin → Plantillas → Ver`.

## Lo ya hecho en el marco común

- `VistaPlantilla` (`PanelPlantillas.jsx`): cabecera de 56 px (64 px en pantallas anchas) con el logo de Prolipa grande y una línea azul debajo, sin relleno alrededor, bloquea el scroll de la página de atrás.
- `InicioJuego` (`comun.jsx`): clase `inicio-juego`; dentro de `AjusteAPantalla` llena el alto, centra y escala con `vmin` (`index.css`).
- `useEscenarioLibre`: dentro del recuadro (`data-ajustar`) calcula el alto libre con el alto del recuadro menos lo que ocupan, en su misma columna, marcador/pregunta/controles (así un escenario centrado no se encoge solo).
- `AvanceAuto` + `msAvance` (`games/comun.jsx`): barra de avance que reemplaza a «Siguiente» (MarcoRondas y sus derivados: ElReloj, Fracciones, TrazarLetras, DibujaFigura; BalloonPop, Swipe, Pattern, MultipleChoice, DetectiveOrtografia, FillLetter, Dictation, TestVision, CoinsSim, FractionsSim). Se dejaron con botón los que no son «ronda»: `SpeechPractice` (lectura a su ritmo), `LogicGame` («Siguiente paso») y `SignLanguage`.
- Celular vertical (`index.css`): el `.escenario` ignora `--ratio` y toma todo el alto libre (excepto juegos de cámara/rostro).
- Modo enfoque en la vista previa (`index.css`): `.enfoque-oculto` esconde el selector «Con tutor / Sin tutor», la consigna por defecto y las pistas de teclas; `.tutor-franja` se oculta en pantallas bajas (≤ 520 px). Las actividades de texto (`.marco-texto`, ver `ActivityRenderer`) quedan en una columna centrada que llena el alto. Para ocultar otro elemento distractor, ponle la clase `enfoque-oculto`.
- Barras de la vista previa más bajas en pantallas bajas (≤ 520 px): cabecera 36 px y pie 24 px.
- Verificado en celular horizontal (740×360): opción múltiple, globos y sílabas caben sin scroll.
- Pendiente en el marco: ocultar `Marcador`/consigna repetida y las pistas de teclado dentro de la vista previa; evaluar un modo «enfoque» (`.modo-enfoque`) para todos los juegos.

## Estado por plantilla

Leyenda: ⬜ sin revisar · 🟨 en curso · ✅ listo. «Pantalla completa» = el juego llena la pantalla (clase de `JUEGOS`). Columnas: **Portada**, **PC**, **Cel. vert.**, **Cel. horiz.**.

### Preguntas y tarjetas (14)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `opcion-multiple` | Preguntas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `desliza` | ¿Verdadero o falso? | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `unir` | Conecta parejas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `memoria` | Memoria | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `ordenar` | Ordena la secuencia | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `ordenar-palabras` | Ordenar palabras | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `oraciones` | Armar oraciones | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `completar-letra` | Completa la letra | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `detective-ortografia` | Detective de ortografía | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `silabas` | Separar en sílabas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `patron` | Patrones | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `sopa-letras` | Sopa de letras | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `ahorcado` | Adivina la palabra | sí | ⬜ | ⬜ | ⬜ | ⬜ | |

### Ejercicios con rondas (14)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `calculo-rapido` | Cálculo relámpago | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `fracciones` | Fracciones | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `reloj` | El reloj | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `dinero` | Dinero y vueltos | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `medidas` | Balanza y medidas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `geometria` | Figuras y simetría | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `dibuja-figura` | Dibuja la figura | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `recta` | Recta numérica | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `arreglos` | Multiplicación con arreglos | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `graficos` | Gráficos de barras | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `calendario` | Calendario | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `ingles` | Inglés con imágenes | sí | ⬜ | ⬜ | ⬜ | ⬜ | |

### Explorar y ubicar (8)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `mapa` | Mapa del Ecuador | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `mapa-america` | Mapa de América | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `ciclos` | Ciclos y procesos | retirada | – | – | – | – | Retirada el 2026-12-14 (la lógica `ciclosLogica.js` se conserva) |
| `planta-partes` | La planta | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `celula-partes` | La célula | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `sistema-solar` | Sistema solar | sí | ⬜ | ⬜ | ⬜ | ⬜ | |

### Lectura, voz y escritura (5)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `lectura-karaoke` | Lectura en voz alta | no | ⬜ | ⬜ | ⬜ | ⬜ | |
| `pronunciacion` | Práctica oral | no | ⬜ | ⬜ | ⬜ | ⬜ | |
| `escucha` | Comprensión auditiva | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `dictado` | Dictado | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `trazar-letras` | Trazar letras | sí | ⬜ | ✅ | ✅ | ✅ | Estilo infantil (azul + amarillo) y pantalla completa sin scroll |

### Juegos de acción (12)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `salta-responde` | Salta y responde | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `globos` | Explota el globo | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `carrera` | Carrera de preguntas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `atrapar` | Lluvia de palabras | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `kart` | Kart de respuestas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `francotirador` | Francotirador de respuestas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `zona-segura` | Zona segura | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `carrera-carriles` | Carrera de obstáculos (carriles) | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `pesca` | Pesca submarina | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `alimenta` | Alimenta al monstruo | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `catapulta` | Lanza y acierta (resortera) | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `ritmo` | Beat del saber | sí | ⬜ | ⬜ | ⬜ | ⬜ | |

### Juegos tipo app (5)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `dj-mezclas` | DJ de mezclas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `oferta-relampago` | Oferta relámpago | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `stream-chat` | Moderador del directo | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `chat-misterio` | Chat de misterio | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `caja-fuerte` | Decodificador de caja fuerte | sí | ⬜ | ⬜ | ⬜ | ⬜ | |

### Con sensores (6)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `laberinto-sensor` | Fútbol del saber (inclina y agita) | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `sopla` | Sopla y navega (micrófono) | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `sintonizador` | Sintoniza la radio (dial) | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `esquiva-atrapa` | Atrapa en el espacio (inclina) | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `ritmo-palmas` | Cofre de las palmas | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `voz-laberinto` | Voz: laberinto de voz | sí | ⬜ | ⬜ | ⬜ | ⬜ | |

### Con cámara (12)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `camara-portales` | Cámara: laberinto de portales | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-dedos` | Cámara: cuenta con tus dedos | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-globos` | Cámara: revienta los globos | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-clasificar` | Cámara: clasifica con la pinza | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-cabeza` | Cámara: apunta con la nariz | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-sino` | Cámara: sí o no con la cabeza | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-boca` | Cámara: come la respuesta | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-mirada` | Cámara: elige con la mirada | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-secuencia` | Cámara: ordena la secuencia con la pinza | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-escalada` | Cámara: escalada del conocimiento | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `camara-baldosas` | Cámara: dispara la respuesta | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `senas` | Señas con cámara | no | ⬜ | ⬜ | ⬜ | ⬜ | |

### Robot (2)

| Tipo | Nombre | Pant. completa | Portada | PC | Cel. vert. | Cel. horiz. | Notas |
|---|---|:-:|:-:|:-:|:-:|:-:|---|
| `robot` | Programa al robot | sí | ⬜ | ⬜ | ⬜ | ⬜ | |
| `respiracion` | Respiración guiada | no | ⬜ | ⬜ | ⬜ | ⬜ | |

## Estilo infantil (colores para primaria)

Rediseño visual plantilla por plantilla (colores llamativos ligados al tema del juego, botones tipo juego, pantalla completa en celular). La receta está en `CLAUDE.md` → «Estilo infantil». Se revisa a ojo en celular y PC, en tema claro y oscuro.

| Plantilla | Paleta | Notas |
|---|---|---|
| Separar en sílabas (`silabas`) | rosa «tijera» + amarillo | Letras más grandes en celular; puntos de corte amarillos |
| El ahorcado (`ahorcado`) | cielo celeste + amarillo | Teclas con los colores de los globos |
| Detective de ortografía (`detective-ortografia`) | violeta + amarillo | Sin barra de tiempo ni bono de rapidez; palabras de la oración del mismo color; llena la pantalla |
| El reloj (`reloj`) | turquesa + naranja | La hora pedida va en la cinta; botones Hora (azul) y Minutos (naranja) como las manecillas |
| Simular tienda (`dinero`) | verde dólar + dorado | Monedas y billetes con halo blanco, fotos más nítidas y valor escrito en los botones |
| Medir con regla y balanza (`medidas`) | índigo + amarillo | Números de la regla más grandes |
| Figuras y simetría (`geometria`) | naranja + violeta | Mitad dada violeta y la del niño naranja |
| Recta numérica (`recta`) | verde turquesa + amarillo | Flechas al infinito (izquierda solo con negativos); instrucción solo en la cinta |
| Multiplicación con arreglos (`arreglos`) | naranja + celeste | «4 filas de 3» en columna con la operación; ayuda en columna |
| Gráficos de barras (`graficos`) | azul + amarillo + rosa | Tabla «Meta / Tu barra» con datos grandes; ayuda en columna |
| Fracciones (`fracciones`) | índigo + violeta, coral y turquesa (moderno) | Diseño propio: panel a la izquierda y figura a todo el ancho; ayuda en columna («pintadas ÷ total») |
| Calendario (`calendario`) | rojo + amarillo | Escena de hoja de calendario con banda y hueco `?`; ya no repite la pregunta |

Revisado en arnés (390×780 claro/oscuro y PC, 2026-12-14): rondas, texto, cámara y laberintos sin scroll y jugables (tocar, teclas y arrastrar). Retirados el 2026-12-14: emociones, sudoku mini, línea de tiempo, partes y funciones y simuladores. Karaoke y pronunciación ocupan todo el ancho. Pendiente: celular horizontal (740×360).

## Hallazgos de la auditoría en celular vertical (390 px, 2026-12-11)
| Juegos de acción con tarjeta propia: carrera (`race`), carriles, resortera (`catapulta`), pesca, monstruo, zona segura, francotirador | naranja, celeste, verde, turquesa, violeta, rosa, índigo | Comparten `games/marcoInfantil.js` (`cssMarcoInfantil` + `PALETAS`): cinta `ki-consigna`, respuestas `ki-op` de colores, chips amarillos |
| Preguntas y tarjetas (opción múltiple, cálculo, secuencia, unir, globos, deslizar, lluvia de palabras, sopa de letras) | según el juego | Bloque `ESTILOS` propio con el mismo lenguaje |
| Kart, beat, fútbol, espacio, sopla, radio, palmas, chat, DJ, oferta, directo, dibujo | según el juego | Bloque `ESTILOS` propio; escena con borde de 4 px y sombra sólida |
| Apunta con la nariz (`camara-cabeza`) / Sí o no con la cabeza (`camara-sino`) | verde / celeste + amarillo | Respuestas teñidas (izq. rosa, der. celeste; sí verde, no rojo); afirmación con borde amarillo |
| Juegos de rondas: oraciones, mapas (Ecuador y América), inglés y láminas (planta, célula, sistema solar) | turquesa, verde, celeste, índigo | `cssRondasInfantil` (de `marcoInfantil.js`) en `juego.estilos`: cinta, chips amarillos, respuestas de colores con entrada escalonada, salto al acertar y temblor al fallar. Oraciones: palabras grandes en la escena |
| Opción múltiple, ordenar palabras, completar la letra, lectura karaoke y pronunciación | índigo, rosa, celeste, verde, violeta | Bloque de estilos propio; `Preguntas` solo lleva clases marcadoras `ki-om-…` (sin efecto fuera de «Opción múltiple») |
| Cámara con manos (dedos, globos, clasificar, secuencia, escalada, dispara) y laberintos (portales, voz) y «Salta y responde» | según el juego | `cssMarcoInfantil` + animaciones propias; los nodos que mueve el bucle no se animan |

- Bien (escena ≥ 35 % del alto, sin scroll): juegos de `MarcoRondas` (sílabas, palabra, oraciones, reloj, dinero, medidas, geometría, recta, arreglos, gráficos, calendario), memoria, unir, globos, atrapar, mapas, partes, trazar letras.
- Por revisar (se reducen a < 80 % para caber o quedan con scroll): **Lectura en voz alta** (0,72), **Lengua de señas** (0,78), **Preguntas de opción múltiple** (0,80), **Robot** (escena 17 %), **Sopa de letras**, **Ordenar elementos**.
- Las plantillas de texto sin escenario (opción múltiple, ordenar la frase, verdadero o falso, patrones, completar letra, detective, dictado, escucha) necesitan un diseño común «tarjeta que llena el alto, respuestas grandes».
- Cámara y rostro: no se pueden medir sin cámara real (usar modo táctil).
- Falta auditar en horizontal (740×360, 844×390) y en PC.

## Auditoría automática (2026-12-11, arnés con iframes: PC 1280×650 y celular 390×780)

Se midió cada tipo (86 con las 4 variantes de simulador) en portada y en juego: scroll de la página, «Siguiente» y escenario.
- **Corregido:** los 4 simuladores (tiendita, fracciones, circuito, ciclo del agua) tenían cabecera, tarjeta de página y scroll de 109–270 px en PC. Ahora usan `esJuegoDe` y `MarcoSim` (`science/MarcoSim.jsx`) y no hacen scroll.
- **Sin scroll en PC ni celular vertical:** el resto de las plantillas de juego, salvo las de abajo.
- **Corregido después:** `dictado` (PC) y `opcion-multiple` (cel.) hacían scroll por la fila de pistas de teclado; ahora `.main-juego` oculta `.pista-teclas` y la fila que solo las contiene (`index.css`, clase puesta en `arcade.jsx`). Medido: 0 px.
- **Dentro de lo previsto (no se tocan):** `kart` (cel., 66 px), `sopla` (23), `calculo-rapido` (8) y `camara-portales` (PC, 8): `useEscenarioLibre` deja a propósito hasta 56 px de controles/estado inferiores fuera de pantalla en celular vertical, y el arnés no es táctil (en celular real se ocultan más pistas).
- **No son pantalla completa (por diseño, siguen con scroll):** `lectura-karaoke` (PC 95, cel. 259), `pronunciacion` (PC 80), `senas` (cel. 131, conserva «Siguiente») y `respiracion`.
- **Con «Siguiente» visible:** solo `senas` (acordado).
- **Celular horizontal 740×360:** la medición del arnés no es fiable (todas dan +19 px por la barra); revisar a mano.

## Registro de cambios

| Fecha | Plantilla | Qué se cambió | Resultado |
|---|---|---|---|
| 2026-12-11 | Marco común (rondas) | Auto-avance con barra de progreso en lugar de «Siguiente»; celular vertical a pantalla completa | Verificado en iframe de 390 px: globos y sílabas llenan la pantalla; auto-avance sin probar a mano |
| 2026-12-11 | Marco común | Cabecera delgada, portada a pantalla completa | Por verificar en navegador |
| 2026-12-11 | `simulador` · La tiendita (`monedas`, `CoinsSim`) | Pasó a pantalla completa (`esJuegoDe` en `ActivityRenderer`): sin cabecera ni consigna, monedas escaladas con `cqmin`, dos columnas en pantallas anchas, barra de avance en lugar del cuadro de retroalimentación | Compila; por verificar en navegador (1280×650, 390×780, 740×360) |
| 2026-12-11 | Simuladores: fracciones, circuito, ciclo del agua | Pantalla completa con `MarcoSim` (sin cabecera ni consigna; dibujo a la izquierda y panel a la derecha, o apilados en celular); auto-avance en fracciones | Medido sin scroll en 1280×650 y 390×700 |
| 2026-12-11 | `dictado`, `opcion-multiple` | Las pistas de teclado no se muestran en juegos a pantalla completa (`.pista-teclas`) | Medido 0 px de scroll en 1280×650 y 390×780 |
| 2026-12-14 | Plantillas retiradas | Se quitaron `sinonimos`, `alfabeto`, `cuerpo-organos` y `esqueleto-huesos` (código, registros y pruebas); sus ids pasan a `TIPOS_RETIRADOS` | 662 pruebas y compilación correctas |
| 2026-12-14 | Nombres | `ahorcado` → «El ahorcado»; `dinero` → «Simular tienda»; `medidas` → «Medir con regla y balanza» | Compilación correcta |
| 2026-12-14 | Estilo infantil | Siete plantillas rediseñadas (ver sección «Estilo infantil») y logo más grande en la vista previa | Por revisar a ojo en celular y PC |
| 2026-12-14 | `MarcoRondas` (todas las de rondas) | En pantallas anchas el panel va a la izquierda con el mismo alto que el dibujo y el dibujo ocupa todo el ancho y alto libres; `mj-llena` marca escenas HTML que se adaptan solas | Por revisar a ojo en PC y celular |
| 2026-12-14 | Plantilla retirada | Se quitó `ciclos` («Ciclos y procesos»): componente, registros y validador; su lógica se conserva para `camara-secuencia` y `tiempo` | 662 pruebas y compilación correctas |
| 2026-12-14 | `fracciones` en celular | Cinta, ayuda, opciones y botones más compactos (≤ 640 px) y alto mínimo de la figura, porque la figura se montaba sobre la consigna | Por revisar a ojo en celular |
| 2026-12-14 | Recta, arreglos, gráficos, calendario, fracciones | Estilo infantil y enunciados más claros | 662 pruebas y compilación correctas |
| 2026-12-14 | `AvanceAuto` (todos los juegos) | La barra dura el 60 % del tiempo que pedía cada juego (mínimo 1,2 s) | Por medir en pantalla |
| 2026-12-14 | `trazar-letras` | Estilo infantil (cuaderno: azul rey + amarillo), papel a todo el alto libre, panel con marcador/consigna/botones (a la derecha o debajo); `.tz` se suma a las reglas compartidas de `mj/rl/fr` en `index.css` | Medido en 1600×737, 390×700 y 844×390 sin scroll |
