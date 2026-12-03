import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Footprints, Hand, Keyboard, Zap } from 'lucide-react';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import Confetti from '../../components/ui/Confetti.jsx';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from './etiquetas.js';
import { CARRILES, ESCENA_RUNNER, VEL_BASE, VEL_MAX, VEL_MIN, direccionDeslizamiento, moverCarril, nuevaVelocidad, proyectar, puntosPortal, repartirCarriles } from './runner.js';

// Carrera de obstáculos (runner de carriles)
// El corredor avanza solo por una pista de 3 carriles. En cada ronda se acercan 3 portales, cada uno
// con una respuesta. Desliza el dedo (o toca a un lado, usa las flechas o los botones) para cambiar de
// carril y atravesar el portal correcto: ¡turbo! El incorrecto (o la valla) frena y quita una vida.
//
// { tipo: "carrera-carriles", titulo?, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const { ancho: W, alto: H, horizonte: HZ, piso: PISO } = ESCENA_RUNNER;
const COLORES = ['#7c3aed', '#0891b2', '#ea580c'];
const NOMBRE_CARRIL = ['izquierdo', 'del medio', 'derecho'];
const ESPERA_LECTURA = 1100; // ms con los portales quietos al empezar cada ronda
const PORTAL = { w: 100, h: 124 };

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

export default function CarreraCarriles({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('listo'); // listo | correr | pausa
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [confeti, setConfeti] = useState(0);
  const [carril, setCarril] = useState(1);
  const [items, setItems] = useState([]);
  const [turbo, setTurbo] = useState(0); // para la animación de líneas de velocidad
  const [tropiezo, setTropiezo] = useState(0);
  const [velVista, setVelVista] = useState(VEL_BASE);
  const [partida, setPartida] = useState(0);
  const tactil = useMemo(esTactil, []);

  const ronda = rondas[i];

  // Simulación en refs (60 fps sin re-renderizar React)
  const z = useRef(1);
  const vel = useRef(VEL_BASE);
  const carrilObj = useRef(1);
  const carrilX = useRef(1);
  const recorrido = useRef(0);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const portales = useRef([]);
  const corredor = useRef(null);
  const piernaI = useRef(null);
  const piernaD = useRef(null);
  const brazoI = useRef(null);
  const brazoD = useRef(null);
  const rayas = useRef(null);
  const metros = useRef(null);
  const gesto = useRef(null);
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

  /** Prepara una ronda (o repite la misma con los carriles mezclados tras un fallo). */
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    setItems(repartirCarriles(r.opciones.length, r.correcta));
    z.current = 1;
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
      const nuevaRacha = racha + 1;
      vel.current = nuevaVelocidad(vel.current, true);
      const ganados = puntosPortal({ vel: vel.current, racha: nuevaRacha });
      setVelVista(vel.current);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setTurbo((t) => t + 1);
      setConfeti((c) => c + 1);
      sonar('moneda');
      esperar(() => sonar('correcto'), 120);
      vibrar([40, 30, 80]);
      setAviso({ tipo: 'ok', texto: `¡Turbo! +${ganados}${nuevaRacha > 1 ? ` · ${nuevaRacha} seguidos` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      esperar(() => {
        setAviso(null);
        if (i + 1 >= rondas.length) setFase('fin');
        else {
          setI(i + 1);
          prepararRonda(i + 1);
        }
      }, 1700);
    } else {
      vel.current = nuevaVelocidad(vel.current, false);
      setVelVista(vel.current);
      setRacha(0);
      setFallos((f) => f + 1);
      setTropiezo((t) => t + 1);
      sonar(item?.tipo === 'valla' ? 'choque' : 'incorrecto');
      vibrar([100, 50, 100]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({
        tipo: 'mal',
        texto: v <= 0 ? '¡Se acabaron las vidas!' : item?.tipo === 'valla' ? '¡Uy, la valla! Busca el portal correcto.' : '¡Ese portal no era! Inténtalo otra vez.',
      });
      esperar(() => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        prepararRonda(i);
      }, 1500);
    }
  };

  // ---------- Bucle de animación ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.033, (t - anterior) / 1000);
      anterior = t;
      const corriendo = estadoRef.current !== 'pausa';
      recorrido.current += vel.current * dt * (corriendo ? 1 : 0.35);
      if (estadoRef.current === 'correr') {
        z.current -= vel.current * dt;
        if (z.current <= 0) {
          z.current = 0;
          resolver.current();
        }
      }
      // Portales
      const visibles = estadoRef.current !== 'pausa';
      portales.current.forEach((nodo, k) => {
        if (!nodo) return;
        const p = proyectar(z.current, k);
        nodo.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.escala.toFixed(3)})`);
        nodo.style.opacity = visibles ? String(Math.min(1, 0.35 + (1 - z.current) * 1.2)) : '0';
      });
      // Corredor: cambia de carril con suavidad y mueve brazos y piernas
      carrilX.current += (carrilObj.current - carrilX.current) * Math.min(1, dt * 14);
      const pc = proyectar(0, carrilX.current);
      corredor.current?.setAttribute('transform', `translate(${pc.x.toFixed(1)} ${PISO})`);
      const fase2 = recorrido.current * 38;
      const a = Math.sin(fase2) * 28;
      piernaI.current?.setAttribute('transform', `rotate(${a.toFixed(1)} -7 -34)`);
      piernaD.current?.setAttribute('transform', `rotate(${(-a).toFixed(1)} 7 -34)`);
      brazoI.current?.setAttribute('transform', `rotate(${(-a * 0.9).toFixed(1)} -14 -62)`);
      brazoD.current?.setAttribute('transform', `rotate(${(a * 0.9).toFixed(1)} 14 -62)`);
      // Rayas de la pista (dan sensación de velocidad)
      if (rayas.current) {
        const desfase = (recorrido.current * 1.6) % 0.125;
        let d = '';
        for (const c of [0.5, 1.5]) {
          for (let k = 0; k < 9; k++) {
            const z0 = k * 0.125 - desfase;
            const z1 = z0 + 0.055;
            if (z1 < 0 || z0 > 1) continue;
            const a0 = proyectar(Math.max(0, z0), c);
            const a1 = proyectar(Math.min(1, z1), c);
            d += `M${a0.x.toFixed(1)} ${a0.y.toFixed(1)}L${a1.x.toFixed(1)} ${a1.y.toFixed(1)}`;
          }
        }
        rayas.current.setAttribute('d', d);
      }
      if (metros.current) metros.current.textContent = `${Math.round(recorrido.current * 40)} m`;
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase]);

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

  // ---------- Deslizar / tocar ----------
  const aSvg = (e) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(m.inverse());
  };
  const tocarInicio = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    gesto.current = { x: e.clientX, y: e.clientY, usado: false };
  };
  const tocarMover = (e) => {
    const g = gesto.current;
    if (!g || g.usado) return;
    const dir = direccionDeslizamiento(e.clientX - g.x, e.clientY - g.y, 28);
    if (dir) {
      g.usado = true; // un carril por gesto: respuesta inmediata sin esperar a soltar
      cambiarCarril(dir);
    }
  };
  const tocarFin = (e) => {
    const g = gesto.current;
    gesto.current = null;
    if (!g || g.usado) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 12) return;
    // Toque simple: hacia el lado tocado respecto al corredor
    const p = aSvg(e);
    if (!p) return;
    const xc = proyectar(0, carrilObj.current).x;
    if (Math.abs(p.x - xc) > 30) cambiarCarril(p.x < xc ? -1 : 1);
  };

  const empezar = () => {
    vel.current = VEL_BASE;
    setVelVista(VEL_BASE);
    carrilObj.current = 1;
    carrilX.current = 1;
    setCarril(1);
    recorrido.current = 0;
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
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
        instruccion={actividad.instruccion || 'Desliza el dedo para cambiar de carril y cruza el portal con la respuesta correcta. ¡Ganarás velocidad!'}
        color="#7c3aed"
        reglas={['3 vidas', '3 carriles', 'Acierta = turbo']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Llegaste a la meta!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} portales seguidos.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos, metros: Math.round(recorrido.current * 40) } })}
      />
    );

  const pctVel = Math.round(((velVista - VEL_MIN) / (VEL_MAX - VEL_MIN)) * 100);
  const itemActual = items[carril];
  const textoCarril = itemActual ? (itemActual.tipo === 'valla' ? 'una valla' : `«${ronda.opciones[itemActual.indice]}»`) : '';

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-violet-100 text-violet-800" aria-label={`Velocidad ${pctVel} por ciento`}>
          <Zap className="size-4" aria-hidden="true" /> Velocidad
          <span className="ml-1 inline-block h-2 w-14 overflow-hidden rounded-full bg-violet-200">
            <span className="block h-full rounded-full bg-violet-600 transition-all duration-500" style={{ width: `${Math.max(8, pctVel)}%` }} />
          </span>
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        <span className="chip bg-sky-100 text-sky-800">
          {tactil ? <Hand className="size-4" aria-hidden="true" /> : <Keyboard className="size-4" aria-hidden="true" />}
          {tactil ? 'Desliza ← → para cambiar de carril' : 'Flechas ← → o A / D · o desliza'}
        </span>
      </div>

      <div className="relative mx-auto w-full max-w-sm">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none rounded-3xl shadow-inner ring-4 ring-violet-900/20 select-none"
          role="img"
          aria-label={`Pista de 3 carriles. Portales: ${items.map((it, k) => `${NOMBRE_CARRIL[k]}: ${it.tipo === 'valla' ? 'valla' : ronda.opciones[it.indice]}`).join('; ')}.`}
          onPointerDown={tocarInicio}
          onPointerMove={tocarMover}
          onPointerUp={tocarFin}
          onPointerCancel={() => (gesto.current = null)}
        >
          <defs>
            <linearGradient id="cc-cielo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#bae6fd" />
            </linearGradient>
            <linearGradient id="cc-pista" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#a78bfa" />
              <stop offset="1" stopColor="#6d28d9" />
            </linearGradient>
            <radialGradient id="cc-portal" cx="0.5" cy="0.45" r="0.6">
              <stop offset="0" stopColor="#ffffff" stopOpacity=".95" />
              <stop offset="1" stopColor="#ffffff" stopOpacity=".25" />
            </radialGradient>
          </defs>

          {/* Cielo, sol y montañas */}
          <rect width={W} height={HZ + 2} fill="url(#cc-cielo)" />
          <circle cx="292" cy="52" r="24" fill="#fde047" />
          <path d={`M0 ${HZ} L60 72 L118 ${HZ} L170 84 L236 ${HZ} L300 66 L360 ${HZ} Z`} fill="#4ade80" opacity=".75" />
          <path d={`M0 ${HZ} L40 96 L92 ${HZ} L210 94 L270 ${HZ} L330 92 L360 ${HZ} Z`} fill="#22c55e" />
          {/* Césped a los lados */}
          <rect y={HZ} width={W} height={H - HZ} fill="#16a34a" />
          {/* Pista */}
          {(() => {
            const a = proyectar(1, -0.5);
            const b = proyectar(1, 2.5);
            const c = proyectar(-0.18, 2.5);
            const d = proyectar(-0.18, -0.5);
            return (
              <>
                <polygon points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${H} ${d.x},${H}`} fill="url(#cc-pista)" />
                <polyline points={`${a.x},${a.y} ${d.x},${H}`} stroke="#fde68a" strokeWidth="5" fill="none" />
                <polyline points={`${b.x},${b.y} ${c.x},${H}`} stroke="#fde68a" strokeWidth="5" fill="none" />
              </>
            );
          })()}
          <path ref={rayas} stroke="#ffffff" strokeOpacity=".8" strokeWidth="5" strokeLinecap="round" fill="none" />

          {/* Portales (uno por carril) */}
          {items.map((it, k) => {
            const texto = it.tipo === 'valla' ? '' : ronda.opciones[it.indice];
            const aj = texto ? ajustarEtiqueta(texto, 64, { altoMax: 46, max: 19, min: 9 }) : null;
            const inter = aj ? aj.tam * 1.12 : 0;
            return (
              <g key={`${i}-${k}-${it.tipo}-${it.indice}`} ref={(n) => (portales.current[k] = n)} style={{ opacity: 0 }}>
                {it.tipo === 'valla' ? (
                  <g>
                    <rect x="-46" y="-52" width="92" height="30" rx="6" fill="#ffffff" stroke="#991b1b" strokeWidth="4" />
                    {[-34, -10, 14, 38].map((x) => (
                      <path key={x} d={`M${x - 8} -52 L${x + 4} -52 L${x - 8} -22 L${x - 20} -22 Z`} fill="#dc2626" />
                    ))}
                    <rect x="-40" y="-22" width="8" height="22" fill="#78350f" />
                    <rect x="32" y="-22" width="8" height="22" fill="#78350f" />
                    <text y="-66" textAnchor="middle" fontSize="26">🚧</text>
                  </g>
                ) : (
                  <g>
                    <ellipse cx="0" cy="0" rx="48" ry="9" fill="#000" opacity=".18" />
                    <path d={`M${-PORTAL.w / 2} 0 V${-PORTAL.h + 40} A${PORTAL.w / 2} 40 0 0 1 ${PORTAL.w / 2} ${-PORTAL.h + 40} V0`} fill="url(#cc-portal)" stroke={COLORES[k]} strokeWidth="9" />
                    <path d={`M${-PORTAL.w / 2 + 9} -4 V${-PORTAL.h + 42} A${PORTAL.w / 2 - 9} 33 0 0 1 ${PORTAL.w / 2 - 9} ${-PORTAL.h + 42} V-4`} fill="none" stroke="#ffffff" strokeOpacity=".7" strokeWidth="2" strokeDasharray="6 6" />
                    <rect x="-42" y={-PORTAL.h / 2 - 30} width="84" height="58" rx="10" fill="#ffffff" stroke={COLORES[k]} strokeWidth="3" />
                    <text
                      x="0"
                      y={-PORTAL.h / 2 - 1 - ((aj.lineas.length - 1) * inter) / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#0f172a"
                      fontWeight="900"
                      fontSize={aj.tam}
                      style={{ pointerEvents: 'none' }}
                    >
                      {aj.lineas.map((l, n) => (
                        <tspan key={n} x="0" dy={n ? inter : 0}>
                          {l}
                        </tspan>
                      ))}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Líneas de velocidad (turbo) */}
          {turbo > 0 && (
            <g key={`turbo-${turbo}`} className="cc-turbo" aria-hidden="true">
              {[30, 80, 280, 330, 60, 300].map((x, n) => (
                <line key={n} x1={x} y1={200 + n * 30} x2={x + (x < 180 ? -26 : 26)} y2={250 + n * 30} stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
              ))}
            </g>
          )}

          {/* Corredor (visto de espaldas) */}
          <g ref={corredor} transform={`translate(${W / 2} ${PISO})`}>
            <g key={`t-${tropiezo}`} className={tropiezo ? 'cc-tropiezo' : undefined}>
              <ellipse cx="0" cy="2" rx="24" ry="7" fill="#000" opacity=".25" />
              <g ref={piernaI}>
                <rect x="-12" y="-36" width="10" height="34" rx="5" fill="#1e3a8a" />
                <rect x="-14" y="-6" width="14" height="8" rx="4" fill="#f97316" />
              </g>
              <g ref={piernaD}>
                <rect x="2" y="-36" width="10" height="34" rx="5" fill="#1e3a8a" />
                <rect x="0" y="-6" width="14" height="8" rx="4" fill="#f97316" />
              </g>
              <g ref={brazoI}>
                <rect x="-22" y="-66" width="9" height="28" rx="4.5" fill="#d4a373" />
              </g>
              <g ref={brazoD}>
                <rect x="13" y="-66" width="9" height="28" rx="4.5" fill="#d4a373" />
              </g>
              <rect x="-16" y="-72" width="32" height="40" rx="10" fill="#14b8a6" />
              <rect x="-11" y="-66" width="22" height="24" rx="6" fill="#f59e0b" />
              <text x="0" y="-50" textAnchor="middle" fontSize="13" fontWeight="900" fill="#0f172a">1</text>
              <circle cx="0" cy="-86" r="15" fill="#d4a373" />
              <path d="M-15 -88 A15 15 0 0 1 15 -88 Q15 -76 0 -76 Q-15 -76 -15 -88 Z" fill="#3f2a1d" />
              <path d="M-16 -90 Q0 -108 16 -90 Z" fill="#ef4444" />
              <rect x="-17" y="-92" width="34" height="5" rx="2.5" fill="#b91c1c" />
            </g>
          </g>

          {/* Metros recorridos */}
          <rect x="10" y="10" width="78" height="26" rx="13" fill="#0f172a" opacity=".55" />
          <text ref={metros} x="49" y="23" textAnchor="middle" dominantBaseline="central" fill="#ffffff" fontSize="13" fontWeight="900">
            0 m
          </text>
          {estado === 'listo' && (
            <text x={W / 2} y={HZ + 60} textAnchor="middle" fontSize="26" fontWeight="900" fill="#ffffff" stroke="#4c1d95" strokeWidth="5" paintOrder="stroke" className="animate-pop">
              ¡Prepárate!
            </text>
          )}
        </svg>
      </div>

      {/* Botones grandes para cambiar de carril (también sirven en tablet y PC) */}
      <div className="mx-auto mt-3 flex max-w-sm items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => cambiarCarril(-1)}
          disabled={carril === 0 || estado === 'pausa'}
          className="flex size-14 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-[0_4px_0_0_#4c1d95] transition active:translate-y-1 active:shadow-none disabled:opacity-40"
          aria-label="Carril de la izquierda"
        >
          <ChevronLeft className="size-8" aria-hidden="true" />
        </button>
        <p className="flex-1 text-center text-sm font-bold text-suave" aria-live="polite">
          Carril {NOMBRE_CARRIL[carril]}
          {textoCarril && <span className="block truncate font-black text-tinta">{textoCarril}</span>}
        </p>
        <button
          type="button"
          onClick={() => cambiarCarril(1)}
          disabled={carril === CARRILES - 1 || estado === 'pausa'}
          className="flex size-14 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-[0_4px_0_0_#4c1d95] transition active:translate-y-1 active:shadow-none disabled:opacity-40"
          aria-label="Carril de la derecha"
        >
          <ChevronRight className="size-8" aria-hidden="true" />
        </button>
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || (estado === 'listo' ? 'Lee la pregunta… ¡ya vienen los portales!' : 'Cruza el portal con la respuesta correcta.')}
      </p>

      <style>{`
        @keyframes cc-turbo { from { opacity: 1; transform: translateY(-20px) } to { opacity: 0; transform: translateY(60px) } }
        .cc-turbo { animation: cc-turbo .7s ease-out forwards }
        @keyframes cc-tropiezo { 0%,100% { transform: rotate(0) } 25% { transform: rotate(-14deg) translateY(4px) } 60% { transform: rotate(10deg) } }
        .cc-tropiezo { transform-box: fill-box; transform-origin: center bottom; animation: cc-tropiezo .6s ease-in-out }
        @media (prefers-reduced-motion: reduce) { .cc-turbo, .cc-tropiezo { animation: none } }
      `}</style>
    </div>
  );
}
