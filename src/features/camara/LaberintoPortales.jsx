import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Grab, Hand, KeyRound } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { CSS_ESTANDAR, CintaPregunta, FilaEstandar } from '../games/Estandar.jsx';
import TableroLaberinto, { ESTILOS_LABERINTO, U } from '../games/TableroLaberinto.jsx';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import {
  COLORES_PORTAL, PASO_MS, PORTAL_ESPERA_MS, armarPartidaPortales, configPortales, ordenHacia, pasoConPortales, personajeDe,
} from '../../dominio/juegos/portalesLogica.js';

// Laberinto de portales: el estudiante lleva a un personaje por un laberinto con la MANO frente a la cámara: la mueve hacia donde
// quiere ir y CIERRA el puño para que el personaje camine hacia ella (sin atravesar paredes); con la mano abierta se queda quieto. Solo un camino llega a la puerta; los demás son callejones.
// La puerta abre con todas las llaves: al pisar una sale una pregunta que se responde dejando el dedo sobre la respuesta
// (o juntando pulgar e índice). Los portales van por parejas del mismo color: al pisar uno, el personaje sale por el otro.
// { tipo: "camara-portales", titulo, instruccion?, nivel?: "facil" | "medio" | "dificil", laberintos?: 1 a 5, llaves?: 0 a 5,
//   portales?: 0 a 3 (parejas), personaje?, personajeImagen?, preguntas?: [{ pregunta, opciones, correcta }] (laberintos × llaves) }
// Sin cámara se camina presionando y arrastrando (mouse o dedo en la pantalla): camina mientras se mantiene presionado.

const COLOR = '#be185d'; // rosa vivo (-700): cinta de la pregunta, paredes del laberinto y avance
const ESPERA_GRACIA_MS = 200; // la mano debe quedarse un instante sobre una respuesta antes de que empiece a cerrarse el anillo
const ESPERA_MS = 800; // y luego el anillo tarda esto en cerrarse y elegir
const PUNO_MIN_MS = 120; // puño sostenido antes de caminar (cerrar la mano pasa por gestos intermedios)
const PUNO_GRACIA_MS = 160; // un cuadro dudoso de la cámara no detiene al personaje
const PAUSA_META_MS = 1800;
const PAUSA_FALLO_MS = 1900;
const PAUSA_LLAVE_MS = 1100;
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';

// Estilo sobrio: la escena ocupa toda la pantalla (sin bandas ni marco) y se queda clara también en el modo nocturno.
const ESTILOS_TEMA = `${CSS_ESTANDAR}
.modo-juego > .tarjeta.ki-portal, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-portal { padding: .25rem !important; background: transparent !important; border: 0 !important; box-shadow: none !important; display: flex !important; flex-direction: column; }
@media (min-width: 640px) and (orientation: landscape) { .modo-juego .tarjeta.ki-portal > .esc-camara > .esc-area > .escenario.esc-ancha { width: 100cqw; height: 100cqh; } }
.ki-portal .escenario { border-radius: 1rem; }
.ki-portal .lp-fondo { background: #fce7f3; }
.ki-portal .lp-fondo.lp-cam { background: transparent; }
.ki-portal .lp-fondo.lp-cam .lp-tablero > svg { background: rgb(255 255 255 / .74); border-radius: .9rem; }
.ki-portal .ab-modo { position: relative; flex: 1 1 0; min-width: 3rem; height: 3rem; }
.ki-portal .ab-modo > button { position: absolute; right: 0; top: 50%; translate: 0 -50%; white-space: nowrap; }
.ki-portal .lp-paso { display: flex; align-items: center; justify-content: center; width: 2.75rem; height: 2.75rem; border-radius: 999px; background: #94a3b8; color: #ffffff; transition: background-color .12s; }
.ki-portal .lp-paso.lp-activa { background: #15803d; }
.ki-portal .lp-aviso { position: absolute; z-index: 15; left: 50%; bottom: .75rem; transform: translateX(-50%); width: max-content; max-width: min(92%, 34rem); border-radius: 999px; padding: .5rem 1rem; text-align: center; font-size: .95rem; font-weight: 800; line-height: 1.2; color: #ffffff; pointer-events: none; }
.ki-portal .lp-aviso.lp-temp { animation: lp-aviso 3s ease both; }
@keyframes lp-aviso { 0% { opacity: 0; } 8% { opacity: 1; } 82% { opacity: 1; } 100% { opacity: 0; } }
.ki-portal .lp-pregunta { border: 2px solid var(--std-color); }
.ki-portal .lp-cab { display: flex; align-items: center; justify-content: center; gap: .35rem; color: #475569; font-size: .9rem; font-weight: 800; }
.ki-portal .lp-opcion { position: relative; --k: #1d4ed8; --kb: #dbeafe; }
.ki-portal .lp-opcion:nth-child(2) { --k: #6d28d9; --kb: #ede9fe; }
.ki-portal .lp-opcion:nth-child(3) { --k: #0f766e; --kb: #ccfbf1; }
.ki-portal .lp-opcion:nth-child(4) { --k: #c2410c; --kb: #ffedd5; }
.ki-portal .lp-opcion.lp-neutra { border-color: var(--k); background: var(--kb); }
.ki-portal .lp-num { background: var(--k); }
.ki-portal .lp-anillo { position: absolute; inset: calc(-.7rem * (1 - var(--p, 0))); border-radius: 1.3rem; border: .22rem solid var(--k); opacity: var(--p, 0); pointer-events: none; }
.ki-portal .lp-opcion.lp-mal { animation: lp-tiembla .4s ease-in-out; }
@keyframes lp-tiembla { 0%, 100% { transform: none; } 25% { transform: translateX(-5px); } 50% { transform: translateX(4px); } 75% { transform: translateX(-2px); } }
/* escena baja (celular en horizontal): el HUD pasa a una columna a la izquierda y el laberinto toma todo el alto */
@container (max-height: 300px) {
  .lp-hud { position: absolute; top: .4rem; left: .4rem; padding: 0; }
  .lp-hud .std-fila { flex-direction: column; align-items: flex-start; gap: .3rem; }
  .lp-hud .std-fila > * { order: 2; }
  .lp-hud .std-prog { order: 0; width: 5.5rem; }
  .lp-hud .std-vidas { order: 1; margin-left: 0; }
  .ki-portal .lp-hud .ab-modo { flex: none; width: 3rem; }
  .ki-portal .lp-hud .ab-modo > button { right: auto; left: 0; }
  .lp-tablero { padding: .25rem; }
}
@container (max-height: 340px) {
  .lp-pregunta { gap: .3rem !important; padding: .5rem !important }
  .lp-pregunta .lp-cab { display: none }
  .lp-pregunta .std-pregunta h2 { font-size: 1rem !important; line-height: 1.15 !important }
  .lp-pregunta .lp-opciones { grid-template-columns: 1fr 1fr }
  .lp-pregunta .lp-opcion { min-height: 2.9rem !important; padding: .25rem .5rem !important; font-size: .95rem !important }
  .lp-pregunta .lp-nota { min-height: 0 !important; font-size: .875rem !important }
}
@media (prefers-reduced-motion: reduce) { .ki-portal :is(.lp-opcion, .lp-aviso) { animation: none !important; } .ki-portal .lp-paso { transition: none; } }
${ESTILOS_LABERINTO}
`;

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const maxVidas = vidasJuego(actividad, 3);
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
  const [pregunta, setPreguntaEstado] = useState(null); // { k, malas, ok, animo }
  const [fallos, setFallos] = useState(0);
  const [logrados, setLogrados] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto, n }
  const nAviso = useRef(0);
  const [accion, setAccion] = useState({ tipo: 'quieto', n: 0 });
  const [caminando, setCaminando] = useState(false); // puño cerrado (o presionando, sin cámara): se muestra en el marcador

  const cursorRef = useRef(null);
  const camEstado = useRef('inactivo');
  const svgRef = useRef(null);
  const opcionesRef = useRef([]);
  const anillosRef = useRef([]);
  const st = useRef({ idx: 0, estado: { i: partida[0].lab.inicio, dir: partida[0].dir }, tomadas: new Set(), pregunta: null, pausa: false, fin: false, fallos: 0, logrados: 0, llaves: 0, totalFallos: 0, seguidas: 0, tPaso: 0, tAviso: 0, punoMs: 0, fueraMs: 0, tUltimo: 0, camina: false, rearmar: false, bloqueoHasta: 0, portales: 0, dwell: { k: -1, t: 0 }, anillo: [] });
  const temporizadores = useRef([]);
  const agendar = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  const avisar = (a) => setAviso({ ...a, n: (nAviso.current += 1) });
  const setPregunta = (q) => {
    st.current.pregunta = q;
    st.current.dwell = { k: -1, t: 0 };
    setPreguntaEstado(q);
  };
  const mirar = useRef(1); // el emoji mira a la izquierda: 1 = tal cual, −1 = volteado hacia la derecha
  if (estado.dir === 1) mirar.current = -1;
  else if (estado.dir === 3) mirar.current = 1;

  const { lab, llaves: casillasLlaves, preguntas, portales } = partida[idx];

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
    if (!q || q.ok || s.fin || s.fallos >= maxVidas || q.malas.includes(opcion)) return;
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
    s.fallos += 1;
    s.totalFallos += 1;
    s.seguidas = seguidasTras(s.seguidas, false);
    setFallos(s.fallos);
    sonar('incorrecto');
    vibrar([80, 40, 80]);
    setPregunta({ ...q, malas: [...q.malas, opcion] });
    if (s.fallos >= maxVidas) {
      s.pausa = true;
      avisar({ tipo: 'mal', texto: 'Sin vidas' });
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
        sonar('incorrecto');
        vibrar(60);
        avisar({ tipo: 'info', texto: 'Faltan llaves' });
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
      setPregunta({ k, malas: [], ok: false, animo: '' });
      return;
    }
    if (r.resultado === 'meta') {
      s.pausa = true;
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
    const pintarAnillos = (activo, avance) => {
      const s = st.current;
      anillosRef.current.forEach((el, k) => {
        if (!el) return;
        const p = k === activo ? Math.round(avance * 20) / 20 : 0;
        if (s.anillo[k] !== p) {
          s.anillo[k] = p;
          el.style.setProperty('--p', String(p));
        }
      });
    };
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const s = st.current;
      if (document.hidden) {
        s.tUltimo = 0;
        return;
      }
      const c = cursorRef.current?.current;
      if (!c || s.fin) return;
      if (camara && camEstado.current !== 'activo') return;
      const p = dedoEnLaberinto(c);
      const q = s.pregunta;
      if (q) {
        if (q.ok || !p || !c.visible) {
          c.dwell = 0;
          s.dwell = { k: -1, t: 0 };
          pintarAnillos(-1, 0);
          return;
        }
        let sobre = -1;
        opcionesRef.current.forEach((el, k) => {
          if (!el || q.malas.includes(k)) return;
          const r = el.getBoundingClientRect();
          if (p.px >= r.left && p.px <= r.right && p.py >= r.top && p.py <= r.bottom) sobre = k;
        });
        if (sobre !== s.dwell.k) s.dwell = { k: sobre, t };
        // 200 ms de gracia (pasar la mano por encima no cuenta) y luego el anillo se contrae durante 800 ms
        const avance = sobre >= 0 ? Math.min(1, Math.max(0, (t - s.dwell.t - ESPERA_GRACIA_MS) / ESPERA_MS)) : 0;
        pintarAnillos(sobre, avance);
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
        mensaje={logrados === n ? (s.totalFallos === 0 ? '¡Sin una sola respuesta mal!' : `¡${personaje.nombre} salió por la puerta siempre!`) : logrados > 0 ? '¡Muy bien!' : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos: logrados, total: n, detalle: { llaves: s.llaves, fallos: s.totalFallos, portales: s.portales, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const x = estado.i % lab.cols;
  const y = Math.floor(estado.i / lab.cols);
  const metaX = lab.meta % lab.cols;
  const metaY = Math.floor(lab.meta / lab.cols);
  const puertaAbierta = tomadas.size >= casillasLlaves.length;
  const preguntaActual = pregunta ? preguntas[pregunta.k] : null;
  const vidas = Math.max(0, maxVidas - fallos);
  const claseAviso = aviso?.tipo === 'ok' ? 'bg-[#047857]' : aviso?.tipo === 'mal' ? 'bg-[#be123c]' : 'bg-[#1e293b]';

  return (
    <div className="tarjeta ki-portal overflow-hidden" style={{ '--std-color': COLOR }}>
    <style>{ESTILOS_TEMA}</style>
    <Escenario
      camara={camara}
      onSinCamara={pasarATocar}
      onEstado={(e) => (camEstado.current = e)}
      claseEscena={vertical ? 'escenario esc-llena [--ratio:.75]' : 'escenario esc-ancha [--ratio:1.333]'}
    >
      {(c) => {
        cursorRef.current = c;
        return (
          <div className={`lp-fondo ${camara ? 'lp-cam' : ''} absolute inset-0 flex flex-col`}>
            <h2 className="sr-only">{actividad.titulo || 'Laberinto de portales'}</h2>

            {/* una sola fila (estándar): avance por laberinto · (con cámara) semáforo de caminar: verde con el puño cerrado, gris con la mano abierta · «Cambiar modo» · corazones */}
            <div className="lp-hud relative z-10 shrink-0 px-2 pt-2">
              <FilaEstandar hechas={Math.min(idx, n)} total={n} etiqueta={`Laberinto ${idx + 1} de ${n}`} vidas={vidas} maxVidas={maxVidas} sobreVideo={camara}>
                {camara && (
                  <span className={`lp-paso ${caminando ? 'lp-activa' : ''}`} role="img" aria-label={caminando ? 'Caminando' : 'Quieto'}>
                    {caminando ? <Grab className="size-6" aria-hidden="true" /> : <Hand className="size-6" aria-hidden="true" />}
                  </span>
                )}
                {/* el botón no debe activar el cursor de la escena */}
                <span onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} className="ab-modo">
                  <BotonCambiarModo onConfirmar={volver} compacto />
                </span>
              </FilaEstandar>
            </div>

            {/* el laberinto: llena todo lo que sobra */}
            <div className="lp-tablero relative min-h-0 flex-1 px-1.5 pt-1 pb-1.5">
              <TableroLaberinto
                svgRef={svgRef}
                lab={lab}
                casilla={estado.i}
                visitadas={visitadas}
                tomadas={tomadas}
                llaves={casillasLlaves}
                abierta={puertaAbierta}
                portales={portales}
                coloresPortal={COLORES_PORTAL}
                salto={salto}
                personaje={personaje}
                mirar={mirar.current}
                accion={accion}
                tema="portales"
                pasoMs={PASO_MS - 20}
                etiqueta={`Laberinto de ${lab.cols} por ${lab.filas} casillas. ${personaje.nombre} está en la columna ${x + 1}, fila ${y + 1}; la puerta está en la columna ${metaX + 1}, fila ${metaY + 1} y está ${puertaAbierta ? 'abierta' : 'cerrada'}. Hay ${portales.length} ${portales.length === 1 ? 'pareja' : 'parejas'} de portales.`}
              />
            </div>

            {/* aviso breve: aparece al pasar algo y se apaga solo (no ocupa lugar) */}
            {aviso && (
              <p key={aviso.n} role="status" aria-live="polite" className={`lp-aviso lp-temp ${claseAviso}`}>{aviso.texto}</p>
            )}

            {/* la pregunta de la llave: se elige dejando la mano quieta sobre la respuesta hasta que se cierra el anillo */}
            {pregunta && preguntaActual && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/55 p-2.5" role="dialog" aria-modal="true" aria-label="Pregunta para conseguir la llave">
                <div className="lp-pregunta flex max-h-full w-full max-w-xl flex-col gap-2.5 overflow-y-auto rounded-2xl bg-[#ffffff] p-3.5">
                  <p className="lp-cab"><KeyRound className="size-5" aria-hidden="true" /> Llave {Math.min(tomadas.size + (pregunta.ok ? 0 : 1), casillasLlaves.length)} de {casillasLlaves.length}</p>
                  <CintaPregunta texto={preguntaActual.pregunta} etiqueta="Escuchar la pregunta" />
                  <div className="lp-opciones grid grid-cols-1 gap-3">
                    {preguntaActual.opciones.map((op, k) => {
                      const mala = pregunta.malas.includes(k);
                      const buena = pregunta.ok && k === preguntaActual.correcta;
                      return (
                        <div
                          key={k}
                          ref={(el) => { opcionesRef.current[k] = el; }}
                          className={`lp-opcion ${mala ? 'lp-mal' : ''} flex min-h-16 items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left text-lg font-extrabold ${buena ? 'border-[#047857] bg-[#d1fae5] text-[#064e3b]' : mala ? 'border-[#be123c] bg-[#ffe4e6] text-[#9f1239] line-through opacity-80' : 'lp-neutra text-[#0f172a]'}`}
                        >
                          <span ref={(el) => { anillosRef.current[k] = el; }} className="lp-anillo" aria-hidden="true" />
                          <span className="lp-num flex size-9 shrink-0 items-center justify-center rounded-full text-base text-[#ffffff]" style={mala ? { background: '#be123c' } : buena ? { background: '#047857' } : undefined} aria-hidden="true">{k + 1}</span>
                          <span className="min-w-0 flex-1 break-words">{op}</span>
                        </div>
                      );
                    })}
                  </div>
                  <p role="status" aria-live="polite" className="lp-nota min-h-6 text-center text-base font-bold text-[#475569]">
                    {pregunta.ok ? (pregunta.animo || preguntaActual.explicacion || '¡Correcto!') : pregunta.malas.length ? `Prueba otra. Te ${vidas === 1 ? 'queda 1 vida' : `quedan ${vidas} vidas`}.` : ''}
                  </p>
                </div>
              </div>
            )}
          </div>
        );
      }}
    </Escenario>
    </div>
  );
}

export default function LaberintoPortales({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  const cfg = configPortales(actividad);
  const personaje = personajeDe(cfg);
  const quien = personaje.nombre.toLowerCase();
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Laberinto de portales"
      instruccion={actividad.instruccion || `Cierra el puño para que ${quien} camine hacia tu mano; ábrela para que pare. Recoge las llaves y llega a la puerta.`}
      icono={Compass}
      color={COLOR}
      reglas={[cfg.llaves > 0 ? `${cfg.llaves === 1 ? '1 llave' : `${cfg.llaves} llaves`} por laberinto${cfg.portales > 0 ? ' · portales en parejas' : ''}` : cfg.portales > 0 ? 'Llega a la puerta · portales en parejas' : 'Llega a la puerta', 'Cámara: puño camina · mano abierta, quieto', 'Sin cámara: presiona y arrastra, o flechas', cfg.llaves > 0 ? `${maxVidas} vidas · en cada llave, deja la mano sobre la respuesta (o 1 a 4)` : `${maxVidas} vidas`]}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} {...p} />}
    </ModoCamara>
  );
}
