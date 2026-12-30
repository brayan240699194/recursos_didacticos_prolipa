import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowBigUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, useCuentaRegresiva } from './comun.jsx';
import { AvisoEscena, CabAccion, cssAccion, useBucle, useSeguidas } from './accionCompacta.jsx';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import { enModoEvaluacion } from '../../dominio/comun/modoEvaluacion.js';
import {
  DWELL_ELEGIR, LETRAS, avanzarFoco, cajaFicha, fichaEnFoco, cajaPuerta, crearJugador, cuerpo, generarNivel, lineasLetrero, paso,
  rondasDe, segundosDe, solapa, teclaAAccion, ubicarLetrero,
} from '../../dominio/juegos/plataformasLogica.js';

// Salta y responde
// El niño recorre plataformas, toma la ficha con la respuesta correcta y llega a la puerta antes de que se
// acabe el tiempo. Cada ficha lleva encima un letrero con su respuesta completa. Una ficha equivocada quita una vida
// (y se apaga con borde rojo); la correcta se confirma con borde verde y abre la puerta. Si se acaba el tiempo se pierde
// una vida y la misma pregunta vuelve con otro nivel. Sirve para cualquier materia y grado (formato de `rondas`).
// Controles: A/D o flechas y W/↑/espacio; con el dedo, botones de izquierda, derecha y un botón grande de saltar.
// Elegir una ficha es deliberado: hay que pararse sobre ella (un aro se llena en medio segundo). Saltar cerca o rozarla no cuenta.
//
// { tipo: "salta-responde", titulo?, instruccion?, segundos?: 15..90,
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }   (alias: preguntas)

/** Celular en vertical: se usa un mundo alto (12×16). Se decide al empezar. */
const esCelularVertical = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches;

/** El dibujo del niño se ve un poco más grande que su caja de choque (que es más pequeña: perdona los roces). */
const ESCALA_NINO = 1.2;

// Colores de las fichas (el verde queda para «correcta» y el rojo para «equivocada»)
const COLORES = ['#2563eb', '#7c3aed', '#b45309', '#475569'];
const VERDE = '#15803d';
const ROJO = '#be123c';
const PAUSA_OK_MS = 1400;
const PAUSA_FALLO_MS = 1500;

/**
 * Encuadre del mundo (de `AN`×`AL` unidades) dentro de la caja `w`×`h` px. Deja libre una franja a la izquierda (`rc`:
 * la cabecera flotante y los botones) o abajo (`rb`: los botones en vertical) y alinea el mundo abajo; lo que sobra se
 * rellena con fondo liso y no deja bandas vacías.
 */
function vistaDe(w, h, rc, rb, AN, AL) {
  const S = Math.max(8, Math.min((w - rc - 24) / AN, (h - rb) / AL)); // 24 px de margen
  const px = rc + (w - rc - AN * S) / 2;
  const py = h - rb - AL * S;
  const r = (n) => Math.round(n * 100) / 100;
  return { x0: r(-px / S), y0: r(-py / S), w: r(w / S), h: r(h / S), S };
}

const ESTILOS = `
.ac-salta .ac-escena { background: #7dd3fc; }
:root.oscuro .ac-salta .ac-escena { background: #10303f; }
.ac-salta .pp-suelo { fill: #4ade80; }
.ac-salta .pp-ficha-flota { transform-box: fill-box; transform-origin: center; animation: pp-flota 1.8s ease-in-out infinite; }
.ac-salta .pp-ficha-buena { transform-box: fill-box; transform-origin: center; animation: pp-buena .6s cubic-bezier(.34,1.56,.64,1) forwards; }
.ac-salta .pp-ficha-mala { transform-box: fill-box; transform-origin: center; animation: pp-mala .5s ease-in-out; }
.ac-salta .pp-onda { transform-box: fill-box; transform-origin: center; animation: pp-onda .7s ease-out forwards; }
.ac-salta .pp-onda2 { animation-delay: .15s; opacity: 0; animation-fill-mode: backwards; }
.ac-salta .pp-brillo { transform-box: fill-box; transform-origin: center; animation: pp-brillo .7s ease-out forwards; }
.ac-salta .pp-polvo { transform-box: fill-box; transform-origin: center; animation: pp-polvo .5s ease-out forwards; }
.ac-salta .pp-polvo2 { --d: .45; }
.ac-salta .pp-puerta-abre { transform-box: fill-box; transform-origin: 50% 100%; animation: pp-puerta .7s cubic-bezier(.34,1.56,.64,1); }
.ac-salta .pp-ok::after { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none; background: radial-gradient(circle at 50% 60%, rgba(74,222,128,.5), transparent 65%); animation: pp-destello-esc .8s ease-out forwards; }
.ac-salta .pp-ok > svg { animation: pp-zoom .6s cubic-bezier(.34,1.56,.64,1); }
.ac-salta .pp-mal > svg { animation: pp-sacude .45s ease-in-out; }
@keyframes pp-flota { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-.14px); } }
@keyframes pp-buena { 0% { transform: scale(1); } 40% { transform: scale(1.5); } 100% { transform: scale(0); opacity: 0; } }
@keyframes pp-mala { 0%, 100% { transform: none; } 20% { transform: translateX(-.18px) rotate(-8deg); } 40% { transform: translateX(.18px) rotate(8deg); } 60% { transform: translateX(-.1px); } }
@keyframes pp-onda { from { opacity: .95; transform: scale(.6); } to { opacity: 0; transform: scale(2.6); } }
@keyframes pp-brillo { from { opacity: 1; transform: rotate(var(--a)) translateX(.2px) scale(1.2); } to { opacity: 0; transform: rotate(var(--a)) translateX(.95px) scale(.2); } }
@keyframes pp-polvo { from { opacity: .8; transform: translate(0, 0) scale(.4); } to { opacity: 0; transform: translate(0, -.2px) scale(1.7); } }
@keyframes pp-puerta { 0% { transform: scale(1); } 45% { transform: scale(1.1, 1.04); } 100% { transform: scale(1); } }
@keyframes pp-destello-esc { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; } }
@keyframes pp-zoom { 0%, 100% { transform: scale(1); } 40% { transform: scale(1.035); } }
@keyframes pp-sacude { 0%, 100% { transform: none; } 20% { transform: translateX(-7px); } 40% { transform: translateX(6px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(2px); } }
@media (prefers-reduced-motion: reduce) { .ac-salta :is(.pp-ficha-flota, .pp-onda, .pp-brillo, .pp-polvo, .pp-puerta-abre, .pp-ok::after, .pp-ok > svg, .pp-mal > svg, .pp-ficha-mala) { animation: none; } .ac-salta .pp-ficha-buena { animation: none; opacity: 0; } }
.ac-salta .pp-plat { fill: #0e7490; }
:root.oscuro .ac-salta .pp-suelo { fill: #1e3a4a; }
:root.oscuro .ac-salta .pp-plat { fill: #67e8f9; }
.ac-salta .pp-tiempo { position: absolute; z-index: 3; left: 0; right: 0; top: 0; height: .3rem; background: rgba(15,23,42,.12); pointer-events: none; }
.ac-salta .pp-tiempo i { display: block; width: 100%; height: 100%; transform-origin: left; background: #0e7490; border-radius: 0 .3rem .3rem 0; transition: transform .17s linear, background .3s; }
.ac-salta .pp-tiempo[data-bajo="1"] i { background: #be123c; }
.ac-salta .pp-ctl { position: absolute; z-index: 4; left: .6rem; right: .6rem; bottom: .6rem; display: grid; grid-template-columns: 1fr 2fr 1fr; gap: .85rem; }
.ac-salta .pp-ctl .ac-tecla { width: 100%; height: 4.25rem; gap: .4rem; font-size: 1.1rem; font-weight: 900; touch-action: none; user-select: none; }
.ac-salta .pp-ctl .ac-tecla svg { width: 2.1rem; height: 2.1rem; }
@media (min-width: 640px) and (orientation: landscape) {
  .ac-salta .pp-ctl { right: auto; left: .55rem; bottom: .55rem; width: var(--ac-col); grid-template-columns: 1fr 1fr; gap: .45rem; }
  .ac-salta .pp-ctl .pp-salto { grid-column: 1 / -1; order: -1; height: 4rem; }
  .ac-salta .pp-ctl .ac-tecla { height: 3.75rem; }
}
@media (orientation: landscape) and (max-height: 500px) { .ac-salta .pp-ctl .pp-salto { height: 3.75rem; } .ac-salta .pp-ctl .ac-tecla { height: 3.5rem; } }
`;

export default function SaltaResponde({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = useMemo(() => rondasDe(actividad), [actividad]);
  const segundos = useMemo(() => segundosDe(actividad), [actividad]);
  const seguidas = useSeguidas();
  const [vertical] = useState(esCelularVertical);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('juego'); // juego | ok | perdida
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [agotadas, setAgotadas] = useState(0);
  const [nivel, setNivel] = useState(null);
  const [tomadas, setTomadas] = useState([]); // opciones ya tomadas en esta pregunta (la correcta y las equivocadas)
  const [abierta, setAbierta] = useState(false);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto, extra? }
  const [clave, setClave] = useState(0);
  const [vista, setVista] = useState(null);

  const ronda = rondas[i];
  const escena = useRef(null);
  const personaje = useRef(null);
  const aro = useRef(null); // aro de elección sobre la ficha en foco
  const aroAvance = useRef(null);
  const elastico = useRef(null); // cuerpo del niño: se estira al saltar y se aplasta al caer
  const anim = useRef({ vyAntes: 0, sueloAntes: true, aplasta: 0, sy: 1 });
  const [polvo, setPolvo] = useState(null); // { x, y, k }: nube al caer
  const jugador = useRef(crearJugador(1, 11));
  const entrada = useRef({ izq: false, der: false, salto: false });
  const refs = useRef({ nivel: null, abierta: false, etapa: 'juego', tomadas: new Set(), errorEnRonda: false, tiempos: [], avisoPuerta: 0, vidas: maxVidas, plantilla: null, foco: null });
  const timers = useRef(new Set());
  const tAviso = useRef(0);
  const accion = useRef({});

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** Muestra un aviso y, si `ms`, lo quita pasado ese tiempo (un aviso nuevo cancela el borrado del anterior). */
  const avisar = (a, ms = 0) => {
    clearTimeout(tAviso.current);
    setAviso(a);
    if (ms) tAviso.current = setTimeout(() => setAviso(null), ms);
  };
  useEffect(() => () => clearTimeout(tAviso.current), []);

  const irA = (e) => {
    refs.current.etapa = e;
    setEtapa(e);
  };

  /** Nivel nuevo para la pregunta `indice`. `repite`: la misma pregunta tras agotarse el tiempo. */
  const prepararRonda = (indice, repite = false) => {
    const r = rondas[indice];
    if (!r) return;
    const n = generarNivel(r.opciones.length, Math.random, refs.current.plantilla, vertical);
    const s = refs.current;
    s.nivel = n;
    s.plantilla = n.id;
    s.abierta = false;
    s.tomadas = new Set();
    s.avisoPuerta = 0;
    s.foco = null;
    if (!repite) s.errorEnRonda = false;
    jugador.current = crearJugador(n.inicio.x, n.inicio.y);
    entrada.current = { izq: false, der: false, salto: false };
    setNivel(n);
    setTomadas([]);
    setAbierta(false);
    avisar(null);
    setClave((c) => c + 1);
    irA('juego');
  };

  const empezar = () => {
    const s = refs.current;
    s.errorEnRonda = false;
    s.tiempos = [];
    s.vidas = maxVidas;
    s.plantilla = null;
    seguidas.fallo();
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setAgotadas(0);
    setFase('juego');
    prepararRonda(0);
  };

  const perderVida = (texto, despues) => {
    const s = refs.current;
    s.vidas -= 1;
    setVidas(s.vidas);
    if (s.vidas <= 0) {
      irA('perdida');
      avisar({ tipo: 'mal', texto: '¡Se acabaron las vidas!' });
      esperar(() => setFase('fin'), PAUSA_FALLO_MS);
    } else {
      avisar({ tipo: 'mal', texto }, PAUSA_FALLO_MS - 100);
      despues?.();
    }
  };

  const fraccion = useCuentaRegresiva(
    segundos,
    fase === 'juego' && etapa === 'juego',
    () => {
      if (refs.current.etapa !== 'juego') return;
      irA('perdida');
      refs.current.errorEnRonda = true;
      seguidas.fallo();
      setAgotadas((a) => a + 1);
      sonar('choque');
      vibrar([90, 40, 90]);
      perderVida('Se acabó el tiempo. Otra vez', () => esperar(() => prepararRonda(i, true), PAUSA_FALLO_MS));
    },
    clave,
  );
  const fr = fraccion ?? 1;

  // Acciones que el bucle llama (siempre ven el estado más reciente)
  accion.current.recoger = (ficha) => {
    const s = refs.current;
    if (s.etapa !== 'juego' || s.tomadas.has(ficha.opcion)) return;
    s.tomadas.add(ficha.opcion);
    setTomadas([...s.tomadas]);
    if (ficha.opcion === ronda.correcta) {
      s.abierta = true;
      setAbierta(true);
      sonar('moneda');
      vibrar(30);
    } else {
      s.errorEnRonda = true;
      seguidas.fallo();
      setFallos((f) => f + 1);
      sonar('incorrecto');
      vibrar([60, 30, 60]);
      perderVida('Esa no es');
    }
  };
  accion.current.llegar = () => {
    const s = refs.current;
    if (s.etapa !== 'juego') return;
    if (!s.abierta) {
      const ahora = performance.now();
      if (ahora - s.avisoPuerta > 1800) {
        s.avisoPuerta = ahora;
        sonar('click');
        avisar({ tipo: 'info', texto: 'Falta la ficha correcta' }, 1400);
      }
      return;
    }
    irA('ok');
    const primerIntento = !s.errorEnRonda;
    s.tiempos.push(Math.round((1 - fr) * segundos * 10) / 10);
    if (primerIntento) setAciertos((a) => a + 1);
    const animo = primerIntento ? seguidas.acierto() : '';
    sonar('correcto');
    vibrar([30, 30, 70]);
    avisar({ tipo: 'ok', texto: animo || '¡Correcto!', extra: ronda.explicacion });
    esperar(() => {
      if (i + 1 >= rondas.length) setFase('fin');
      else {
        setI(i + 1);
        prepararRonda(i + 1);
      }
    }, ronda.explicacion ? PAUSA_OK_MS + 1500 : PAUSA_OK_MS);
  };

  // Teclado
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const cambiar = (e, valor) => {
      const a = teclaAAccion(e.key);
      if (!a) return;
      e.preventDefault();
      entrada.current[a] = valor;
    };
    const abajo = (e) => cambiar(e, true);
    const arriba = (e) => cambiar(e, false);
    const soltarTodo = () => (entrada.current = { izq: false, der: false, salto: false });
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    window.addEventListener('blur', soltarTodo);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
      window.removeEventListener('blur', soltarTodo);
    };
  }, [fase]);

  // Encuadre: el mundo se acomoda a la caja (dejando libre la cabecera flotante o los botones) y el fondo llena el resto
  const AN = nivel?.mundo.ancho;
  const AL = nivel?.mundo.alto;
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const el = escena.current;
    if (!el || !AN) return undefined;
    const medir = () => {
      if (el.clientWidth < 20 || el.clientHeight < 20) return;
      const raiz = el.closest('.ac-raiz');
      const cab = raiz?.querySelector('.ac-cab');
      const ctl = raiz?.querySelector('.pp-ctl');
      const flota = !!cab && getComputedStyle(cab).position === 'absolute';
      const rc = flota ? cab.offsetWidth + 14 : 0;
      const rb = !flota && ctl ? ctl.offsetHeight + 18 : 0;
      const n = vistaDe(el.clientWidth, el.clientHeight, rc, rb, AN, AL);
      setVista((a) => (a && a.x0 === n.x0 && a.y0 === n.y0 && a.w === n.w && a.h === n.h ? a : n));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fase, AN, AL]);

  // Bucle: la física y el dibujo del niño van directo al DOM (sin setState por cuadro)
  useBucle(
    fase === 'juego' && !!nivel,
    (t, dt) => {
      const e = jugador.current;
      const s = refs.current;
      const nv = s.nivel; // siempre el nivel vigente (al reiniciar, el cuadro anterior aún tendría el viejo)
      if (s.etapa === 'juego' && nv) {
        paso(e, entrada.current, dt, nv.plataformas, nv.mundo);
        const c = cuerpo(e);
        const libres = nv.fichas.filter((f) => !s.tomadas.has(f.opcion));
        const enFoco = fichaEnFoco(e, libres);
        s.foco = avanzarFoco(s.foco, enFoco, dt);
        if (enFoco && s.foco.t >= DWELL_ELEGIR) {
          s.foco = null;
          accion.current.recoger(enFoco);
        }
        // Aro de elección: se muestra solo mientras el niño está parado sobre una ficha y se va llenando
        if (aro.current && aroAvance.current) {
          const f = s.foco && s.etapa === 'juego' ? libres.find((x) => x.opcion === s.foco.opcion) : null;
          if (f) {
            const cb = cajaFicha(f);
            const R = 0.82;
            const k = Math.min(1, s.foco.t / DWELL_ELEGIR);
            aro.current.setAttribute('transform', `translate(${f.x} ${cb.y + cb.h / 2})`);
            aro.current.setAttribute('opacity', '1');
            aroAvance.current.setAttribute('stroke-dasharray', `${(k * 2 * Math.PI * R).toFixed(3)} ${(2 * Math.PI * R).toFixed(3)}`);
          } else aro.current.setAttribute('opacity', '0');
        }
        if (solapa(c, cajaPuerta(nv.puerta))) accion.current.llegar();
      }
      personaje.current?.setAttribute('transform', `translate(${e.x.toFixed(3)} ${e.y.toFixed(3)}) scale(${e.dir * ESCALA_NINO} ${ESCALA_NINO})`);
      // Estirar al subir o caer, aplastar al aterrizar (solo transform, sin estado por cuadro)
      const a = anim.current;
      if (e.suelo && !a.sueloAntes && a.vyAntes > 4) {
        a.aplasta = Math.min(0.32, a.vyAntes * 0.03);
        if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setPolvo({ x: e.x, y: e.y, k: t });
      }
      a.sueloAntes = e.suelo;
      a.vyAntes = e.vy;
      a.aplasta = Math.max(0, a.aplasta - dt * 1.6);
      const objetivo = e.suelo ? 1 - a.aplasta : 1 + Math.min(0.28, Math.abs(e.vy) * 0.022);
      a.sy += (objetivo - a.sy) * Math.min(1, dt * 22);
      const sx = 1 / Math.sqrt(a.sy);
      elastico.current?.setAttribute('transform', `scale(${sx.toFixed(3)} ${a.sy.toFixed(3)})`);
    },
    0.05,
  );

  const sostener = (accionNombre) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      entrada.current[accionNombre] = true;
    },
    onPointerUp: () => (entrada.current[accionNombre] = false),
    onPointerCancel: () => (entrada.current[accionNombre] = false),
    onLostPointerCapture: () => (entrada.current[accionNombre] = false),
    onContextMenu: (e) => e.preventDefault(),
  });

  const v = vista || (nivel ? { x0: 0, y0: 0, w: AN, h: AL, S: 30 } : null);

  // Suelo y plataformas: solo cambian con el nivel o el encuadre (el reloj no los vuelve a dibujar)
  const decorado = useMemo(() => {
    if (!nivel || !v) return null;
    const suelo = nivel.plataformas[0].y;
    const izq = v.x0;
    const der = v.x0 + v.w;
    const abajo = v.y0 + v.h;
    return (
      <>
        <rect x={izq - 2} y={suelo} width={der - izq + 4} height={abajo - suelo + 2} className="pp-suelo" />
        <rect x={izq - 2} y={suelo} width={der - izq + 4} height="0.14" className="pp-plat" />
        {nivel.plataformas.slice(1).map((p, k) => (
          <rect key={k} x={p.x} y={p.y} width={p.w} height="0.34" rx="0.14" className="pp-plat" />
        ))}
      </>
    );
  }, [nivel, v, AN]);

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ArrowBigUp}
        titulo={actividad.titulo || 'Salta y responde'}
        instruccion={actividad.instruccion || 'Lee la pregunta, salta por las plataformas, toma la ficha con la respuesta correcta y llega a la puerta antes de que se acabe el tiempo.'}
        color="#0e7490"
        reglas={['Muévete con A y D o las flechas; salta con W, la flecha arriba o la barra espaciadora', 'Para elegir una respuesta, párate un momento sobre su ficha: saltar cerca no la elige', 'En pantalla táctil usa los botones de izquierda, derecha y saltar', `${maxVidas} vidas · ${segundos} s por pregunta`]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas! Inténtalo otra vez.' : '¡Llegaste a la última puerta!'}
        onRepetir={empezar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { fallos, agotadas, tiempoMedio: refs.current.tiempos.length ? Math.round((refs.current.tiempos.reduce((a, b) => a + b, 0) / refs.current.tiempos.length) * 10) / 10 : 0 },
          })
        }
      />
    );

  if (!ronda || !nivel) return null;

  const fLet = Math.min(0.75, Math.max(vertical ? 0.5 : 0.44, 14 / v.S)); // letra del letrero (unidades del mundo): ≥ 14 px
  const maxCar = Math.max(9, Math.min(16, Math.round((vertical ? 11 : 14) * (vertical ? 0.5 : 0.44) / fLet)));
  const puerta = cajaPuerta(nivel.puerta);

  return (
    <div className="tarjeta ac ac-salta">
      <style>{cssAccion('ac-salta', { acento: '#0e7490', fondo: 'linear-gradient(160deg,#ecfeff,#f0f9ff 60%,#ecfeff)', fondoOscuro: 'linear-gradient(160deg,#0b2027,#0d2230 60%,#0b2027)' })}</style>
      <style>{ESTILOS}</style>
      <div className="ac-raiz">
        <CabAccion progreso={{ actual: i + 1, total: rondas.length }} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta} claveRonda={i} />

        <div className="ac-area">
          <div ref={escena} className={`ac-escena${aviso?.tipo === 'ok' ? ' pp-ok' : aviso?.tipo === 'mal' ? ' pp-mal' : ''}`}>
            <svg viewBox={`${v.x0} ${v.y0} ${v.w} ${v.h}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label="Escenario con plataformas, fichas de respuesta y una puerta">
              {decorado}
              {/* puerta: gris mientras está cerrada; al tomar la ficha correcta se vuelve verde con borde blanco */}
              <path
                d={`M${puerta.x} ${puerta.y + puerta.h} V${puerta.y + puerta.w / 2} A${puerta.w / 2} ${puerta.w / 2} 0 0 1 ${puerta.x + puerta.w} ${puerta.y + puerta.w / 2} V${puerta.y + puerta.h} Z`}
                className={abierta ? 'pp-puerta-abre' : undefined}
                fill={abierta ? VERDE : '#64748b'}
                stroke={abierta ? '#ffffff' : '#334155'}
                strokeWidth={abierta ? 0.14 : 0.1}
                strokeLinejoin="round"
              />
              {/* fichas de respuesta: una ficha de color y, encima, un letrero con la respuesta completa */}
              {nivel.fichas.map((f) => {
                const c = cajaFicha(f);
                const tomada = tomadas.includes(f.opcion);
                const buena = tomada && f.opcion === ronda.correcta;
                const mala = tomada && !buena;
                const color = buena ? VERDE : mala ? ROJO : COLORES[f.opcion];
                const cx = c.x + c.w / 2;
                const lineas = lineasLetrero(ronda.opciones[f.opcion], maxCar);
                const lw = Math.max(...lineas.map((l) => l.length), 2) * fLet * 0.62 + 0.55;
                const lh = lineas.length * fLet * 1.25 + 0.3;
                const { x: lx, y: ly } = ubicarLetrero(c, lw, lh, nivel.plataformas, AN);
                return (
                  <g key={f.opcion} opacity={mala ? 0.6 : 1}>
                    <rect x={lx} y={ly} width={lw} height={lh} rx={0.24} fill="#ffffff" stroke={color} strokeWidth={tomada ? 0.16 : 0.08} />
                    <text textAnchor="middle" fontSize={fLet} fontWeight="800" fill="#0f172a">
                      {lineas.map((l, n) => (
                        <tspan key={n} x={lx + lw / 2} y={ly + 0.15 + fLet * 0.95 + n * fLet * 1.25}>{l}</tspan>
                      ))}
                    </text>
                    <g className={buena ? 'pp-ficha-buena' : mala ? 'pp-ficha-mala' : 'pp-ficha-flota'} style={buena || mala ? undefined : { animationDelay: `${-f.opcion * 0.45}s` }}>
                      <rect x={cx - c.w * 0.42} y={c.y + c.h / 2 - c.w * 0.42} width={c.w * 0.84} height={c.w * 0.84} rx="0.26" fill={mala ? '#94a3b8' : color} stroke={tomada ? color : '#ffffff'} strokeWidth="0.12" />
                      {!tomada && <path d={`M${cx - c.w * 0.3} ${c.y + c.h / 2 - c.w * 0.3} h${c.w * 0.28}`} stroke="#fff" strokeOpacity=".7" strokeWidth="0.09" strokeLinecap="round" />}
                    </g>
                    {buena && (
                      <g className="pp-destello" aria-hidden="true">
                        <circle cx={cx} cy={c.y + c.h / 2} r={c.w * 0.5} fill="none" stroke="#fde047" strokeWidth="0.12" className="pp-onda" />
                        <circle cx={cx} cy={c.y + c.h / 2} r={c.w * 0.5} fill="none" stroke="#ffffff" strokeWidth="0.08" className="pp-onda pp-onda2" />
                        {[0, 1, 2, 3, 4, 5].map((n) => (
                          <circle key={n} cx={cx} cy={c.y + c.h / 2} r="0.09" fill="#fde047" className="pp-brillo" style={{ '--a': `${n * 60}deg` }} />
                        ))}
                      </g>
                    )}
                  </g>
                );
              })}
              {/* aro de elección: se llena mientras el niño está parado sobre una ficha */}
              <g ref={aro} opacity="0" aria-hidden="true" pointerEvents="none">
                <circle r="0.82" fill="rgba(255,255,255,.35)" stroke="#ffffff" strokeWidth="0.1" />
                <circle ref={aroAvance} r="0.82" fill="none" stroke="#f59e0b" strokeWidth="0.16" strokeLinecap="round" strokeDasharray="0 6" transform="rotate(-90)" />
              </g>
              {/* el niño: una ficha con un punto que mira hacia donde va */}
              <g ref={personaje} transform={`translate(${nivel.inicio.x} ${nivel.inicio.y})`}>
                <ellipse cx="0" cy="0" rx="0.3" ry="0.05" fill="#0f172a" opacity=".2" />
                <g ref={elastico}>
                  <rect x="-0.3" y="-0.8" width="0.6" height="0.8" rx="0.22" fill="#164e63" stroke="#ffffff" strokeWidth="0.07" />
                  <circle cx="0.12" cy="-0.56" r="0.08" fill="#ffffff" />
                </g>
              </g>
              {polvo && (
                <g key={polvo.k} transform={`translate(${polvo.x} ${polvo.y})`} aria-hidden="true">
                  <circle cx="-0.3" cy="-0.06" r="0.14" className="pp-polvo" fill="#fff" />
                  <circle cx="0.3" cy="-0.06" r="0.14" className="pp-polvo pp-polvo2" fill="#fff" />
                </g>
              )}
            </svg>

            {/* Tiempo de la pregunta: una barra fina arriba de la escena */}
            <div className="pp-tiempo" data-bajo={fr < 0.25 ? '1' : '0'} role="img" aria-label={`Tiempo restante: ${Math.ceil(fr * segundos)} segundos`}>
              <i style={{ transform: `scaleX(${fr.toFixed(3)})` }} />
            </div>

            <AvisoEscena aviso={aviso} />

            {/* Izquierda, saltar y derecha: sostener para moverse (el teclado hace lo mismo) */}
            <div className="pp-ctl" role="group" aria-label="Controles">
              <button type="button" aria-label="Mover a la izquierda" className="ac-tecla" {...sostener('izq')}><ChevronLeft aria-hidden="true" /></button>
              <button type="button" aria-label="Saltar" className="ac-tecla ac-tecla-llena pp-salto" {...sostener('salto')}><ArrowBigUp aria-hidden="true" /> Saltar</button>
              <button type="button" aria-label="Mover a la derecha" className="ac-tecla" {...sostener('der')}><ChevronRight aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      </div>

      <ul className="sr-only" aria-label="Respuestas">
        {ronda.opciones.map((o, k) => (
          <li key={k}>{LETRAS[k]}: {o}{tomadas.includes(k) && !enModoEvaluacion() ? (k === ronda.correcta ? ' (correcta)' : ' (descartada)') : ''}</li>
        ))}
      </ul>
    </div>
  );
}
