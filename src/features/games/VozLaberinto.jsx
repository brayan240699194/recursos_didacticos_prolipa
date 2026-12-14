import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, Lightbulb, Mic, MicOff } from 'lucide-react';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechRecognition } from '../../ui/hooks/useSpeechRecognition.js';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import {
  ESTILOS_RESPUESTA, NOMBRE_ORDEN, ORDENES_MAX, PUNTOS_LLAVE, VIDAS_VOZ, aplicarOrden, armarPartida, configVoz, decirRespuesta, destinoDePista, ordenesDe, personajeDe, puntosLaberinto, respuestaDeVoz, siguienteOrden,
} from '../../dominio/juegos/vozLaberintoLogica.js';

// Laberinto de voz: el estudiante guía a un personaje DICIÉNDOLE «izquierda», «derecha», «arriba» o «abajo» (las palabras
// que ve en los botones; no se entiende nada más). Son desde la vista del jugador: «izquierda» mueve al personaje a la
// izquierda de la pantalla, sin importar hacia dónde mire.
// La meta es una puerta que solo abre con todas las llaves 🔑 del laberinto; al pisar una llave sale una pregunta del docente
// (se responde tocando o por voz) y la llave se recoge al responder bien. Cada error de pregunta o choque contra la pared quita una vida.
// { tipo: "voz-laberinto", titulo, instruccion?, nivel?: "facil" | "medio" | "dificil" | "experto", laberintos?: 1 a 5, llaves?: 0 a 5,
//   preguntas?: [{ pregunta, opciones, correcta }] (una por llave: laberintos × llaves), personaje?: "raton" | "gato" | "perro" | "conejo",
//   personajeImagen?: data URL (imagen propia del docente), respuestas?: "numeros" | "letras" | "opcion" (cómo se dicen las respuestas) }
// Sin micrófono (o si el navegador no entiende voz) se juega con los botones o las flechas del teclado.
// Pantalla completa como «Dispara la respuesta»: en celular vertical todo va dentro de la escena; en pantallas anchas
// el marcador y los controles van en la columna de la izquierda.

const COLOR = '#0f766e';
const U = 10; // lado de una casilla en el dibujo
const PASO_MS = 340; // pausa entre órdenes encadenadas («arriba izquierda abajo»)
const PAUSA_META_MS = 1800;
const PAUSA_FALLO_MS = 1900;
const PAUSA_LLAVE_MS = 1100; // se ve la respuesta correcta antes de cerrar la pregunta
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';

// Cruceta: arriba y abajo en el centro, izquierda y derecha a los lados (como las flechas del teclado).
const BOTONES = [
  { orden: 'arriba', Icono: ArrowUp, tecla: 'ArrowUp', celda: 'col-start-2 row-start-1' },
  { orden: 'izquierda', Icono: ArrowLeft, tecla: 'ArrowLeft', celda: 'col-start-1 row-start-2' },
  { orden: 'derecha', Icono: ArrowRight, tecla: 'ArrowRight', celda: 'col-start-3 row-start-2' },
  { orden: 'abajo', Icono: ArrowDown, tecla: 'ArrowDown', celda: 'col-start-2 row-start-3' },
];

const ESTILOS = `
  .vl-respira { transform-box: fill-box; transform-origin: 50% 100%; animation: vl-respira 1.8s ease-in-out infinite }
  @keyframes vl-respira { 0%, 100% { transform: scale(1, 1) } 50% { transform: scale(1.04, .96) } }
  .vl-camina { transform-box: fill-box; transform-origin: 50% 100%; animation: vl-camina .34s ease-in-out }
  @keyframes vl-camina { 0%, 100% { transform: translateY(0) rotate(0) } 25% { transform: translateY(-1.6px) rotate(-8deg) } 50% { transform: translateY(0) scale(1.08, .92) } 75% { transform: translateY(-1.6px) rotate(8deg) } }
  .vl-golpe { animation: vl-golpe .38s ease-in-out }
  @keyframes vl-golpe { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-1.6px) } 40% { transform: translateX(1.6px) } 60% { transform: translateX(-1.1px) } 80% { transform: translateX(1.1px) } }
  .vl-baila { transform-box: fill-box; transform-origin: 50% 100%; animation: vl-baila .6s ease-in-out infinite }
  @keyframes vl-baila { 0%, 100% { transform: translateY(0) rotate(-12deg) } 50% { transform: translateY(-3px) rotate(12deg) scale(1.15) } }
  .vl-meta { transform-box: fill-box; transform-origin: 50% 50%; animation: vl-latido 1.6s ease-in-out infinite }
  @keyframes vl-latido { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.14) } }
  .vl-escucha { animation: vl-pulso 1.3s ease-in-out infinite }
  @keyframes vl-pulso { 0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, .55) } 50% { box-shadow: 0 0 0 .9rem rgba(220, 38, 38, 0) } }
  /* escena baja (celular en horizontal): el cuadro de pregunta se compacta y las respuestas van en dos columnas */
  @container (max-height: 340px) {
    .vl-pregunta { gap: .3rem !important; padding: .5rem !important }
    .vl-pregunta .vl-cab { display: none }
    .vl-pregunta .vl-texto { font-size: .95rem !important; line-height: 1.15 !important }
    .vl-pregunta .vl-opciones { grid-template-columns: 1fr 1fr }
    .vl-pregunta .vl-opcion { min-height: 2.5rem !important; padding: .25rem .5rem !important; font-size: .85rem !important }
    .vl-pregunta .vl-num { width: 1.4rem !important; height: 1.4rem !important; font-size: .75rem !important }
    .vl-pregunta .vl-nota { min-height: 0 !important; font-size: .75rem !important }
  }
  @media (prefers-reduced-motion: reduce) { .vl-respira, .vl-camina, .vl-golpe, .vl-baila, .vl-meta, .vl-escucha { animation: none } }
`;

// Estilo infantil (rosa) y animaciones: solo CSS, no tocan la lógica ni el laberinto. Cada palabra de la cruceta va de un
// color (arriba, izquierda, derecha, abajo, en el orden de BOTONES) y se hunde al tocarla. En celular vertical la tarjeta va sin borde.
const ESTILOS_TEMA = `${cssMarcoInfantil('ki-voz', PALETAS.rosa)}
@media (max-width: 640px) and (orientation: portrait) {
  .modo-juego > .tarjeta.ki-voz, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-voz { border-width: 0 !important; }
}
.ki-voz .escenario { background: linear-gradient(180deg, #fbcfe8 0%, #fef9c3 55%, #fce7f3 100%); }
.ki-voz .ki-chip { background: #fff; color: #3730a3; box-shadow: 0 7px 16px -5px #a5b4fc; }
.ki-voz .vl-dir { --k: #db2777; background: var(--k) !important; border: 2px solid color-mix(in srgb, var(--k) 65%, #000); transition: transform .12s, box-shadow .12s; animation: ki-voz-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-voz .vl-dir:not(.ring-4) { box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 60%, #000); }
.ki-voz .vl-dir:nth-child(2) { --k: #2563eb; animation-delay: .06s; } .ki-voz .vl-dir:nth-child(3) { --k: #16a34a; animation-delay: .12s; } .ki-voz .vl-dir:nth-child(4) { --k: #c2410c; animation-delay: .18s; }
.ki-voz .vl-dir:active { transform: translateY(4px); box-shadow: none; }
.ki-voz .vl-pistab { background: #fde047; color: #713f12; border: 2px solid #facc15; box-shadow: 0 7px 16px -5px #ca8a04; transition: transform .12s, box-shadow .12s; }
.ki-voz .vl-pistab:active { transform: translateY(3px); box-shadow: none; }
.ki-voz .vl-pregunta { border: 2px solid #f472b6; box-shadow: 0 11px 24px -9px #be185d, 0 14px 28px #0f172a66; animation: ki-voz-entra .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-voz .vl-cab { background: #be185d; color: #ffffff; border-radius: 1rem; box-shadow: 0 8px 18px -6px #9d174d; padding: .35rem .6rem; }
.ki-voz .vl-texto { animation: ki-voz-baja .45s cubic-bezier(.34,1.56,.64,1) .08s backwards; }
.ki-voz .vl-opcion:not(.vl-bien):not(.vl-mal) { border-width: 2px; border-color: var(--k); background: color-mix(in srgb, var(--k) 12%, #ffffff); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, #000); }
.ki-voz .vl-opcion { --k: #db2777; animation: ki-voz-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-voz .vl-opcion:nth-child(2) { --k: #2563eb; animation-delay: .07s; } .ki-voz .vl-opcion:nth-child(3) { --k: #7c3aed; animation-delay: .14s; } .ki-voz .vl-opcion:nth-child(4) { --k: #0d9488; animation-delay: .21s; }
.ki-voz .vl-opcion:not(:disabled):active { transform: translateY(4px); box-shadow: none; }
.ki-voz .vl-opcion.vl-bien { border-width: 2px; box-shadow: 0 8px 18px -6px #047857; animation: ki-voz-salto .6s cubic-bezier(.34,1.56,.64,1); }
.ki-voz .vl-opcion.vl-mal { animation: ki-voz-tiembla .45s ease-in-out; }
@keyframes ki-voz-entra { from { opacity: 0; transform: scale(.7) translateY(18px); } 70% { opacity: 1; transform: scale(1.03); } to { opacity: 1; transform: none; } }
@keyframes ki-voz-baja { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }
@keyframes ki-voz-pop { from { opacity: 0; transform: scale(.75) translateY(10px); } 70% { opacity: 1; transform: scale(1.04); } to { opacity: 1; transform: none; } }
@keyframes ki-voz-salto { 0% { transform: none; } 30% { transform: translateY(-8px) scale(1.05); } 60% { transform: translateY(0) scale(.98); } 100% { transform: none; } }
@keyframes ki-voz-tiembla { 0%, 100% { transform: none; } 20% { transform: translateX(-7px) rotate(-1.5deg); } 40% { transform: translateX(6px) rotate(1.5deg); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
@media (prefers-reduced-motion: reduce) { .ki-voz :is(.vl-dir, .vl-pregunta, .vl-texto, .vl-opcion) { animation: none !important; } }
`;

/** Trazo de todas las paredes de un laberinto (un solo `path`). */
function trazoParedes(lab) {
  const partes = [];
  for (let y = 0; y < lab.filas; y++) {
    for (let x = 0; x < lab.cols; x++) {
      const i = y * lab.cols + x;
      const x0 = x * U;
      const y0 = y * U;
      if (y === 0) partes.push(`M${x0} ${y0}h${U}`);
      if (x === 0) partes.push(`M${x0} ${y0}v${U}`);
      if (x === lab.cols - 1 || !lab.pasos[i].includes(i + 1)) partes.push(`M${x0 + U} ${y0}v${U}`);
      if (y === lab.filas - 1 || !lab.pasos[i].includes(i + lab.cols)) partes.push(`M${x0} ${y0 + U}h${U}`);
    }
  }
  return partes.join('');
}

function Juego({ actividad, onComplete, onRepetir }) {
  const cfgVoz = configVoz(actividad);
  const personaje = personajeDe(cfgVoz);
  // Se decide al empezar (como «Dispara la respuesta»): girar el teléfono a mitad de partida no cambia el diseño.
  const [vertical] = useState(() => typeof matchMedia === 'function' && matchMedia(MQ_VERTICAL).matches);
  const partida = useMemo(() => armarPartida(actividad, Math.random, vertical), [actividad, vertical]);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [estado, setEstado] = useState({ i: partida[0].lab.inicio, dir: partida[0].dir });
  const [visitadas, setVisitadas] = useState(() => new Set([partida[0].lab.inicio]));
  const [choques, setChoques] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [logrados, setLogrados] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [pista, setPista] = useState(null);
  const [accion, setAccion] = useState({ tipo: 'quieto', n: 0 }); // animación del personaje: camina | golpe | baila
  const [confeti, setConfeti] = useState(0);
  const [tomadas, setTomadas] = useState(() => new Set()); // casillas de las llaves ya recogidas
  const [pregunta, setPreguntaEstado] = useState(null); // { k, malas: [índices ya probados], ok }
  const preguntaRef = useRef(null); // el mismo valor, para leerlo sin esperar a que React dibuje
  const setPregunta = (q) => {
    preguntaRef.current = q;
    setPreguntaEstado(q);
  };

  const st = useRef({ idx: 0, estado: { i: partida[0].lab.inicio, dir: partida[0].dir }, choques: 0, ordenes: 0, cola: [], procesando: false, cerrado: false, fin: false, pausa: false, tomadas: new Set(), puntos: 0, logrados: 0, totalChoques: 0, totalOrdenes: 0, llaves: 0, fallosPregunta: 0, usoVoz: false });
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
  const paredes = useMemo(() => trazoParedes(lab), [lab]);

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
    setAviso(null);
    setAccion((a) => ({ tipo: 'quieto', n: a.n + 1 }));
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
      const { lab: laberinto, optimo, llaves: casillasLlaves } = partida[s.idx];
      const r = aplicarOrden(laberinto, s.estado, orden, s.tomadas.size >= casillasLlaves.length);
      s.estado = r.estado;
      s.ordenes += 1;
      s.totalOrdenes += 1;
      setEstado(r.estado);
      setPista(null);
      if (r.resultado === 'pared') {
        s.choques += 1;
        s.totalChoques += 1;
        setChoques(s.choques);
        setAccion((a) => ({ tipo: 'golpe', n: a.n + 1 }));
        sonar('choque');
        vibrar([80, 40, 80]);
        if (s.choques >= VIDAS_VOZ) {
          s.cerrado = true;
          s.cola = [];
          s.procesando = false;
          setAviso({ tipo: 'mal', texto: '¡Muchos choques! Probemos otro laberinto.' });
          agendar(siguiente, PAUSA_FALLO_MS);
          return;
        }
        setAviso({ tipo: 'mal', texto: `¡Auch, una pared! Te ${VIDAS_VOZ - s.choques === 1 ? 'queda 1 vida' : `quedan ${VIDAS_VOZ - s.choques} vidas`}.` });
      } else if (r.resultado === 'cerrada') {
        // La puerta sigue cerrada: no cuesta vida, solo se avisa cuántas llaves faltan.
        const faltan = casillasLlaves.length - s.tomadas.size;
        s.cola = [];
        s.procesando = false;
        setAccion((a) => ({ tipo: 'golpe', n: a.n + 1 }));
        sonar('incorrecto');
        vibrar(60);
        setAviso({ tipo: 'info', texto: `🔒 La puerta está cerrada: ${faltan === 1 ? 'falta 1 llave' : `faltan ${faltan} llaves`}.` });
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
          setPregunta({ k, malas: [], ok: false });
          return;
        }
        if (r.resultado === 'meta') {
          const ganados = puntosLaberinto({ ordenes: s.ordenes, optimo, choques: s.choques });
          s.cerrado = true;
          s.cola = [];
          s.procesando = false;
          s.puntos += ganados;
          s.logrados += 1;
          setPuntos(s.puntos);
          setLogrados(s.logrados);
          setConfeti((x) => x + 1);
          setAccion((a) => ({ tipo: 'baila', n: a.n + 1 }));
          sonar('victoria');
          vibrar([90, 60, 160]);
          setAviso({ tipo: 'ok', texto: `¡Lo lograste!` });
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
        setAviso({ tipo: 'info', texto: `Escuché «${nuevoFinal}». Di solo: izquierda, derecha, arriba o abajo.` });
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
      const ganados = q.malas.length ? Math.round(PUNTOS_LLAVE / 2) : PUNTOS_LLAVE;
      s.tomadas = new Set(s.tomadas).add(casillas[q.k]);
      s.puntos += ganados;
      s.llaves += 1;
      setTomadas(s.tomadas);
      setPuntos(s.puntos);
      sonar('correcto');
      vibrar(40);
      const faltan = casillas.length - s.tomadas.size;
      setAviso({ tipo: 'ok', texto: faltan === 0 ? `🔑 ¡Última llave! ¡La puerta se abrió!` : `🔑 ¡Llave conseguida! ${faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}.` });
      setPregunta({ ...q, ok: true });
      agendar(() => {
        s.pausa = false;
        setPregunta(null);
      }, PAUSA_LLAVE_MS);
      return;
    }
    s.choques += 1;
    s.totalChoques += 1;
    s.fallosPregunta += 1;
    setChoques(s.choques);
    sonar('incorrecto');
    vibrar([80, 40, 80]);
    setPregunta({ ...q, malas: [...q.malas, opcion], oyo: '' });
    if (s.choques >= VIDAS_VOZ) {
      s.cerrado = true;
      s.cola = [];
      setAviso({ tipo: 'mal', texto: '¡Sin vidas! Probemos otro laberinto.' });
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
    setAviso({ tipo: 'info', texto: `Pista: di «${NOMBRE_ORDEN[o].toLowerCase()}».` });
  };

  if (fase === 'fin') {
    const s = st.current;
    return (
      <FinJuego
        aciertos={logrados}
        total={n}
        puntos={puntos}
        mensaje={logrados === n ? (s.totalChoques === 0 ? '¡Sin un solo choque!' : `¡${personaje.nombre} salió por la puerta siempre!`) : logrados > 0 ? '¡Muy bien!' : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos: logrados, total: n, detalle: { puntos, choques: s.totalChoques, llaves: s.llaves, fallosPregunta: s.fallosPregunta, ordenes: s.totalOrdenes, modo: s.usoVoz ? 'voz' : 'botones' } })}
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
  const chipLlaves = casillasLlaves.length > 0 && (
    <span className="ki-chip flex items-center gap-1 rounded-full bg-[#0f172a]/70 px-3 py-1 text-sm font-extrabold tabular-nums text-[#ffffff]" aria-label={`${tomadas.size} de ${casillasLlaves.length} llaves`}>
      🔑 {tomadas.size}/{casillasLlaves.length}
    </span>
  );
  const ayuda = voz.soportado
    ? voz.escuchando ? 'Di una de las palabras de abajo.' : 'Toca el micrófono para hablar, o toca una palabra.'
    : 'Tu navegador no entiende la voz: toca las palabras (o usa las flechas).';
  const estadoTexto = aviso?.texto || (voz.error ? voz.error.mensaje : voz.textoParcial ? `«${voz.textoParcial}»` : ayuda);
  const vidas = Math.max(0, VIDAS_VOZ - choques);

  // Micrófono, palabras y pista: dentro de la escena en celular vertical; en la columna izquierda en pantallas anchas.
  const controles = (
    <div className={vertical ? 'relative z-10 flex flex-col gap-2 px-1 pb-1' : 'mt-3 [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:space-y-1'}>
      <p role="status" aria-live="polite" className={`flex min-h-11 [@media(max-height:520px)]:min-h-7 items-center justify-center rounded-2xl px-3 text-center text-sm leading-tight font-extrabold ${vertical ? (aviso?.tipo === 'ok' ? 'bg-[#047857]/90 text-[#ffffff]' : aviso?.tipo === 'mal' ? 'bg-[#be123c]/90 text-[#ffffff]' : 'bg-[#0f172a]/75 text-[#ffffff]') : aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}>
        <span className="line-clamp-2">{estadoTexto}</span>
      </p>

      <div className="flex items-center justify-center gap-3 [@media(max-height:520px)]:gap-2">
        {/* micrófono y pista a un lado, la cruceta de palabras al otro */}
        <div className="flex flex-col items-center gap-2">
          {voz.soportado && (
            <button
              type="button"
              onClick={alternarMicrofono}
              aria-pressed={voz.escuchando}
              aria-label={voz.escuchando ? 'Silenciar el micrófono' : 'Activar el micrófono'}
              className={`flex size-14 shrink-0 items-center justify-center rounded-full text-[#ffffff] shadow-lg transition-transform active:scale-95 ${voz.escuchando ? 'vl-escucha bg-[#dc2626]' : 'bg-[#475569]'}`}
            >
              {voz.escuchando ? <Mic className="size-7" aria-hidden="true" /> : <MicOff className="size-7" aria-hidden="true" />}
            </button>
          )}
          <button type="button" onClick={pedirPista} className="vl-pistab chip min-h-11 shrink-0 bg-amber-100 text-amber-900 hover:bg-amber-200">
            <Lightbulb className="size-4" aria-hidden="true" /> Pista
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Palabras para guiar al personaje">
          {BOTONES.map(({ orden, Icono, celda }) => (
            <button
              key={orden}
              type="button"
              onClick={() => encolar([orden])}
              className={`vl-dir ${celda} flex h-[2.9rem] [@media(max-height:520px)]:h-[2.15rem] w-[4.6rem] flex-col items-center justify-center rounded-2xl px-0.5 text-[0.78rem] leading-none font-black text-[#ffffff] shadow-md transition-transform active:scale-95 ${vertical ? 'h-[3.3rem]!' : ''} ${pista === orden ? 'ring-4 ring-[#fde047] ring-offset-2' : ''}`}
              style={{ background: COLOR }}
            >
              <Icono className="size-5" aria-hidden="true" />
              {NOMBRE_ORDEN[orden]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className={`tarjeta ki-voz overflow-hidden ${vertical ? 'p-1.5!' : ''}`}>
      <Confetti key={confeti} activo={confeti > 0} />
      {!vertical && (
        <>
          <Marcador puntos={puntos} vidas={vidas} maxVidas={VIDAS_VOZ} progreso={`${idx + 1}/${n}`} />
          {controles}
        </>
      )}

      <div className="esc-camara">
        <div className="esc-area">
          <div
            className={`escenario ${vertical ? 'esc-vertical' : '[--ratio:1.333] [--max:48rem] [--reservado:21rem] aspect-[4/3]'} relative mx-auto flex w-full touch-none flex-col overflow-hidden rounded-3xl bg-gradient-to-b from-lime-200 via-emerald-100 to-emerald-200 select-none`}
            style={vertical ? { width: '100cqw', height: '100cqh', aspectRatio: 'auto' } : undefined}
          >
            {/* marcador dentro de la escena (celular vertical): sin texto fuera del juego */}
            {vertical && (
              <div className="relative z-10 flex shrink-0 items-center gap-2 px-2 pt-2 text-[#ffffff]">
                <span className="flex items-center gap-0.5 rounded-full bg-[#0f172a]/70 px-2 py-1" aria-label={`${vidas} vidas`}>
                  {Array.from({ length: VIDAS_VOZ }, (_, k) => (
                    <Heart key={k} className={`size-4 ${k < vidas ? 'fill-rose-500 text-rose-500' : 'fill-slate-500 text-slate-500'}`} aria-hidden="true" />
                  ))}
                </span>
                {chipLlaves}
                <span className="flex-1" />
                <span className="ki-chip rounded-full bg-[#0f172a]/70 px-3 py-1 text-sm font-extrabold tabular-nums" aria-label={`Laberinto ${idx + 1} de ${n}`}>
                  {idx + 1}/{n}
                </span>
              </div>
            )}

            {!vertical && chipLlaves && <div className="absolute top-2 right-2 z-10">{chipLlaves}</div>}

            {/* el laberinto: llena todo el espacio que sobra */}
            <div className="relative min-h-0 flex-1 p-1.5">
              <svg
                viewBox={`-1 -1 ${lab.cols * U + 2} ${lab.filas * U + 2}`}
                className="block size-full"
                role="img"
                aria-label={`Laberinto de ${lab.cols} por ${lab.filas} casillas. ${personaje.nombre} está en la columna ${x + 1}, fila ${y + 1}; la puerta está en la columna ${metaX + 1}, fila ${metaY + 1} y está ${puertaAbierta ? 'abierta' : 'cerrada'}.${casillasLlaves.length ? ` Llaves: ${tomadas.size} de ${casillasLlaves.length}.` : ''}`}
              >
                <rect x="-0.6" y="-0.6" width={lab.cols * U + 1.2} height={lab.filas * U + 1.2} rx="1.6" fill="#fefce8" stroke="#166534" strokeWidth=".5" />
                {[...visitadas].map((i) => (
                  <rect key={i} x={(i % lab.cols) * U} y={Math.floor(i / lab.cols) * U} width={U} height={U} fill="#bbf7d0" opacity=".85" />
                ))}
                {/* la puerta de salida: cerrada (con candado) hasta tener todas las llaves */}
                <g className={puertaAbierta ? 'vl-meta' : ''}>
                  {puertaAbierta && <rect x={metaX * U + 0.6} y={metaY * U + 0.6} width={U - 1.2} height={U - 1.2} rx="1.6" fill="#fde047" opacity=".55" />}
                  <text x={metaX * U + U / 2} y={metaY * U + U / 2} fontSize="6.8" textAnchor="middle" dominantBaseline="central" opacity={puertaAbierta ? 1 : 0.85}>🚪</text>
                  {!puertaAbierta && <text x={metaX * U + U * 0.74} y={metaY * U + U * 0.78} fontSize="3.6" textAnchor="middle" dominantBaseline="central">🔒</text>}
                </g>
                {casillasLlaves.map((c) => !tomadas.has(c) && (
                  <g key={c} className="vl-meta">
                    <text x={(c % lab.cols) * U + U / 2} y={Math.floor(c / lab.cols) * U + U / 2} fontSize="5.6" textAnchor="middle" dominantBaseline="central">🔑</text>
                  </g>
                ))}
                <path d={paredes} fill="none" stroke="#166534" strokeWidth="1.15" strokeLinecap="round" />

                {/* el personaje: camina, se golpea y baila; mira hacia el lado al que se movió */}
                <g style={{ transform: `translate(${(x + 0.5) * U}px, ${(y + 0.5) * U}px)`, transition: 'transform .32s ease-in-out' }}>
                  <g className="vl-respira">
                    <g style={{ transform: personaje.imagen ? undefined : `scaleX(${mirar.current})` }}>
                      <g key={accion.n} className={accion.tipo === 'camina' ? 'vl-camina' : accion.tipo === 'golpe' ? 'vl-golpe' : accion.tipo === 'baila' ? 'vl-baila' : ''}>
                        {personaje.imagen
                          ? <image href={personaje.imagen} x={-U * 0.4} y={-U * 0.4} width={U * 0.8} height={U * 0.8} preserveAspectRatio="xMidYMid meet" />
                          : <text fontSize="6.2" textAnchor="middle" dominantBaseline="central" y=".3">{personaje.emoji}</text>}
                      </g>
                    </g>
                  </g>
                </g>
              </svg>
            </div>

            {vertical && controles}

            {/* la pregunta de la llave, dentro de la escena para que ocupe la pantalla del juego */}
            {pregunta && preguntaActual && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f172a]/70 p-2.5" role="dialog" aria-modal="true" aria-label="Pregunta para conseguir la llave">
                <div className="vl-pregunta flex max-h-full w-full max-w-md flex-col gap-2 overflow-y-auto rounded-3xl bg-[#ffffff] p-3 shadow-2xl">
                  <p className="vl-cab text-center text-sm font-extrabold text-[#b45309]">🔑 Responde para conseguir la llave · di «{preguntaActual.opciones.map((_, k) => decirRespuesta(cfgVoz.respuestas, k)).join('», «')}»</p>
                  <p className="vl-texto text-center text-lg leading-snug font-black text-[#0f172a]">{preguntaActual.pregunta}</p>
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
                          className={`vl-opcion ${buena ? 'vl-bien' : mala ? 'vl-mal' : ''} flex min-h-14 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-base font-extrabold shadow-sm transition-transform active:scale-[.98] ${buena ? 'border-[#047857] bg-[#d1fae5] text-[#064e3b]' : mala ? 'border-[#be123c] bg-[#ffe4e6] text-[#9f1239] line-through opacity-80' : 'border-[#0f766e] bg-[#f0fdfa] text-[#0f172a]'}`}
                        >
                          <span className="vl-num flex size-7 shrink-0 items-center justify-center rounded-full text-sm text-[#ffffff]" style={{ background: mala ? '#be123c' : buena ? '#047857' : COLOR }} aria-hidden="true">{ESTILOS_RESPUESTA[cfgVoz.respuestas].rotulo(k)}</span>
                          <span className="min-w-0 flex-1 break-words">{op}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p role="status" aria-live="polite" className="vl-nota min-h-5 text-center text-sm font-bold text-[#475569]">
                    {pregunta.ok ? (preguntaActual.explicacion || '¡Correcto!') : pregunta.oyo ? `Escuché «${pregunta.oyo}». Di «${decirRespuesta(cfgVoz.respuestas, 0)}», «${decirRespuesta(cfgVoz.respuestas, 1)}»…` : pregunta.malas.length ? `Casi… prueba otra. Te ${VIDAS_VOZ - choques === 1 ? 'queda 1 vida' : `quedan ${Math.max(0, VIDAS_VOZ - choques)} vidas`}.` : ''}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <style>{ESTILOS}</style>
      <style>{ESTILOS_TEMA}</style>
    </div>
  );
}

export default function VozLaberinto({ actividad, onComplete }) {
  const [jugando, setJugando] = useState(false);
  const [partida, setPartida] = useState(0);
  const { llaves, ...cfgExterior } = configVoz(actividad);
  const personaje = personajeDe(cfgExterior);
  const quien = `${personaje.nombre.toLowerCase()} ${personaje.emoji}`.trim();
  if (!jugando) {
    return (
      <InicioJuego
        icono={Mic}
        titulo="Laberinto de voz"
        instruccion={actividad.instruccion || (llaves > 0 ? `Guía a ${quien} para recoger las llaves 🔑 respondiendo y salir por la puerta 🚪.` : `Guía a ${quien} hasta la puerta 🚪 diciéndole hacia dónde ir en la pantalla.`)}
        color={COLOR}
        reglas={['Di: «izquierda», «derecha», «arriba» o «abajo»', ...(llaves > 0 ? [`Recoge ${llaves === 1 ? 'la llave' : `las ${llaves} llaves`} 🔑 respondiendo (tocando o con la voz): sin todas, la puerta no abre`] : ['Puedes decir varias seguidas']), `${VIDAS_VOZ} fallos por laberinto (choques o respuestas mal)`]}
        onJugar={() => setJugando(true)}
        extra={<p className="mx-auto mt-4 max-w-sm text-sm font-bold text-suave">Necesita permiso para usar el micrófono. Si no funciona, toca las palabras.</p>}
      />
    );
  }
  return <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} />;
}
