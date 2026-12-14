import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Heart } from 'lucide-react';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { PALETAS, cssMarcoInfantil } from '../games/marcoInfantil.js';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import {
  COLORES_PORTAL, PASO_MS, PORTAL_ESPERA_MS, PUNTOS_LLAVE, VIDAS_PORTALES, armarPartidaPortales, configPortales, ordenHacia, pasoConPortales, personajeDe, puntosLaberintoPortales,
} from '../../dominio/juegos/portalesLogica.js';

// Laberinto de portales: el estudiante lleva a un personaje por un laberinto con la MANO frente a la cámara: la mueve hacia donde
// quiere ir y CIERRA el puño para que el personaje camine hacia ella (sin atravesar paredes); con la mano abierta se queda quieto. Solo un camino llega a la puerta 🚪; los demás son callejones.
// La puerta abre con todas las llaves 🔑: al pisar una sale una pregunta que se responde dejando el dedo sobre la respuesta
// (o juntando pulgar e índice). Los portales 🌀 van por parejas del mismo color: al pisar uno, el personaje sale por el otro.
// { tipo: "camara-portales", titulo, instruccion?, nivel?: "facil" | "medio" | "dificil", laberintos?: 1 a 5, llaves?: 0 a 5,
//   portales?: 0 a 3 (parejas), personaje?, personajeImagen?, preguntas?: [{ pregunta, opciones, correcta }] (laberintos × llaves) }
// Sin cámara se juega presionando y arrastrando (mouse o dedo en la pantalla): camina mientras se mantiene presionado.

const COLOR = '#7c3aed';
const U = 10; // lado de una casilla en el dibujo
const DWELL_MS = 1000; // dedo quieto sobre una respuesta = elegirla
const PUNO_MIN_MS = 120; // puño sostenido antes de caminar (cerrar la mano pasa por gestos intermedios)
const PUNO_GRACIA_MS = 160; // un cuadro dudoso de la cámara no detiene al personaje
const PAUSA_META_MS = 1800;
const PAUSA_FALLO_MS = 1900;
const PAUSA_LLAVE_MS = 1100;
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';

const ESTILOS = `
  .lp-respira { transform-box: fill-box; transform-origin: 50% 100%; animation: lp-respira 1.8s ease-in-out infinite }
  @keyframes lp-respira { 0%, 100% { transform: scale(1, 1) } 50% { transform: scale(1.04, .96) } }
  .lp-camina { transform-box: fill-box; transform-origin: 50% 100%; animation: lp-camina .23s ease-in-out }
  @keyframes lp-camina { 0%, 100% { transform: translateY(0) rotate(0) } 25% { transform: translateY(-1.4px) rotate(-8deg) } 75% { transform: translateY(-1.4px) rotate(8deg) } }
  .lp-baila { transform-box: fill-box; transform-origin: 50% 100%; animation: lp-baila .6s ease-in-out infinite }
  @keyframes lp-baila { 0%, 100% { transform: translateY(0) rotate(-12deg) } 50% { transform: translateY(-3px) rotate(12deg) scale(1.15) } }
  .lp-portal { transform-box: fill-box; transform-origin: 50% 50%; animation: lp-gira 3s linear infinite }
  @keyframes lp-gira { to { transform: rotate(360deg) } }
  .lp-surge { transform-box: fill-box; transform-origin: 50% 50%; animation: lp-surge .6s ease-out both }
  @keyframes lp-surge { 0% { transform: scale(.2) rotate(-200deg); opacity: 0 } 60% { transform: scale(1.25) rotate(20deg); opacity: 1 } 100% { transform: scale(1) rotate(0) } }
  .lp-flecha { animation: lp-flecha .7s ease-in-out infinite alternate }
  @keyframes lp-flecha { from { transform: translateY(1px) } to { transform: translateY(-1.6px) } }
  .lp-latido { transform-box: fill-box; transform-origin: 50% 50%; animation: lp-latido 1.6s ease-in-out infinite }
  @keyframes lp-latido { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.14) } }
  @container (max-height: 340px) {
    .lp-pregunta { gap: .3rem !important; padding: .5rem !important }
    .lp-pregunta .lp-cab { display: none }
    .lp-pregunta .lp-texto { font-size: .95rem !important; line-height: 1.15 !important }
    .lp-pregunta .lp-opciones { grid-template-columns: 1fr 1fr }
    .lp-pregunta .lp-opcion { min-height: 2.5rem !important; padding: .25rem .5rem !important; font-size: .85rem !important }
    .lp-pregunta .lp-nota { min-height: 0 !important; font-size: .75rem !important }
  }
  @media (prefers-reduced-motion: reduce) { .lp-respira, .lp-camina, .lp-baila, .lp-portal, .lp-surge, .lp-latido, .lp-flecha { animation: none } }
`;

// Estilo infantil (violeta) y animaciones del cuadro de pregunta: solo CSS, no tocan la lógica ni el laberinto.
// La escena se queda clara también en el modo nocturno (lleva dibujos). En celular vertical la tarjeta va sin borde.
const ESTILOS_TEMA = `${cssMarcoInfantil('ki-portal', PALETAS.violeta)}
@media (max-width: 640px) and (orientation: portrait) {
  .modo-juego > .tarjeta.ki-portal, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-portal { border-width: 0 !important; }
}
.ki-portal .lp-fondo { background: linear-gradient(180deg, #ddd6fe 0%, #fbcfe8 55%, #bae6fd 100%); }
.ki-portal .ki-chip { background: #fff; color: #3730a3; box-shadow: 0 7px 16px -5px #a5b4fc; }
.ki-portal .lp-pregunta { border: 2px solid #a78bfa; box-shadow: 0 11px 24px -9px #6d28d9, 0 14px 28px #0f172a66; animation: ki-portal-entra .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-portal .lp-cab { background: #7c3aed; color: #ffffff; border-radius: 1rem; box-shadow: 0 8px 18px -6px #5b21b6; padding: .35rem .6rem; }
.ki-portal .lp-texto { animation: ki-portal-baja .45s cubic-bezier(.34,1.56,.64,1) .08s backwards; }
.ki-portal .lp-opcion:not(.lp-bien):not(.lp-mal) { border-width: 2px; border-color: var(--k); background: color-mix(in srgb, var(--k) 12%, #ffffff); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, #000); }
.ki-portal .lp-opcion { --k: #7c3aed; animation: ki-portal-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-portal .lp-opcion:nth-child(2) { --k: #2563eb; animation-delay: .07s; } .ki-portal .lp-opcion:nth-child(3) { --k: #db2777; animation-delay: .14s; } .ki-portal .lp-opcion:nth-child(4) { --k: #0d9488; animation-delay: .21s; }
.ki-portal .lp-opcion.lp-bien { border-width: 2px; box-shadow: 0 8px 18px -6px #047857; animation: ki-portal-salto .6s cubic-bezier(.34,1.56,.64,1); }
.ki-portal .lp-opcion.lp-mal { animation: ki-portal-tiembla .45s ease-in-out; }
@keyframes ki-portal-entra { from { opacity: 0; transform: scale(.7) translateY(18px); } 70% { opacity: 1; transform: scale(1.03); } to { opacity: 1; transform: none; } }
@keyframes ki-portal-baja { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }
@keyframes ki-portal-pop { from { opacity: 0; transform: scale(.75) translateY(10px); } 70% { opacity: 1; transform: scale(1.04); } to { opacity: 1; transform: none; } }
@keyframes ki-portal-salto { 0% { transform: none; } 30% { transform: translateY(-8px) scale(1.05); } 60% { transform: translateY(0) scale(.98); } 100% { transform: none; } }
@keyframes ki-portal-tiembla { 0%, 100% { transform: none; } 20% { transform: translateX(-7px) rotate(-1.5deg); } 40% { transform: translateX(6px) rotate(1.5deg); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
@media (prefers-reduced-motion: reduce) { .ki-portal :is(.lp-pregunta, .lp-texto, .lp-opcion) { animation: none !important; } }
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

const centro = (i, cols) => [(i % cols) * U + U / 2, Math.floor(i / cols) * U + U / 2];

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const cfg = configPortales(actividad);
  const personaje = personajeDe(cfg);
  // Se decide al empezar: girar el teléfono a mitad de partida no cambia el diseño.
  const [vertical] = useState(() => typeof matchMedia === 'function' && matchMedia(MQ_VERTICAL).matches);
  const partida = useMemo(() => armarPartidaPortales(actividad, Math.random, vertical), [actividad, vertical]);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [estado, setEstado] = useState({ i: partida[0].lab.inicio, dir: partida[0].dir });
  const [salto, setSalto] = useState(null); // { hasta, n }: el personaje acaba de salir por un portal
  const [visitadas, setVisitadas] = useState(() => new Set([partida[0].lab.inicio]));
  const [tomadas, setTomadas] = useState(() => new Set());
  const [pregunta, setPreguntaEstado] = useState(null); // { k, malas, ok }
  const [fallos, setFallos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [logrados, setLogrados] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [accion, setAccion] = useState({ tipo: 'quieto', n: 0 });
  const [confeti, setConfeti] = useState(0);
  const [caminando, setCaminando] = useState(false); // puño cerrado (o presionando, sin cámara): se muestra en el marcador

  const cursorRef = useRef(null);
  const camEstado = useRef('inactivo');
  const svgRef = useRef(null);
  const opcionesRef = useRef([]);
  const barrasRef = useRef([]);
  const st = useRef({ idx: 0, estado: { i: partida[0].lab.inicio, dir: partida[0].dir }, tomadas: new Set(), pregunta: null, pausa: false, fin: false, fallos: 0, puntos: 0, logrados: 0, llaves: 0, totalFallos: 0, tPaso: 0, tAviso: 0, punoMs: 0, fueraMs: 0, tUltimo: 0, camina: false, rearmar: false, bloqueoHasta: 0, portales: 0, dwell: { k: -1, t: 0 } });
  const temporizadores = useRef([]);
  const agendar = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  const setPregunta = (q) => {
    st.current.pregunta = q;
    st.current.dwell = { k: -1, t: 0 };
    setPreguntaEstado(q);
  };
  const mirar = useRef(1); // el emoji mira a la izquierda: 1 = tal cual, −1 = volteado hacia la derecha
  if (estado.dir === 1) mirar.current = -1;
  else if (estado.dir === 3) mirar.current = 1;

  const { lab, llaves: casillasLlaves, preguntas, portales } = partida[idx];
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
    s.tomadas = new Set();
    s.fallos = 0;
    s.pausa = false;
    setTomadas(new Set());
    setPregunta(null);
    setIdx(s.idx);
    setEstado(s.estado);
    setSalto(null);
    setVisitadas(new Set([p.lab.inicio]));
    setFallos(0);
    setAviso(null);
    setAccion((a) => ({ tipo: 'quieto', n: a.n + 1 }));
  };

  // Responde la pregunta de la llave: bien = la recoge; mal = quita una vida y se puede probar otra respuesta.
  const responder = (opcion) => {
    const s = st.current;
    const q = s.pregunta;
    if (!q || q.ok || s.fin || s.fallos >= VIDAS_PORTALES || q.malas.includes(opcion)) return;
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
    s.fallos += 1;
    s.totalFallos += 1;
    setFallos(s.fallos);
    sonar('incorrecto');
    vibrar([80, 40, 80]);
    setPregunta({ ...q, malas: [...q.malas, opcion] });
    if (s.fallos >= VIDAS_PORTALES) {
      s.pausa = true;
      setAviso({ tipo: 'mal', texto: '¡Sin vidas! Probemos otro laberinto.' });
      agendar(() => {
        setPregunta(null);
        siguiente();
      }, PAUSA_FALLO_MS);
    }
  };
  const responderRef = useRef(responder);
  responderRef.current = responder;

  // Un paso del personaje hacia el dedo.
  const caminar = (orden, t) => {
    const s = st.current;
    const { lab: laberinto, llaves: llavesLab, portales: portalesLab } = partida[s.idx];
    const r = pasoConPortales(laberinto, s.estado, orden, portalesLab, s.tomadas.size >= llavesLab.length);
    if (r.resultado === 'cerrada') {
      if (t - s.tAviso > 1600) {
        s.tAviso = t;
        const faltan = llavesLab.length - s.tomadas.size;
        sonar('incorrecto');
        vibrar(60);
        setAviso({ tipo: 'info', texto: `🔒 La puerta está cerrada: ${faltan === 1 ? 'falta 1 llave' : `faltan ${faltan} llaves`}.` });
      }
      return;
    }
    if (r.resultado === 'pared') return;
    s.estado = r.estado;
    setEstado(r.estado);
    setAviso((a) => (a?.tipo === 'info' ? null : a));
    if (r.resultado === 'portal') {
      s.portales += 1;
      setSalto({ hasta: r.portal.hasta, n: s.portales, salidas: r.portal.salidas });
      // Al aparecer se espera un momento y a que el niño abra la mano: así no se va solo hacia donde quedó la mano.
      s.rearmar = true;
      s.bloqueoHasta = t + PORTAL_ESPERA_MS;
      setAccion((a) => ({ tipo: 'camina', n: a.n + 1 }));
      setVisitadas((v) => new Set(v).add(r.portal.desde).add(r.portal.hasta));
      sonar('escalada');
      vibrar([40, 30, 40]);
      setAviso({ tipo: 'info', texto: camara ? '🌀 ¡Portal! Abre la mano y elige un camino (flechas amarillas).' : '🌀 ¡Portal! Elige un camino (flechas amarillas).' });
      return;
    }
    setSalto(null);
    setVisitadas((v) => new Set(v).add(r.estado.i));
    const k = llavesLab.indexOf(r.estado.i);
    if (k >= 0 && !s.tomadas.has(r.estado.i)) {
      // Pisó una llave: el juego se detiene y sale la pregunta.
      s.pausa = true;
      setAccion((a) => ({ tipo: 'camina', n: a.n + 1 }));
      sonar('click');
      setPregunta({ k, malas: [], ok: false });
      return;
    }
    if (r.resultado === 'meta') {
      const ganados = puntosLaberintoPortales(s.fallos);
      s.pausa = true;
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
  };

  // Punto del dedo en casillas del laberinto actual (o null si todavía no se puede medir).
  const dedoEnLaberinto = (c) => {
    const svg = svgRef.current;
    const escena = svg?.closest('.escenario');
    if (!svg || !escena) return null;
    const er = escena.getBoundingClientRect();
    const px = er.left + (c.sx ?? c.x) * er.width;
    const py = er.top + (c.sy ?? c.y) * er.height;
    const sr = svg.getBoundingClientRect();
    const { lab: laberinto } = partida[st.current.idx];
    const W = laberinto.cols * U + 2;
    const H = laberinto.filas * U + 2;
    const escala = Math.min(sr.width / W, sr.height / H);
    if (!escala) return null;
    const x0 = sr.left + (sr.width - W * escala) / 2;
    const y0 = sr.top + (sr.height - H * escala) / 2;
    return { x: ((px - x0) / escala - 1) / U, y: ((py - y0) / escala - 1) / U, px, py };
  };

  // Bucle: el dedo mueve al personaje (un paso cada PASO_MS) o, con una pregunta abierta, elige la respuesta.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let id;
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const s = st.current;
      const c = cursorRef.current?.current;
      if (!c || s.fin) return;
      if (camara && camEstado.current !== 'activo') return;
      const p = dedoEnLaberinto(c);
      const q = s.pregunta;
      if (q) {
        if (q.ok || !p || !c.visible) {
          c.dwell = 0;
          s.dwell = { k: -1, t: 0 };
          barrasRef.current.forEach((b) => b && (b.style.width = '0%'));
          return;
        }
        let sobre = -1;
        opcionesRef.current.forEach((el, k) => {
          if (!el || q.malas.includes(k)) return;
          const r = el.getBoundingClientRect();
          if (p.px >= r.left && p.px <= r.right && p.py >= r.top && p.py <= r.bottom) sobre = k;
        });
        if (sobre !== s.dwell.k) s.dwell = { k: sobre, t: t };
        const avance = sobre >= 0 ? Math.min(1, (t - s.dwell.t) / DWELL_MS) : 0;
        barrasRef.current.forEach((b, k) => b && (b.style.width = k === sobre ? `${Math.round(avance * 100)}%` : '0%'));
        c.dwell = c.pinch ? 0 : avance;
        if (sobre >= 0 && (c.pinch || avance >= 1)) {
          s.dwell = { k: -1, t: 0 };
          responderRef.current(sobre);
        }
        return;
      }
      // Camina solo con el puño cerrado (cámara) o presionando (sin cámara); con la mano abierta se queda quieto.
      const dt = Math.min(100, t - (s.tUltimo || t));
      s.tUltimo = t;
      const cerrada = c.visible && (camara ? c.puno : c.pinch);
      if (cerrada) {
        s.punoMs += dt;
        s.fueraMs = 0;
      } else {
        s.fueraMs += dt;
        if (s.fueraMs > PUNO_GRACIA_MS) s.punoMs = 0;
      }
      if (s.rearmar) {
        // acaba de salir de un portal: hasta soltar el puño (o el dedo) y pasar la espera, no camina
        if (!cerrada && t >= s.bloqueoHasta) s.rearmar = false;
        else s.punoMs = 0;
      }
      const quiereCaminar = !s.rearmar && s.punoMs >= (camara ? PUNO_MIN_MS : 0) && s.fueraMs <= PUNO_GRACIA_MS;
      if (quiereCaminar !== s.camina) {
        s.camina = quiereCaminar;
        setCaminando(quiereCaminar);
      }
      c.dwell = 0;
      if (s.pausa || !c.visible || !p || !quiereCaminar) return;
      if (t - s.tPaso < PASO_MS) return;
      const orden = ordenHacia(partida[s.idx].lab, s.estado.i, p.x, p.y);
      if (!orden) return;
      s.tPaso = t;
      caminar(orden, t);
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, camara]);

  // Teclado: flechas para mover y 1–4 para responder (alternativa sin cámara ni mouse).
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const alTeclar = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = st.current;
      if (s.pregunta) {
        if (/^[1-4]$/.test(e.key)) responderRef.current(Number(e.key) - 1);
        return;
      }
      const orden = { ArrowUp: 'arriba', ArrowDown: 'abajo', ArrowLeft: 'izquierda', ArrowRight: 'derecha' }[e.key];
      if (!orden || s.pausa || s.fin) return;
      e.preventDefault();
      s.tPaso = performance.now();
      caminar(orden, s.tPaso);
    };
    window.addEventListener('keydown', alTeclar);
    return () => window.removeEventListener('keydown', alTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  if (fase === 'fin') {
    const s = st.current;
    return (
      <FinJuego
        aciertos={logrados}
        total={n}
        puntos={puntos}
        mensaje={logrados === n ? (s.totalFallos === 0 ? '¡Sin una sola respuesta mal!' : `¡${personaje.nombre} salió por la puerta siempre!`) : logrados > 0 ? '¡Muy bien!' : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos: logrados, total: n, detalle: { puntos, llaves: s.llaves, fallos: s.totalFallos, portales: s.portales, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const x = estado.i % lab.cols;
  const y = Math.floor(estado.i / lab.cols);
  const metaX = lab.meta % lab.cols;
  const metaY = Math.floor(lab.meta / lab.cols);
  const puertaAbierta = tomadas.size >= casillasLlaves.length;
  const preguntaActual = pregunta ? preguntas[pregunta.k] : null;
  const vidas = Math.max(0, VIDAS_PORTALES - fallos);
  const ayuda = camara ? 'Lleva la mano hacia donde quieres ir y cierra el puño para caminar. Mano abierta: quieto.' : 'Presiona y arrastra hacia donde quieres ir (o usa las flechas).';
  const claseAviso = aviso?.tipo === 'ok' ? 'bg-[#047857]/90' : aviso?.tipo === 'mal' ? 'bg-[#be123c]/90' : 'bg-[#0f172a]/75';

  return (
    <div className="tarjeta ki-portal overflow-hidden p-1.5!">
    <style>{ESTILOS_TEMA}</style>
    <Escenario
      camara={camara}
      onSinCamara={pasarATocar}
      onEstado={(e) => (camEstado.current = e)}
      vertical={vertical}
      claseEscena={vertical ? 'escenario' : 'escenario [--ratio:1.333] [--max:48rem] [--reservado:12rem]'}
    >
      {(c) => {
        cursorRef.current = c;
        return (
          <div className="lp-fondo absolute inset-0 flex flex-col bg-gradient-to-b from-violet-200 via-indigo-100 to-sky-200">
            <Confetti key={confeti} activo={confeti > 0} />
            <h2 className="sr-only">{actividad.titulo || 'Laberinto de portales'}</h2>

            {/* marcador dentro de la escena */}
            <div className="relative z-10 flex shrink-0 flex-wrap items-center gap-1.5 px-2 pt-2 text-[#ffffff]">
              <span className="flex items-center gap-0.5 rounded-full bg-[#0f172a]/70 px-2 py-1" aria-label={`${vidas} vidas`}>
                {Array.from({ length: VIDAS_PORTALES }, (_, k) => (
                  <Heart key={k} className={`size-4 ${k < vidas ? 'fill-rose-500 text-rose-500' : 'fill-slate-500 text-slate-500'}`} aria-hidden="true" />
                ))}
              </span>
              {casillasLlaves.length > 0 && (
                <span className="ki-chip rounded-full bg-[#0f172a]/70 px-3 py-1 text-sm font-extrabold tabular-nums" aria-label={`${tomadas.size} de ${casillasLlaves.length} llaves`}>
                  🔑 {tomadas.size}/{casillasLlaves.length}
                </span>
              )}
              <span className="ki-chip rounded-full bg-[#0f172a]/70 px-3 py-1 text-sm font-extrabold tabular-nums" aria-label={`Laberinto ${idx + 1} de ${n}`}>
                {idx + 1}/{n}
              </span>
              <span className={`rounded-full px-3 py-1 text-sm font-extrabold ${caminando ? 'bg-[#047857]' : 'bg-[#0f172a]/70'}`} aria-label={caminando ? 'Caminando' : 'Quieto'}>
                {camara ? (caminando ? '✊ Camina' : '✋ Quieto') : caminando ? '👆 Camina' : '⏸ Quieto'}
              </span>
              <span className="flex-1" />
              {/* el botón no debe activar el cursor de la escena */}
              <span onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} className="pointer-events-auto">
                <BotonCambiarModo onConfirmar={volver} compacto />
              </span>
            </div>

            {/* el laberinto: llena lo que sobra */}
            <div className="relative min-h-0 flex-1 p-1.5">
              <svg
                ref={svgRef}
                viewBox={`-1 -1 ${lab.cols * U + 2} ${lab.filas * U + 2}`}
                className="block size-full"
                role="img"
                aria-label={`Laberinto de ${lab.cols} por ${lab.filas} casillas. ${personaje.nombre} está en la columna ${x + 1}, fila ${y + 1}; la puerta está en la columna ${metaX + 1}, fila ${metaY + 1} y está ${puertaAbierta ? 'abierta' : 'cerrada'}. Hay ${portales.length} ${portales.length === 1 ? 'pareja' : 'parejas'} de portales.`}
              >
                <rect x="-0.6" y="-0.6" width={lab.cols * U + 1.2} height={lab.filas * U + 1.2} rx="1.6" fill="#faf5ff" stroke="#5b21b6" strokeWidth=".5" />
                {[...visitadas].map((i) => (
                  <rect key={i} x={(i % lab.cols) * U} y={Math.floor(i / lab.cols) * U} width={U} height={U} fill="#ddd6fe" opacity=".8" />
                ))}
                {/* portales por parejas: el mismo color y el mismo símbolo en las dos puntas */}
                {portales.map(([a, b], k) => [a, b].map((cas) => {
                  const [cx, cy] = centro(cas, lab.cols);
                  const color = COLORES_PORTAL[k % COLORES_PORTAL.length];
                  return (
                    <g key={`${k}-${cas}`}>
                      <circle cx={cx} cy={cy} r={U * 0.4} fill={color} opacity=".25" />
                      <circle cx={cx} cy={cy} r={U * 0.4} fill="none" stroke={color} strokeWidth="1" strokeDasharray="2.2 1.6" className="lp-portal" />
                      <text x={cx} y={cy} fontSize="5" textAnchor="middle" dominantBaseline="central" className="lp-portal">🌀</text>
                      {salto?.hasta === cas && <circle key={salto.n} cx={cx} cy={cy} r={U * 0.45} fill="none" stroke={color} strokeWidth="1.4" className="lp-surge" />}
                    </g>
                  );
                }))}
                {/* al salir de un portal: flechas amarillas en los lados por donde se puede seguir */}
                {salto?.salidas?.map((o) => {
                  const [cx, cy] = centro(salto.hasta, lab.cols);
                  const giro = { arriba: 0, derecha: 90, abajo: 180, izquierda: 270 }[o];
                  return (
                    <g key={`${salto.n}-${o}`} transform={`translate(${cx} ${cy}) rotate(${giro}) translate(0 ${-U * 0.36})`}>
                      <polygon className="lp-flecha" points="0,-2.6 2.8,1.2 -2.8,1.2" fill="#facc15" stroke="#92400e" strokeWidth=".7" strokeLinejoin="round" />
                    </g>
                  );
                })}
                {/* la puerta de salida: cerrada (con candado) hasta tener todas las llaves */}
                <g className={puertaAbierta ? 'lp-latido' : ''}>
                  {puertaAbierta && <rect x={metaX * U + 0.6} y={metaY * U + 0.6} width={U - 1.2} height={U - 1.2} rx="1.6" fill="#fde047" opacity=".55" />}
                  <text x={metaX * U + U / 2} y={metaY * U + U / 2} fontSize="6.8" textAnchor="middle" dominantBaseline="central" opacity={puertaAbierta ? 1 : 0.85}>🚪</text>
                  {!puertaAbierta && <text x={metaX * U + U * 0.74} y={metaY * U + U * 0.78} fontSize="3.6" textAnchor="middle" dominantBaseline="central">🔒</text>}
                </g>
                {casillasLlaves.map((cas) => !tomadas.has(cas) && (
                  <g key={cas} className="lp-latido">
                    <text x={(cas % lab.cols) * U + U / 2} y={Math.floor(cas / lab.cols) * U + U / 2} fontSize="5.6" textAnchor="middle" dominantBaseline="central">🔑</text>
                  </g>
                ))}
                <path d={paredes} fill="none" stroke="#5b21b6" strokeWidth="1.15" strokeLinecap="round" />

                {/* el personaje: camina, baila al llegar; al salir de un portal aparece sin deslizarse */}
                <g style={{ transform: `translate(${(x + 0.5) * U}px, ${(y + 0.5) * U}px)`, transition: salto ? 'none' : `transform ${PASO_MS - 20}ms ease-in-out` }}>
                  <g className="lp-respira">
                    <g style={{ transform: personaje.imagen ? undefined : `scaleX(${mirar.current})` }}>
                      <g key={accion.n} className={accion.tipo === 'camina' ? 'lp-camina' : accion.tipo === 'baila' ? 'lp-baila' : ''}>
                        {personaje.imagen
                          ? <image href={personaje.imagen} x={-U * 0.4} y={-U * 0.4} width={U * 0.8} height={U * 0.8} preserveAspectRatio="xMidYMid meet" />
                          : <text fontSize="6.2" textAnchor="middle" dominantBaseline="central" y=".3">{personaje.emoji}</text>}
                      </g>
                    </g>
                  </g>
                </g>
              </svg>
            </div>

            {/* mensaje de estado: una sola línea, de alto constante */}
            <p role="status" aria-live="polite" className={`relative z-10 mx-1.5 mb-1.5 flex min-h-10 shrink-0 items-center justify-center rounded-2xl px-3 text-center text-sm leading-tight font-extrabold text-[#ffffff] ${claseAviso}`}>
              <span className="line-clamp-2">{aviso?.texto || ayuda}</span>
            </p>

            {/* la pregunta de la llave: se elige dejando el dedo quieto sobre la respuesta */}
            {pregunta && preguntaActual && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/70 p-2.5" role="dialog" aria-modal="true" aria-label="Pregunta para conseguir la llave">
                <div className="lp-pregunta flex max-h-full w-full max-w-md flex-col gap-2 overflow-y-auto rounded-3xl bg-[#ffffff] p-3 shadow-2xl">
                  <p className="lp-cab text-center text-sm font-extrabold text-[#b45309]">🔑 {camara ? 'Deja el dedo sobre la respuesta' : 'Toca la respuesta'} para conseguir la llave</p>
                  <p className="lp-texto text-center text-lg leading-snug font-black text-[#0f172a]">{preguntaActual.pregunta}</p>
                  <div className="lp-opciones grid grid-cols-1 gap-2">
                    {preguntaActual.opciones.map((op, k) => {
                      const mala = pregunta.malas.includes(k);
                      const buena = pregunta.ok && k === preguntaActual.correcta;
                      return (
                        <div
                          key={k}
                          ref={(el) => { opcionesRef.current[k] = el; }}
                          className={`lp-opcion ${buena ? 'lp-bien' : mala ? 'lp-mal' : ''} relative flex min-h-14 items-center gap-2 overflow-hidden rounded-2xl border-2 px-3 py-2 text-left text-base font-extrabold shadow-sm ${buena ? 'border-[#047857] bg-[#d1fae5] text-[#064e3b]' : mala ? 'border-[#be123c] bg-[#ffe4e6] text-[#9f1239] line-through opacity-80' : 'border-[#7c3aed] bg-[#f5f3ff] text-[#0f172a]'}`}
                        >
                          <span ref={(el) => { barrasRef.current[k] = el; }} className="absolute inset-y-0 left-0 w-0 bg-[#7c3aed]/25" aria-hidden="true" />
                          <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full text-sm text-[#ffffff]" style={{ background: mala ? '#be123c' : buena ? '#047857' : COLOR }} aria-hidden="true">{k + 1}</span>
                          <span className="relative min-w-0 flex-1 break-words">{op}</span>
                        </div>
                      );
                    })}
                  </div>
                  <p role="status" aria-live="polite" className="lp-nota min-h-5 text-center text-sm font-bold text-[#475569]">
                    {pregunta.ok ? (preguntaActual.explicacion || '¡Correcto!') : pregunta.malas.length ? `Casi… prueba otra. Te ${vidas === 1 ? 'queda 1 vida' : `quedan ${vidas} vidas`}.` : ''}
                  </p>
                </div>
              </div>
            )}
            <style>{ESTILOS}</style>
          </div>
        );
      }}
    </Escenario>
    </div>
  );
}

export default function LaberintoPortales({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const cfg = configPortales(actividad);
  const personaje = personajeDe(cfg);
  const quien = `${personaje.nombre.toLowerCase()} ${personaje.emoji}`.trim();
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Laberinto de portales"
      instruccion={actividad.instruccion || `Cierra el puño para que ${quien} camine hacia tu mano; ábrela para que pare. Recoge las llaves 🔑 y llega a la puerta 🚪.`}
      icono={Compass}
      color={COLOR}
      reglas={[cfg.llaves > 0 ? `${cfg.llaves === 1 ? '1 llave' : `${cfg.llaves} llaves`} por laberinto` : 'Llega a la puerta', cfg.portales > 0 ? 'Portales 🌀 en parejas' : 'Solo un camino sale', 'Puño = camina · mano abierta = quieto', `${VIDAS_PORTALES} vidas`]}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} {...p} />}
    </ModoCamara>
  );
}
