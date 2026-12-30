import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, KeyRound, Lightbulb, Mic, MicOff } from 'lucide-react';
import { useSpeechRecognition } from '../../ui/hooks/useSpeechRecognition.js';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { CSS_ESTANDAR, CintaPregunta, FilaEstandar } from './Estandar.jsx';
import TableroLaberinto, { ESTILOS_LABERINTO } from './TableroLaberinto.jsx';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { enModoEvaluacion } from '../../dominio/comun/modoEvaluacion.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import {
  ESTILOS_RESPUESTA, NOMBRE_ORDEN, ORDENES_MAX, aplicarOrden, armarPartida, configVoz, decirRespuesta, destinoDePista, ordenesDe, personajeDe, respuestaDeVoz, siguienteOrden,
} from '../../dominio/juegos/vozLaberintoLogica.js';

// Laberinto de voz: el estudiante guía a un personaje DICIÉNDOLE «izquierda», «derecha», «arriba» o «abajo» (las palabras
// que ve en los botones; no se entiende nada más). Son desde la vista del jugador: «izquierda» mueve al personaje a la
// izquierda de la pantalla, sin importar hacia dónde mire.
// La meta es una puerta que solo abre con todas las llaves del laberinto; al pisar una llave sale una pregunta del docente
// (se responde tocando o por voz) y la llave se recoge al responder bien. Cada error de pregunta o choque contra la pared quita una vida.
// { tipo: "voz-laberinto", titulo, instruccion?, nivel?: "facil" | "medio" | "dificil" | "experto", laberintos?: 1 a 5, llaves?: 0 a 5,
//   preguntas?: [{ pregunta, opciones, correcta }] (una por llave: laberintos × llaves), personaje?: "raton" | "gato" | "perro" | "conejo",
//   personajeImagen?: data URL (imagen propia del docente), respuestas?: "numeros" | "letras" | "opcion" (cómo se dicen las respuestas) }
// Sin micrófono (o si el navegador no entiende voz) se usa la cruceta táctil, grande y sin mencionar el micrófono, o las flechas del teclado.
// Pantalla completa: en celular vertical todo va dentro de la escena; en pantallas anchas el laberinto va a la izquierda y la cruceta a la derecha.

const COLOR = '#0f766e';
const PASO_MS = 340; // pausa entre órdenes encadenadas («arriba izquierda abajo»)
const ECO_MS = 500; // cuánto se ve la flecha de la orden entendida sobre la casilla destino
const NIVEL_MS = 700; // cuánto dura encendido el indicador del micrófono tras oír algo
const PAUSA_META_MS = 1800;
const PAUSA_FALLO_MS = 1900;
const PAUSA_LLAVE_MS = 1100; // se ve la respuesta correcta antes de cerrar la pregunta
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';
const HAY_VOZ = () => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

// Un color sobrio por dirección (también el de la flecha que aparece al entender la orden).
const COLOR_ORDEN = { arriba: '#0f766e', izquierda: '#1d4ed8', derecha: '#6d28d9', abajo: '#c2410c' };

// Flechas como en el teclado: «arriba» sobre «abajo» y a los lados «izquierda» y «derecha» (en T invertida).
const BOTONES = [
  { orden: 'arriba', Icono: ArrowUp, tecla: 'ArrowUp', celda: 'col-start-2 row-start-1' },
  { orden: 'izquierda', Icono: ArrowLeft, tecla: 'ArrowLeft', celda: 'col-start-1 row-start-2' },
  { orden: 'abajo', Icono: ArrowDown, tecla: 'ArrowDown', celda: 'col-start-2 row-start-2' },
  { orden: 'derecha', Icono: ArrowRight, tecla: 'ArrowRight', celda: 'col-start-3 row-start-2' },
];

// Estilo sobrio: la escena llena todo el espacio libre (sin marco ni bandas) y se queda clara en el modo nocturno.
// En celular vertical todo va en columna (marcador, laberinto, controles); en pantallas anchas el laberinto va a la izquierda y los controles a la derecha.
const ESTILOS = `${CSS_ESTANDAR}
.modo-juego > .tarjeta.ki-voz, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-voz { padding: .25rem !important; background: transparent !important; border: 0 !important; box-shadow: none !important; display: flex !important; flex-direction: column; }
@media (min-width: 640px) and (orientation: landscape) { .modo-juego .tarjeta.ki-voz > .esc-camara > .esc-area > .escenario.esc-ancha { width: 100cqw; height: 100cqh; } }
.ki-voz .escenario { border-radius: 1rem; background: #ccfbf1; }
.ki-voz .vl-aviso { position: absolute; z-index: 15; left: 50%; top: 3.6rem; transform: translateX(-50%); width: max-content; max-width: min(92%, 34rem); border-radius: 999px; padding: .5rem 1rem; text-align: center; font-size: .95rem; font-weight: 800; line-height: 1.2; color: #ffffff; pointer-events: none; }
.ki-voz .vl-aviso.vl-temp { animation: vl-aviso 3s ease both; }
@keyframes vl-aviso { 0% { opacity: 0; } 8% { opacity: 1; } 82% { opacity: 1; } 100% { opacity: 0; } }
.ki-voz .vl-panel { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .7rem; padding: .5rem; }
.ki-voz .vl-panel.vl-abajo { flex-direction: row; justify-content: center; gap: .9rem; padding: .25rem .5rem .6rem; }
.ki-voz .vl-lado { display: flex; align-items: center; gap: .5rem; flex-direction: column; }
.ki-voz .vl-cruceta { display: grid; grid-template-columns: repeat(3, auto); gap: .35rem; }
.ki-voz .vl-dir { --k: #0f766e; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .1rem; width: clamp(4.2rem, 19vw, 5.4rem); height: 4rem; border-radius: 1rem; border: 0; background: var(--k); color: #ffffff; font-size: .875rem; font-weight: 900; line-height: 1; transition: transform .1s; }
.ki-voz .vl-dir svg { width: 2.1rem; height: 2.1rem; stroke-width: 3; }
.ki-voz .vl-dir[data-orden="arriba"] { --k: ${COLOR_ORDEN.arriba}; } .ki-voz .vl-dir[data-orden="izquierda"] { --k: ${COLOR_ORDEN.izquierda}; } .ki-voz .vl-dir[data-orden="derecha"] { --k: ${COLOR_ORDEN.derecha}; } .ki-voz .vl-dir[data-orden="abajo"] { --k: ${COLOR_ORDEN.abajo}; }
.ki-voz .vl-dir:active { transform: scale(.96); }
.ki-voz .vl-dir.vl-pista { outline: .2rem solid #fde047; outline-offset: .12rem; }
.ki-voz .vl-solo-toque .vl-dir { width: clamp(5rem, 24vw, 7rem); height: clamp(4.6rem, 12vh, 6rem); }
.ki-voz .vl-solo-toque .vl-dir svg { width: 2.8rem; height: 2.8rem; }
.ki-voz .vl-mic { display: flex; align-items: center; justify-content: center; width: 3.4rem; height: 3.4rem; border: 0; border-radius: 999px; color: #ffffff; background: #4338ca; transition: transform .1s, background-color .15s; }
.ki-voz .vl-mic:active { transform: scale(.94); }
.ki-voz .vl-mic.vl-escucha { background: #dc2626; }
.ki-voz .vl-nivel { display: flex; align-items: flex-end; gap: .2rem; height: 1rem; }
.ki-voz .vl-nivel i { display: block; width: .4rem; border-radius: .2rem; background: #cbd5e1; transition: background-color .1s; }
.ki-voz .vl-nivel i:nth-child(1) { height: .4rem; } .ki-voz .vl-nivel i:nth-child(2) { height: .7rem; } .ki-voz .vl-nivel i:nth-child(3) { height: 1rem; }
.ki-voz .vl-nivel[data-n="1"] i:nth-child(-n+1), .ki-voz .vl-nivel[data-n="2"] i:nth-child(-n+2), .ki-voz .vl-nivel[data-n="3"] i { background: #15803d; }
.ki-voz .vl-pistab { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; min-height: 2.75rem; padding: 0 .9rem; border: 0; border-radius: 999px; background: #fef3c7; color: #78350f; font-size: .9rem; font-weight: 900; transition: transform .1s; }
.ki-voz .vl-pistab:active { transform: scale(.95); }
.ki-voz .vl-pregunta { border: 2px solid var(--std-color); }
.ki-voz .vl-cab { display: flex; align-items: center; justify-content: center; gap: .35rem; color: #475569; font-size: .9rem; font-weight: 800; text-align: center; }
.ki-voz .vl-opcion { --k: #1d4ed8; --kb: #dbeafe; }
.ki-voz .vl-opcion:nth-child(2) { --k: #6d28d9; --kb: #ede9fe; }
.ki-voz .vl-opcion:nth-child(3) { --k: #c2410c; --kb: #ffedd5; }
.ki-voz .vl-opcion:nth-child(4) { --k: #be185d; --kb: #fce7f3; }
.ki-voz .vl-opcion.vl-neutra { border-color: var(--k); background: var(--kb); }
.ki-voz .vl-num { background: var(--k); }
.ki-voz .vl-opcion:not(:disabled):active { transform: scale(.98); }
.ki-voz .vl-opcion.vl-mal { animation: vl-tiembla .4s ease-in-out; }
@keyframes vl-tiembla { 0%, 100% { transform: none; } 25% { transform: translateX(-5px); } 50% { transform: translateX(4px); } 75% { transform: translateX(-2px); } }
/* escena baja (celular en horizontal): marcador en columna a la izquierda, controles compactos y la pregunta en dos columnas */
@container (max-height: 300px) {
  .ki-voz .vl-aviso { top: .4rem; }
  .vl-hud { position: absolute; top: .4rem; left: .4rem; padding: 0; }
  .vl-hud .std-fila { flex-direction: column; align-items: flex-start; gap: .3rem; }
  .vl-hud .std-prog { width: 5.5rem; }
  .vl-hud .std-vidas { margin-left: 0; }
  .vl-tablero { padding: .25rem; }
  .ki-voz .vl-panel { gap: .35rem; padding: .3rem; }
  .ki-voz .vl-dir, .ki-voz .vl-solo-toque .vl-dir { width: 4.8rem; height: 2.9rem; font-size: .875rem; border-radius: .8rem; }
  .ki-voz .vl-dir svg, .ki-voz .vl-solo-toque .vl-dir svg { width: 1.6rem; height: 1.6rem; }
  .ki-voz .vl-mic { width: 2.75rem; height: 2.75rem; }
  .ki-voz .vl-pistab { min-height: 2.75rem; }
}
@container (max-height: 340px) {
  .vl-pregunta { gap: .3rem !important; padding: .5rem !important }
  .vl-pregunta .vl-cab { display: none }
  .vl-pregunta .std-pregunta h2 { font-size: 1rem !important; line-height: 1.15 !important }
  .vl-pregunta .vl-opciones { grid-template-columns: 1fr 1fr }
  .vl-pregunta .vl-opcion { min-height: 2.9rem !important; padding: .25rem .5rem !important; font-size: .95rem !important }
  .vl-pregunta .vl-num { width: 1.6rem !important; height: 1.6rem !important; font-size: .875rem !important }
  .vl-pregunta .vl-nota { min-height: 0 !important; font-size: .875rem !important }
}
/* Animaciones propias: ondas del micrófono que se expanden al escuchar y barritas de nivel que saltan al oír. */
.ki-voz .vl-mic { position: relative; }
.ki-voz .vl-mic.vl-escucha::before, .ki-voz .vl-mic.vl-escucha::after { content: ''; position: absolute; inset: 0; border-radius: 999px; border: 2px solid #f87171; opacity: 0; pointer-events: none; animation: vl-onda 1.8s ease-out infinite; }
.ki-voz .vl-mic.vl-escucha::after { animation-delay: .9s; }
.ki-voz .vl-mic.vl-escucha > svg { animation: vl-latido 1.8s ease-in-out infinite; }
.ki-voz .vl-nivel i { transform-origin: bottom; transition: background-color .1s, transform .15s cubic-bezier(.3, 1.8, .5, 1); }
.ki-voz .vl-nivel[data-n="1"] i:nth-child(-n+1), .ki-voz .vl-nivel[data-n="2"] i:nth-child(-n+2), .ki-voz .vl-nivel[data-n="3"] i { transform: scaleY(1.25); }
.ki-voz .vl-dir:active { transform: scale(.9); transition: transform .08s; }
.ki-voz .vl-dir.vl-pista { animation: vl-rebote 1s ease-in-out infinite; }
@keyframes vl-onda { 0% { transform: scale(1); opacity: .8; } 100% { transform: scale(1.8); opacity: 0; } }
@keyframes vl-latido { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
@keyframes vl-rebote { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .ki-voz :is(.vl-mic.vl-escucha::before, .vl-mic.vl-escucha::after, .vl-mic.vl-escucha > svg, .vl-dir.vl-pista) { animation: none !important; } }
@media (prefers-reduced-motion: reduce) { .ki-voz :is(.vl-opcion, .vl-aviso) { animation: none !important; } .ki-voz :is(.vl-mic, .vl-dir, .vl-nivel i) { transition: none; } }
${ESTILOS_LABERINTO}
`;

function Juego({ actividad, onComplete, onRepetir }) {
  const maxVidas = vidasJuego(actividad, 5);
  const cfgVoz = configVoz(actividad);
  const personaje = personajeDe(cfgVoz);
  // Se decide al empezar: girar el teléfono a mitad de partida no cambia el diseño.
  const [vertical] = useState(() => typeof matchMedia === 'function' && matchMedia(MQ_VERTICAL).matches);
  const partida = useMemo(() => armarPartida(actividad, Math.random, vertical), [actividad, vertical]);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [estado, setEstado] = useState({ i: partida[0].lab.inicio, dir: partida[0].dir });
  const [visitadas, setVisitadas] = useState(() => new Set([partida[0].lab.inicio]));
  const [choques, setChoques] = useState(0);
  const [logrados, setLogrados] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto, n }
  const nAviso = useRef(0);
  const avisar = (a) => setAviso({ ...a, n: (nAviso.current += 1) });
  const [pista, setPista] = useState(null);
  const [accion, setAccion] = useState({ tipo: 'quieto', n: 0 }); // animación del personaje: camina | golpe
  const [eco, setEco] = useState(null); // orden entendida: flecha sobre la casilla destino { casilla, orden, color, n }
  const nEco = useRef(0);
  const [oyendo, setOyendo] = useState(0); // 0 = nada; 1 a 3 = cuánto se oye (palabras del texto provisional)
  const [tomadas, setTomadas] = useState(() => new Set()); // casillas de las llaves ya recogidas
  const [pregunta, setPreguntaEstado] = useState(null); // { k, malas: [índices ya probados], ok, animo }
  const preguntaRef = useRef(null); // el mismo valor, para leerlo sin esperar a que React dibuje
  const setPregunta = (q) => {
    preguntaRef.current = q;
    setPreguntaEstado(q);
  };

  const st = useRef({ idx: 0, estado: { i: partida[0].lab.inicio, dir: partida[0].dir }, choques: 0, ordenes: 0, cola: [], procesando: false, cerrado: false, fin: false, pausa: false, tomadas: new Set(), logrados: 0, totalChoques: 0, totalOrdenes: 0, llaves: 0, fallosPregunta: 0, seguidas: 0, usoVoz: false });
  const temporizadores = useRef([]);
  const agendar = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  const voz = useSpeechRecognition({ lang: 'es-EC', continuous: true });
  const procesado = useRef(0); // cuánto del texto ya terminado se convirtió en órdenes
  const adelantadas = useRef(0); // órdenes de la frase en curso que ya se ejecutaron sin esperar a que terminara
  const mirar = useRef(1); // el emoji mira a la izquierda: 1 = tal cual, −1 = volteado hacia la derecha
  if (estado.dir === 1) mirar.current = -1;
  else if (estado.dir === 3) mirar.current = 1;

  const { lab } = partida[idx];

  const siguiente = () => {
    const s = st.current;
    if (s.idx + 1 >= n) {
      s.fin = true;
      setFase('fin');
      return;
    }
    s.idx += 1;
    const p = partida[s.idx];
    s.estado = { i: p.lab.inicio, dir: p.dir };
    s.choques = 0;
    s.ordenes = 0;
    s.cola = [];
    s.cerrado = false;
    s.pausa = false;
    s.tomadas = new Set();
    setTomadas(new Set());
    setPregunta(null);
    setIdx(s.idx);
    setEstado(s.estado);
    setVisitadas(new Set([p.lab.inicio]));
    setChoques(0);
    setPista(null);
    setEco(null);
    setAviso(null);
    setAccion((a) => ({ tipo: 'quieto', n: a.n + 1 }));
  };

  // La orden entendida se ve como su flecha sobre la casilla destino durante ECO_MS.
  const mostrarEco = (orden, casilla) => {
    const k = (nEco.current += 1);
    setEco({ casilla, orden, color: COLOR_ORDEN[orden], n: k });
    agendar(() => setEco((e) => (e && e.n === k ? null : e)), ECO_MS);
  };

  // Ejecuta las órdenes de la cola de una en una, con una pausa corta para ver al personaje moverse.
  const procesar = () => {
    const s = st.current;
    if (s.procesando) return;
    const paso = () => {
      const orden = s.cola.shift();
      if (!orden || s.cerrado || s.fin) {
        s.procesando = false;
        return;
      }
      s.procesando = true;
      const { lab: laberinto, llaves: casillasLlaves } = partida[s.idx];
      const r = aplicarOrden(laberinto, s.estado, orden, s.tomadas.size >= casillasLlaves.length);
      s.estado = r.estado;
      s.ordenes += 1;
      s.totalOrdenes += 1;
      setEstado(r.estado);
      setPista(null);
      mostrarEco(orden, r.estado.i);
      if (r.resultado === 'pared') {
        s.choques += 1;
        s.totalChoques += 1;
        setChoques(s.choques);
        setAccion((a) => ({ tipo: 'golpe', n: a.n + 1 }));
        sonar('choque');
        vibrar([80, 40, 80]);
        if (s.choques >= maxVidas) {
          s.cerrado = true;
          s.cola = [];
          s.procesando = false;
          avisar({ tipo: 'mal', texto: 'Sin vidas' });
          agendar(siguiente, PAUSA_FALLO_MS);
          return;
        }
        avisar({ tipo: 'mal', texto: 'Pared' });
      } else if (r.resultado === 'cerrada') {
        // La puerta sigue cerrada: no cuesta vida, solo se avisa.
        s.cola = [];
        s.procesando = false;
        setAccion((a) => ({ tipo: 'golpe', n: a.n + 1 }));
        sonar('incorrecto');
        vibrar(60);
        avisar({ tipo: 'info', texto: 'Faltan llaves' });
        return;
      } else {
        setVisitadas((v) => new Set(v).add(r.estado.i));
        setAviso(null);
        const k = casillasLlaves.indexOf(r.estado.i);
        if (k >= 0 && !s.tomadas.has(r.estado.i)) {
          // Pisó una llave: el juego se detiene y sale la pregunta.
          s.pausa = true;
          s.cola = [];
          s.procesando = false;
          setAccion((a) => ({ tipo: 'camina', n: a.n + 1 }));
          sonar('click');
          setPregunta({ k, malas: [], ok: false, animo: '' });
          return;
        }
        if (r.resultado === 'meta') {
          s.cerrado = true;
          s.cola = [];
          s.procesando = false;
          s.logrados += 1;
          setLogrados(s.logrados);
          setAccion((a) => ({ tipo: 'camina', n: a.n + 1 }));
          sonar('victoria');
          vibrar([90, 60, 160]);
          avisar({ tipo: 'ok', texto: '¡Lo lograste!' });
          agendar(siguiente, PAUSA_META_MS);
          return;
        }
        setAccion((a) => ({ tipo: 'camina', n: a.n + 1 }));
        sonar('paso');
      }
      agendar(paso, PASO_MS);
    };
    paso();
  };

  const encolar = (ordenes) => {
    const s = st.current;
    if (!ordenes.length || s.cerrado || s.fin || s.pausa) return;
    s.cola.push(...ordenes);
    if (s.cola.length > ORDENES_MAX) s.cola.length = ORDENES_MAX;
    procesar();
  };

  // La voz: el personaje reacciona MIENTRAS se habla (con el texto provisional) y no espera a que termine la frase.
  // Al terminar la frase solo se agregan las órdenes que faltaban.
  useEffect(() => {
    const s = st.current;
    const final = voz.textoFinal;
    if (final.length < procesado.current) procesado.current = 0;
    const nuevoFinal = final.slice(procesado.current).trim();
    procesado.current = final.length;
    if (nuevoFinal && s.pausa) {
      // Hay una pregunta abierta: la voz responde (según cómo las nombra el docente), no mueve al personaje.
      s.usoVoz = true;
      const q = preguntaRef.current;
      const pr = q && !q.ok ? partida[s.idx].preguntas[q.k] : null;
      if (pr) {
        const k = respuestaDeVoz(nuevoFinal, cfgVoz.respuestas, pr.opciones.length);
        if (k >= 0) responderRef.current(k);
        else setPregunta({ ...q, oyo: nuevoFinal });
      }
    } else if (nuevoFinal) {
      s.usoVoz = true;
      const ordenes = ordenesDe(nuevoFinal);
      const faltan = ordenes.slice(adelantadas.current);
      adelantadas.current = 0;
      if (faltan.length) {
        sonar('click');
        encolar(faltan);
      } else if (!ordenes.length) {
        avisar({ tipo: 'info', texto: `Escuché «${nuevoFinal}». Di: izquierda, derecha, arriba o abajo.` });
      }
    }
    const parcial = voz.textoParcial;
    if (parcial && !s.pausa) {
      s.usoVoz = true;
      const ordenes = ordenesDe(parcial);
      if (ordenes.length > adelantadas.current) {
        sonar('click');
        encolar(ordenes.slice(adelantadas.current));
        adelantadas.current = ordenes.length;
      }
    } else {
      adelantadas.current = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voz.textoFinal, voz.textoParcial]);

  // Indicador del micrófono: se enciende mientras el reconocedor oye algo (texto provisional) y se apaga solo.
  useEffect(() => {
    const parcial = voz.textoParcial.trim();
    if (!parcial) return undefined;
    setOyendo(Math.min(3, parcial.split(/\s+/).length));
    const id = setTimeout(() => setOyendo(0), NIVEL_MS);
    return () => clearTimeout(id);
  }, [voz.textoParcial]);

  // Empieza a escuchar al abrir el juego y deja de hacerlo al salir.
  useEffect(() => {
    if (voz.soportado) {
      procesado.current = 0;
      voz.iniciar();
    }
    return () => voz.detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (fase === 'fin') voz.detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  // Un error del micrófono (permiso negado…) se avisa una vez, sin tapar los controles.
  const errorVoz = voz.error?.mensaje;
  useEffect(() => {
    if (errorVoz) avisar({ tipo: 'info', texto: errorVoz });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorVoz]);

  const alternarMicrofono = () => {
    if (voz.escuchando) {
      voz.detener();
    } else {
      procesado.current = 0;
      adelantadas.current = 0;
      voz.iniciar();
    }
  };

  // Teclado: las cuatro flechas.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const alTeclar = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (st.current.pausa) {
        if (/^[1-4]$/.test(e.key)) responderRef.current(Number(e.key) - 1);
        else if (cfgVoz.respuestas === 'letras' && /^[a-dA-D]$/.test(e.key)) responderRef.current('abcd'.indexOf(e.key.toLowerCase()));
        return;
      }
      const b = BOTONES.find((x) => x.tecla === e.key);
      if (!b) return;
      e.preventDefault();
      encolar([b.orden]);
    };
    window.addEventListener('keydown', alTeclar);
    return () => window.removeEventListener('keydown', alTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  // Responde la pregunta de la llave: bien = la recoge; mal = quita una vida y se puede probar otra respuesta.
  const responder = (opcion) => {
    const s = st.current;
    if (!s.pausa || s.fin) return;
    const q = preguntaRef.current;
    if (!q || q.ok || q.malas.includes(opcion)) return;
    const { llaves: casillas, preguntas: lista } = partida[s.idx];
    const pr = lista[q.k];
    if (!pr || opcion >= pr.opciones.length) return;
    if (opcion === pr.correcta) {
      s.tomadas = new Set(s.tomadas).add(casillas[q.k]);
      s.llaves += 1;
      s.seguidas = seguidasTras(s.seguidas, true);
      setTomadas(s.tomadas);
      sonar('correcto');
      vibrar(40);
      setPregunta({ ...q, ok: true, animo: animoPorSeguidas(s.seguidas) });
      agendar(() => {
        s.pausa = false;
        setPregunta(null);
      }, PAUSA_LLAVE_MS);
      return;
    }
    s.choques += 1;
    s.totalChoques += 1;
    s.fallosPregunta += 1;
    s.seguidas = seguidasTras(s.seguidas, false);
    setChoques(s.choques);
    sonar('incorrecto');
    vibrar([80, 40, 80]);
    setPregunta({ ...q, malas: [...q.malas, opcion], oyo: '' });
    if (s.choques >= maxVidas) {
      s.cerrado = true;
      s.cola = [];
      avisar({ tipo: 'mal', texto: 'Sin vidas' });
      agendar(() => {
        s.pausa = false;
        setPregunta(null);
        siguiente();
      }, PAUSA_FALLO_MS);
    }
  };
  const responderRef = useRef(responder);
  responderRef.current = responder;

  const pedirPista = () => {
    if (st.current.pausa) return;
    const o = siguienteOrden(lab, st.current.estado, destinoDePista(lab, st.current.estado, partida[st.current.idx].llaves.filter((c) => !st.current.tomadas.has(c))));
    if (!o) return;
    setPista(o);
  };

  if (fase === 'fin') {
    const s = st.current;
    return (
      <FinJuego
        aciertos={logrados}
        total={n}
        mensaje={logrados === n ? (s.totalChoques === 0 ? '¡Sin un solo choque!' : `¡${personaje.nombre} salió por la puerta siempre!`) : logrados > 0 ? '¡Muy bien!' : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos: logrados, total: n, detalle: { choques: s.totalChoques, llaves: s.llaves, fallosPregunta: s.fallosPregunta, ordenes: s.totalOrdenes, modo: s.usoVoz ? 'voz' : 'botones' } })}
      />
    );
  }

  const x = estado.i % lab.cols;
  const y = Math.floor(estado.i / lab.cols);
  const metaX = lab.meta % lab.cols;
  const metaY = Math.floor(lab.meta / lab.cols);
  const { llaves: casillasLlaves, preguntas } = partida[idx];
  const puertaAbierta = tomadas.size >= casillasLlaves.length;
  const preguntaActual = pregunta ? preguntas[pregunta.k] : null;
  const vidas = Math.max(0, maxVidas - choques);
  const claseAviso = aviso?.tipo === 'ok' ? 'bg-[#047857]' : aviso?.tipo === 'mal' ? 'bg-[#be123c]' : 'bg-[#1e293b]';
  // Lo que entiende la voz se ve mientras dura; los avisos del juego (y el error del micrófono) se apagan solos.
  const vozTexto = voz.textoParcial ? `«${voz.textoParcial}»` : null;

  const controles = (
    <div className={`vl-panel ${vertical ? 'vl-abajo' : ''} ${voz.soportado ? '' : 'vl-solo-toque'}`}>
      <div className="vl-lado">
        {voz.soportado && (
          <>
            <button
              type="button"
              onClick={alternarMicrofono}
              aria-pressed={voz.escuchando}
              aria-label={voz.escuchando ? 'Silenciar el micrófono' : 'Activar el micrófono'}
              className={`vl-mic ${voz.escuchando ? 'vl-escucha' : ''}`}
            >
              {voz.escuchando ? <Mic className="size-6" aria-hidden="true" /> : <MicOff className="size-6" aria-hidden="true" />}
            </button>
            <span className="vl-nivel" data-n={voz.escuchando ? oyendo : 0} aria-hidden="true"><i /><i /><i /></span>
          </>
        )}
        <button type="button" onClick={pedirPista} className="vl-pistab">
          <Lightbulb className="size-5" aria-hidden="true" /> Pista
        </button>
      </div>
      <div className="vl-cruceta" role="group" aria-label="Flechas para guiar al personaje">
        {BOTONES.map(({ orden, Icono, celda }) => (
          <button key={orden} type="button" data-orden={orden} onClick={() => encolar([orden])} className={`vl-dir ${celda} ${pista === orden ? 'vl-pista' : ''}`}>
            <Icono aria-hidden="true" />
            {NOMBRE_ORDEN[orden]}
          </button>
        ))}
      </div>
    </div>
  );

  const hud = (
    <div className="vl-hud relative z-10 shrink-0 px-2 pt-2">
      <FilaEstandar hechas={Math.min(idx, n)} total={n} etiqueta={`Laberinto ${idx + 1} de ${n}`} vidas={vidas} maxVidas={maxVidas} />
    </div>
  );

  const tablero = (
    <div className="vl-tablero relative min-h-0 flex-1 px-1.5 pt-1 pb-1.5">
      <TableroLaberinto
        lab={lab}
        casilla={estado.i}
        visitadas={visitadas}
        tomadas={tomadas}
        llaves={casillasLlaves}
        abierta={puertaAbierta}
        personaje={personaje}
        mirar={mirar.current}
        accion={accion}
        eco={eco}
        tema="voz"
        pasoMs={320}
        etiqueta={`Laberinto de ${lab.cols} por ${lab.filas} casillas. ${personaje.nombre} está en la columna ${x + 1}, fila ${y + 1}; la puerta está en la columna ${metaX + 1}, fila ${metaY + 1} y está ${puertaAbierta ? 'abierta' : 'cerrada'}.${casillasLlaves.length ? ` Llaves: ${tomadas.size} de ${casillasLlaves.length}.` : ''}`}
      />
    </div>
  );

  return (
    <div className="tarjeta ki-voz overflow-hidden" style={{ '--std-color': COLOR }}>
      <style>{ESTILOS}</style>
      <h2 className="sr-only">{actividad.titulo || 'Laberinto de voz'}</h2>

      <div className="esc-camara">
        <div className="esc-area">
          <div className={`escenario ${vertical ? 'esc-llena [--ratio:.75]' : 'esc-ancha [--ratio:1.333]'} relative mx-auto flex w-full touch-none overflow-hidden select-none ${vertical ? 'flex-col' : 'flex-row'}`}>
            {vertical ? (
              <>
                {hud}
                {tablero}
                {controles}
              </>
            ) : (
              <>
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {hud}
                  {tablero}
                </div>
                {controles}
              </>
            )}

            {/* aviso breve (se apaga solo) o lo que va entendiendo la voz; sin textos de instrucción fijos (están en la portada) */}
            {aviso ? (
              <p key={aviso.n} role="status" aria-live="polite" className={`vl-aviso vl-temp ${claseAviso}`}>{aviso.texto}</p>
            ) : vozTexto ? (
              <p role="status" aria-live="polite" className="vl-aviso bg-[#1e293b]/85">{vozTexto}</p>
            ) : null}

            {/* la pregunta de la llave, dentro de la escena para que ocupe la pantalla del juego */}
            {pregunta && preguntaActual && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f172a]/55 p-2.5" role="dialog" aria-modal="true" aria-label="Pregunta para conseguir la llave">
                <div className="vl-pregunta flex max-h-full w-full max-w-md flex-col gap-2 overflow-y-auto rounded-2xl bg-[#ffffff] p-3">
                  <p className="vl-cab">
                    <KeyRound className="size-5 shrink-0" aria-hidden="true" />
                    <span>Llave {Math.min(tomadas.size + (pregunta.ok ? 0 : 1), casillasLlaves.length)} de {casillasLlaves.length}{enModoEvaluacion() || !voz.soportado ? '' : ` · di «${preguntaActual.opciones.map((_, k) => decirRespuesta(cfgVoz.respuestas, k)).join('», «')}»`}</span>
                  </p>
                  <CintaPregunta texto={preguntaActual.pregunta} etiqueta="Escuchar la pregunta" />
                  <div className="vl-opciones grid grid-cols-1 gap-2">
                    {preguntaActual.opciones.map((op, k) => {
                      const mala = pregunta.malas.includes(k);
                      const buena = pregunta.ok && k === preguntaActual.correcta;
                      return (
                        <button
                          key={k}
                          type="button"
                          disabled={mala || pregunta.ok}
                          onClick={() => responder(k)}
                          className={`vl-opcion ${mala ? 'vl-mal' : ''} flex min-h-14 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-base font-extrabold ${buena ? 'border-[#047857] bg-[#d1fae5] text-[#064e3b]' : mala ? 'border-[#be123c] bg-[#ffe4e6] text-[#9f1239] line-through opacity-80' : 'vl-neutra text-[#0f172a]'}`}
                        >
                          <span className="vl-num flex size-8 shrink-0 items-center justify-center rounded-full text-sm text-[#ffffff]" style={mala ? { background: '#be123c' } : buena ? { background: '#047857' } : undefined} aria-hidden="true">{ESTILOS_RESPUESTA[cfgVoz.respuestas].rotulo(k)}</span>
                          <span className="min-w-0 flex-1 break-words">{op}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p role="status" aria-live="polite" className="vl-nota min-h-5 text-center text-sm font-bold text-[#475569]">
                    {pregunta.ok ? (pregunta.animo || preguntaActual.explicacion || '¡Correcto!') : pregunta.oyo ? `Escuché «${pregunta.oyo}». Di «${decirRespuesta(cfgVoz.respuestas, 0)}», «${decirRespuesta(cfgVoz.respuestas, 1)}»…` : pregunta.malas.length ? `Prueba otra. Te ${maxVidas - choques === 1 ? 'queda 1 vida' : `quedan ${Math.max(0, maxVidas - choques)} vidas`}.` : ''}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VozLaberinto({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 5); // configurable desde la plataforma (actividad.vidas)
  const [jugando, setJugando] = useState(false);
  const [partida, setPartida] = useState(0);
  const { llaves, ...cfgExterior } = configVoz(actividad);
  const personaje = personajeDe(cfgExterior);
  const quien = personaje.nombre.toLowerCase();
  const conVoz = HAY_VOZ();
  if (!jugando) {
    return (
      <InicioJuego requiereGesto="ios"
        icono={conVoz ? Mic : ArrowRight}
        titulo="Laberinto de voz"
        instruccion={actividad.instruccion || (llaves > 0 ? `Guía a ${quien} para recoger las llaves respondiendo y salir por la puerta.` : `Guía a ${quien} hasta la puerta diciéndole hacia dónde ir en la pantalla.`)}
        color={COLOR}
        reglas={[conVoz ? 'Di: «izquierda», «derecha», «arriba» o «abajo»' : 'Toca las flechas: izquierda, derecha, arriba o abajo', ...(llaves > 0 ? [`Recoge ${llaves === 1 ? 'la llave' : `las ${llaves} llaves`} respondiendo${conVoz ? ' (tocando o con la voz)' : ''}: sin todas, la puerta no abre`] : conVoz ? ['Puedes decir varias seguidas'] : []), `${maxVidas} fallos por laberinto (choques o respuestas mal)`, ...(conVoz ? ['Sin micrófono: toca las palabras o usa las flechas'] : [])]}
        onJugar={() => setJugando(true)}
        extra={enModoEvaluacion() || !conVoz ? null : <p className="mx-auto mt-4 max-w-sm text-sm font-bold text-suave">Necesita permiso para usar el micrófono. Si no funciona, toca las palabras.</p>}
      />
    );
  }
  return <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} />;
}
