import { useEffect, useId, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { ChevronLeft, ChevronRight, Footprints } from 'lucide-react';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { AvisoEscena, CabAccion, cssAccion, useBucle, useSeguidas } from './accionCompacta.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { CARRILES, direccionDeslizamiento, moverCarril, proyectar, repartirCarriles, segundosDeLlegada } from '../../dominio/juegos/runner.js';
import TextoSvg from './TextoSvg.jsx';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Carrera de obstáculos (runner de carriles)
// El corredor avanza solo por una pista de 3 carriles. En cada ronda se acercan 3 portales, cada uno
// con una respuesta. Desliza el dedo (o toca a un lado, usa las flechas o los botones) para cambiar de
// carril y atravesar el portal correcto. El incorrecto (o la valla) quita una vida y la ronda se repite.
// Los portales tardan más en llegar si la respuesta es larga y tras cada fallo (`segundosDeLlegada`): quien lee
// despacio no pierde por rapidez.
// La pantalla es solo la escena (llena todo el espacio libre): la pregunta, el avance y las vidas van encima; las
// instrucciones y los controles los dice la portada (o, en una evaluación, la franja «Cómo se responde» de la plataforma).
//
// { tipo: "carrera-carriles", titulo?, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const NOMBRE_CARRIL = ['izquierdo', 'del medio', 'derecho'];
const ESPERA_LECTURA = 1500; // ms con los portales quietos mientras se encienden las luces del semáforo
const PORTAL = { ancho: 100, alto: 124, tablero: 80 };

/** Medidas de la escena según la caja disponible: el ancho de la pista es fijo y el resto del espacio se llena con fondo liso. */
function escenaDe(w, h) {
  const a = (w || 360) / (h || 480);
  const ancho = a >= 360 / 420 ? Math.round(420 * a) : 360;
  const alto = a >= 360 / 420 ? 420 : Math.round(360 / a);
  return { ancho, alto, horizonte: alto * 0.25, piso: alto * 0.875, anchoCarril: 112 };
}

/** Como `proyectar`, pero sin recortar la profundidad: sirve para dibujar el suelo por debajo del corredor. */
function proyectarLibre(z, carril, e) {
  const p = 1 / (1 + 3 * Math.max(z, -0.3));
  const t = (p - 0.25) / 0.75;
  return { x: e.ancho / 2 + (carril - 1) * e.anchoCarril * p, y: e.horizonte + (e.piso - e.horizonte) * t, escala: p };
}

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

export default function CarreraCarriles({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const seguidas = useSeguidas();
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('listo'); // listo | correr | pausa
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto, extra? }
  const [carril, setCarril] = useState(1);
  const [items, setItems] = useState([]);
  const [partida, setPartida] = useState(0);
  const [esc, setEsc] = useState(() => escenaDe(360, 480));

  const ronda = rondas[i];

  // Simulación en refs (60 fps sin re-renderizar React)
  const escRef = useRef(esc);
  escRef.current = esc;
  const z = useRef(1);
  const vel = useRef(1 / segundosDeLlegada([], 0)); // z por segundo
  const fallosRef = useRef(0);
  const carrilObj = useRef(1);
  const carrilX = useRef(1);
  const recorrido = useRef(0);
  const acel = useRef(1); // velocidad visual de la pista: sube con cada acierto
  const aciertosRef = useRef(0);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const portales = useRef([]);
  const corredor = useRef(null);
  const cuerpo = useRef(null);
  const rayas = useRef(null);
  const escena = useRef(null);
  const svg = useRef(null);
  const timers = useRef(new Set());

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // La escena se acomoda a la caja que le toca (celular vertical, horizontal o PC): el mundo se estira, no se achica.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const el = escena.current;
    if (!el) return undefined;
    const medir = () => {
      if (el.clientWidth < 20 || el.clientHeight < 20) return;
      const n = escenaDe(el.clientWidth, el.clientHeight);
      setEsc((a) => (a.ancho === n.ancho && a.alto === n.alto ? a : n));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fase]);

  /** Prepara una ronda (o repite la misma con los carriles mezclados tras un fallo). */
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    setItems(repartirCarriles(r.opciones.length, r.correcta));
    z.current = 1;
    vel.current = 1 / segundosDeLlegada(r.opciones, fallosRef.current);
    setEstado('listo');
    estadoRef.current = 'listo';
    esperar(() => {
      setEstado('correr');
      estadoRef.current = 'correr';
    }, ESPERA_LECTURA);
  };

  const cambiarCarril = (dir) => {
    if (fase !== 'juego' || estadoRef.current === 'pausa') return;
    const nuevo = moverCarril(carrilObj.current, dir);
    if (nuevo === carrilObj.current) return;
    carrilObj.current = nuevo;
    setCarril(nuevo);
    sonar('paso');
  };

  /** El corredor cruzó la línea de los portales. */
  const resolver = useRef(() => {});
  resolver.current = () => {
    setEstado('pausa');
    estadoRef.current = 'pausa';
    const item = items[carrilObj.current];
    const acierto = item?.tipo === 'opcion' && item.indice === ronda.correcta;
    if (acierto) {
      const animo = seguidas.acierto();
      setAciertos((a) => a + 1);
      aciertosRef.current += 1;
      escena.current?.style.setProperty('--cc-ritmo', `${Math.max(0.2, 0.46 - aciertosRef.current * 0.04).toFixed(2)}s`);
      sonar('whoosh'); sonar('correcto');
      vibrar([40, 30, 80]);
      setAviso({ tipo: 'ok', texto: animo || '¡Correcto!', extra: ronda.explicacion });
      esperar(() => {
        setAviso(null);
        if (i + 1 >= rondas.length) setFase('fin');
        else {
          setI(i + 1);
          prepararRonda(i + 1);
        }
      }, ronda.explicacion ? 2600 : 1400);
    } else {
      seguidas.fallo();
      fallosRef.current += 1;
      setFallos((f) => f + 1);
      sonar(item?.tipo === 'valla' ? 'choque' : 'incorrecto');
      vibrar([100, 50, 100]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({
        tipo: 'mal',
        texto: v <= 0 ? '¡Se acabaron las vidas!' : item?.tipo === 'valla' ? 'Era una valla. Prueba otra vez' : 'Ese no era. Prueba otra vez',
      });
      esperar(() => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        prepararRonda(i);
      }, 1500);
    }
  };

  // ---------- Bucle de animación ----------
  useBucle(fase === 'juego', (t, dt) => {
    const e = escRef.current;
    const P = (zz, c) => proyectar(zz, c, e);
    const corriendo = estadoRef.current !== 'pausa';
    acel.current += ((1 + Math.min(aciertosRef.current, 6) * 0.28) - acel.current) * Math.min(1, dt * 2.5);
    recorrido.current += vel.current * dt * (corriendo ? 1 : 0.35) * acel.current;
    if (estadoRef.current === 'correr') {
      z.current -= vel.current * dt;
      if (z.current <= 0) {
        z.current = 0;
        resolver.current();
      }
    }
    // Portales: crecen (y su texto con ellos) al acercarse
    const visibles = estadoRef.current !== 'pausa';
    portales.current.forEach((nodo, k) => {
      if (!nodo) return;
      const p = P(z.current, k);
      nodo.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.escala.toFixed(3)})`);
      nodo.style.opacity = visibles ? String(Math.min(1, 0.55 + (1 - z.current) * 1.5)) : '0';
    });
    // Corredor: cambia de carril con suavidad y se inclina un poco al hacerlo
    carrilX.current += (carrilObj.current - carrilX.current) * Math.min(1, dt * 14);
    const pc = P(0, carrilX.current);
    corredor.current?.setAttribute('transform', `translate(${pc.x.toFixed(1)} ${e.piso.toFixed(1)})`);
    const inclinacion = (carrilObj.current - carrilX.current) * 16;
    cuerpo.current?.setAttribute('transform', `rotate(${inclinacion.toFixed(1)} 0 -30)`);
    // Rayas entre carriles (sensación de avance)
    if (rayas.current) {
      const total = recorrido.current * 1.6;
      const desfase = total % 0.125;
      let d = '';
      for (const c of [0.5, 1.5]) {
        for (let k = 0; k < 9; k++) {
          const z0 = k * 0.125 - desfase;
          const z1 = z0 + 0.055;
          if (z1 < 0 || z0 > 1) continue;
          const a0 = P(Math.max(0, z0), c);
          const a1 = P(Math.min(1, z1), c);
          d += `M${a0.x.toFixed(1)} ${a0.y.toFixed(1)}L${a1.x.toFixed(1)} ${a1.y.toFixed(1)}`;
        }
      }
      rayas.current.setAttribute('d', d);
    }
  });

  // ---------- Teclado ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        cambiarCarril(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        cambiarCarril(1);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  // ---------- Deslizar / tocar (use-gesture) ----------
  const aSvg = (clientX, clientY) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(m.inverse());
  };
  // Un carril por gesto: cambia en cuanto el dedo recorre 28 px en horizontal (sin esperar a soltar)
  // o, si el gesto fue un «golpe» corto y rápido, al soltar (swipe). Un toque va hacia el lado tocado.
  const bindGesto = useDrag(
    ({ event, tap, last, xy: [x, y], initial: [x0, y0], swipe: [sx], memo = { usado: false } }) => {
      if (event.type === 'pointercancel') return memo; // gesto interrumpido por el sistema: no cuenta
      if (tap) {
        // Toque simple: hacia el lado tocado respecto al corredor
        const p = aSvg(x, y);
        if (!p) return memo;
        const xc = proyectar(0, carrilObj.current, escRef.current).x;
        if (Math.abs(p.x - xc) > 30) cambiarCarril(p.x < xc ? -1 : 1);
        return memo;
      }
      if (memo.usado) return memo;
      const dx = x - x0;
      const dy = y - y0;
      const dir = direccionDeslizamiento(dx, dy, 28) || (last && sx && Math.abs(dx) > Math.abs(dy) ? sx : 0);
      if (dir) {
        memo.usado = true;
        cambiarCarril(dir);
      }
      return memo;
    },
    {
      enabled: fase === 'juego',
      filterTaps: true,
      tapsThreshold: 12, // hasta 12 px de temblor del dedo sigue contando como toque
      pointer: { capture: true, keys: false },
      swipe: { distance: 16, velocity: 0.3, duration: 300 }, // golpe rápido aunque no llegue a 28 px
    },
  );

  const empezar = () => {
    fallosRef.current = 0;
    seguidas.fallo();
    carrilObj.current = 1;
    carrilX.current = 1;
    setCarril(1);
    recorrido.current = 0;
    aciertosRef.current = 0;
    acel.current = 1;
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setAviso(null);
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Footprints}
        titulo={actividad.titulo || 'Carrera de obstáculos'}
        instruccion={actividad.instruccion || 'Cambia de carril y cruza el portal con la respuesta correcta.'}
        color="#6d28d9"
        reglas={['Cambia de carril con las flechas, con A y D, deslizando el dedo o con los botones', `${maxVidas} vidas`]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : '¡Llegaste a la meta!'}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { fallos, metros: Math.round(recorrido.current * 40) } })}
      />
    );

  const { ancho: W, alto: H, horizonte: HZ, piso: PISO } = esc;
  const poligono = (z0, z1, c0, c1) => {
    const a = proyectarLibre(z0, c0, esc);
    const b = proyectarLibre(z0, c1, esc);
    const c = proyectarLibre(z1, c1, esc);
    const d = proyectarLibre(z1, c0, esc);
    return `${a.x.toFixed(1)},${a.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)} ${c.x.toFixed(1)},${c.y.toFixed(1)} ${d.x.toFixed(1)},${d.y.toFixed(1)}`;
  };
  const bordeIzq = proyectarLibre(-0.3, -0.5, esc);
  const bordeDer = proyectarLibre(-0.3, 2.5, esc);

  return (
    <div className="tarjeta ac ac-carrera" key={partida}>
      <style>{cssAccion('ac-carrera', { acento: '#6d28d9', fondo: 'linear-gradient(160deg,#f5f3ff,#eef2ff 60%,#f5f3ff)', fondoOscuro: 'linear-gradient(160deg,#171330,#141a33 60%,#171330)' })}</style>
      <style>{ESTILOS}</style>
      <div className="ac-raiz">
        <CabAccion progreso={{ actual: i + 1, total: rondas.length }} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta} claveRonda={i} />

        <div className="ac-area">
          <div ref={escena} className={`ac-escena cc-escena${aviso?.tipo === 'ok' ? ' cc-ok' : aviso?.tipo === 'mal' ? ' cc-mal' : ''}`} style={{ '--cc-lineas': Math.min(0.75, aciertos * 0.22) }}>
            <svg
              ref={svg}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMid slice"
              className="touch-none"
              role="img"
              aria-label={`Pista de 3 carriles. Portales: ${items.map((it, k) => `${NOMBRE_CARRIL[k]}: ${it.tipo === 'valla' ? 'valla' : ronda.opciones[it.indice]}`).join('; ')}.`}
              {...bindGesto()}
            >
              <defs>
                <linearGradient id={`${uid}-pista`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#c4b5fd" />
                  <stop offset="1" stopColor="#6d28d9" />
                </linearGradient>
              </defs>

              {/* Fondo liso: cielo arriba y suelo a los lados */}
              <rect width={W} height={H} className="cc-suelo" />
              <rect width={W} height={HZ + 2} className="cc-cielo" />
              {/* Pista */}
              <polygon points={poligono(1, -0.3, -0.5, 2.5)} fill={`url(#${uid}-pista)`} />
              <path d={`M${proyectarLibre(1, -0.5, esc).x} ${HZ}L${bordeIzq.x} ${bordeIzq.y}M${proyectarLibre(1, 2.5, esc).x} ${HZ}L${bordeDer.x} ${bordeDer.y}`} stroke="#ffffff" strokeWidth="4" strokeLinecap="round" fill="none" />
              <path ref={rayas} stroke="#ffffff" strokeOpacity=".75" strokeWidth="5" strokeLinecap="round" fill="none" />

              {/* Portales (uno por carril): el texto crece al acercarse */}
              {items.map((it, k) => {
                const texto = it.tipo === 'valla' ? '' : ronda.opciones[it.indice];
                const aj = texto ? ajustarEtiqueta(texto, PORTAL.ancho - 14, { altoMax: PORTAL.tablero - 14, max: 26, min: 13 }) : null;
                const inter = aj ? aj.tam * 1.12 : 0;
                const yTablero = -PORTAL.alto + PORTAL.tablero / 2;
                return (
                  <g key={`${i}-${k}-${it.tipo}-${it.indice}`} ref={(n) => (portales.current[k] = n)} style={{ opacity: 0 }}>
                    {it.tipo === 'valla' ? (
                      <g>
                        <rect x="-46" y="-52" width="92" height="30" rx="8" fill="#ffffff" stroke="#be123c" strokeWidth="4" />
                        {[-34, -10, 14, 38].map((x) => (
                          <path key={x} d={`M${x - 8} -52 L${x + 4} -52 L${x - 8} -22 L${x - 20} -22 Z`} fill="#e11d48" />
                        ))}
                        <rect x="-40" y="-22" width="8" height="22" rx="2" fill="#475569" />
                        <rect x="32" y="-22" width="8" height="22" rx="2" fill="#475569" />
                      </g>
                    ) : (
                      <g>
                        <ellipse cx="0" cy="0" rx="50" ry="8" fill="#0f172a" opacity=".2" />
                        <rect x={-PORTAL.ancho / 2 + 6} y={-PORTAL.alto + PORTAL.tablero - 4} width="9" height={PORTAL.alto - PORTAL.tablero + 4} fill="#4c1d95" />
                        <rect x={PORTAL.ancho / 2 - 15} y={-PORTAL.alto + PORTAL.tablero - 4} width="9" height={PORTAL.alto - PORTAL.tablero + 4} fill="#4c1d95" />
                        <rect x={-PORTAL.ancho / 2} y={-PORTAL.alto} width={PORTAL.ancho} height={PORTAL.tablero} rx="14" fill="#ffffff" stroke="#6d28d9" strokeWidth="5" />
                        <TextoSvg lineas={aj.lineas} tam={aj.tam} inter={inter} cy={yTablero} fill="#0f172a" />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Corredor */}
              <g ref={corredor} transform={`translate(${W / 2} ${PISO})`}>
                <ellipse cx="0" cy="3" rx="26" ry="7" fill="#0f172a" opacity=".28" className="cc-sombra" />
                <g key={`polvo${carril}`} className="cc-polvo" aria-hidden="true">
                  <circle cx="-14" cy="-2" r="7" fill="#fff" /><circle cx="14" cy="-2" r="7" fill="#fff" /><circle cx="0" cy="0" r="9" fill="#fff" />
                </g>
                <g ref={cuerpo}>
                  {/* niño corriendo, visto de espaldas: piernas y brazos se balancean */}
                  <g className="cc-bob"><g transform="scale(1.5)">
                  <g className="cc-pie cc-pie-i"><rect x="-12" y="-30" width="9" height="26" rx="4.5" fill="#f2b98b" /><rect x="-14" y="-8" width="13" height="8" rx="4" fill="#ffffff" stroke="#6d28d9" strokeWidth="2.5" /></g>
                  <g className="cc-pie cc-pie-d"><rect x="3" y="-30" width="9" height="26" rx="4.5" fill="#f2b98b" /><rect x="1" y="-8" width="13" height="8" rx="4" fill="#ffffff" stroke="#6d28d9" strokeWidth="2.5" /></g>
                  <g className="cc-pie cc-pie-d"><rect x="-26" y="-58" width="9" height="24" rx="4.5" fill="#f2b98b" /></g>
                  <g className="cc-pie cc-pie-i"><rect x="17" y="-58" width="9" height="24" rx="4.5" fill="#f2b98b" /></g>
                  <rect x="-17" y="-62" width="34" height="36" rx="13" fill="#7c3aed" stroke="#ffffff" strokeWidth="3" />
                  <rect x="-17" y="-34" width="34" height="9" rx="4" fill="#4c1d95" />
                  <rect x="-3" y="-60" width="6" height="26" rx="3" fill="#ffffff" opacity=".9" />
                  <circle cx="0" cy="-73" r="12.5" fill="#1e293b" stroke="#ffffff" strokeWidth="3" />
                  <rect x="-12" y="-76" width="24" height="5" rx="2.5" fill="#f59e0b" />
                  </g></g>
                </g>
              </g>
            </svg>

            {aciertos > 0 && (
              <div className="cc-estelas" aria-hidden="true">
                {[8, 20, 33, 67, 80, 92].map((x, k) => (
                  <i key={x} style={{ left: `${x}%`, animationDelay: `${-k * 0.17}s` }} />
                ))}
              </div>
            )}
            <AvisoEscena aviso={aviso} semaforo={estado === 'listo'} />

            {/* Botones grandes para cambiar de carril (sirven con el dedo y con el mouse) */}
            <button type="button" onClick={() => cambiarCarril(-1)} disabled={carril === 0 || estado === 'pausa'} className="ac-tecla cc-izq" aria-label="Carril de la izquierda">
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" onClick={() => cambiarCarril(1)} disabled={carril === CARRILES - 1 || estado === 'pausa'} className="ac-tecla cc-der" aria-label="Carril de la derecha">
              <ChevronRight aria-hidden="true" />
            </button>
            <span className="sr-only" aria-live="polite">
              Carril {NOMBRE_CARRIL[carril]}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const ESTILOS = `
.ac-carrera .cc-izq, .ac-carrera .cc-der { position: absolute; bottom: .7rem; z-index: 4; }
.ac-carrera .cc-izq { left: .7rem; }
.ac-carrera .cc-der { right: .7rem; }
.ac-carrera .cc-cielo { fill: #7dd3fc; }
.ac-carrera .cc-pie { transform-box: fill-box; transform-origin: 50% 0; animation: cc-paso var(--cc-ritmo, .46s) ease-in-out infinite alternate; }
.ac-carrera .cc-bob { animation: cc-bob calc(var(--cc-ritmo, .46s) / 2) ease-in-out infinite; }
.ac-carrera .cc-polvo circle { transform-box: fill-box; transform-origin: center; opacity: 0; animation: cc-polvo .55s ease-out; }
.ac-carrera .cc-polvo circle:nth-child(2) { animation-delay: .04s; }
.ac-carrera .cc-polvo circle:nth-child(3) { animation-delay: .08s; }
.ac-carrera .cc-estelas { position: absolute; inset: 0; pointer-events: none; overflow: hidden; opacity: var(--cc-lineas, 0); transition: opacity .6s; }
.ac-carrera .cc-estelas i { position: absolute; top: 0; width: 3px; height: 26%; border-radius: 3px; background: linear-gradient(#fff0, #ffffffcc); animation: cc-estela .5s linear infinite; }
.ac-carrera .cc-ok::after { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 3; background: radial-gradient(circle at 50% 80%, rgba(52,211,153,.55), transparent 65%); animation: cc-destello .7s ease-out forwards; }
.ac-carrera .cc-ok > svg { animation: cc-zoom .6s cubic-bezier(.34,1.56,.64,1); }
.ac-carrera .cc-ok .cc-bob { animation: cc-salto .6s cubic-bezier(.3,1.4,.5,1); }
.ac-carrera .cc-ok .cc-sombra { animation: cc-sombra-salto .6s ease-out; transform-box: fill-box; transform-origin: center; }
.ac-carrera .cc-mal::after { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 3; box-shadow: inset 0 0 60px 8px rgba(225,29,72,.5); animation: cc-destello .7s ease-out forwards; }
.ac-carrera .cc-mal > svg { animation: cc-sacude .5s ease-in-out; }
.ac-carrera .cc-mal .cc-bob { animation: cc-tropiezo .6s ease-out forwards; }
@keyframes cc-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@keyframes cc-polvo { 0% { opacity: .75; transform: translateY(0) scale(.4); } 100% { opacity: 0; transform: translateY(-12px) scale(1.5); } }
@keyframes cc-estela { from { transform: translateY(-30%); } to { transform: translateY(400%); } }
@keyframes cc-destello { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; } }
@keyframes cc-zoom { 0%, 100% { transform: scale(1); } 40% { transform: scale(1.045); } }
@keyframes cc-salto { 0% { transform: scale(1.12, .85); } 35% { transform: translateY(-26px) scale(.94, 1.1); } 70% { transform: translateY(0) scale(1.1, .9); } 100% { transform: none; } }
@keyframes cc-sombra-salto { 40% { transform: scale(.6); opacity: .15; } }
@keyframes cc-sacude { 0%, 100% { transform: none; } 20% { transform: translateX(-8px); } 40% { transform: translateX(7px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(2px); } }
@keyframes cc-tropiezo { 0% { transform: none; } 30% { transform: translateY(-8px) rotate(-10deg); } 100% { transform: translateY(2px) rotate(8deg); opacity: .7; } }
.ac-carrera .cc-pie-d { animation-direction: alternate-reverse; }
@keyframes cc-paso { from { transform: rotate(-30deg); } to { transform: rotate(30deg); } }
@media (prefers-reduced-motion: reduce) { .ac-carrera :is(.cc-pie, .cc-bob, .cc-polvo circle, .cc-estelas i, .cc-ok::after, .cc-mal::after, .cc-ok > svg, .cc-mal > svg, .cc-ok .cc-bob, .cc-mal .cc-bob, .cc-ok .cc-sombra) { animation: none; } .ac-carrera .cc-estelas { display: none; } }
.ac-carrera .cc-suelo { fill: #86efac; }
:root.oscuro .ac-carrera .cc-cielo { fill: #1e1b4b; }
:root.oscuro .ac-carrera .cc-suelo { fill: #2e2660; }
`;
