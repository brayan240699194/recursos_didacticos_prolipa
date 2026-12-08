import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { KeyRound, LockKeyhole, RotateCcw, RotateCw, ShieldCheck, Unlock, Zap } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import {
  VISTA,
  anguloDePunto,
  combinacionCorrecta,
  construirAnillos,
  encajar,
  giroParaSector,
  girosIniciales,
  normalizarDelta,
  puntosApertura,
  radiosAnillos,
  sectorEnVentana,
} from '../../dominio/juegos/bovedaLogica.js';

// Decodificador de caja fuerte
// Una bóveda digital con anillos concéntricos que giran. Arriba hay una ventana de lectura: lo que queda
// alineado en ella se muestra en el visor («LECTURA: …»). Gira los anillos hasta formar la respuesta y
// pulsa «Abrir». Correcta → la puerta se abre (cerrojos, volante, luz y confeti). Incorrecta → alarma,
// sacudida, una vida menos y se muestra la combinación correcta; luego sigue la próxima bóveda.
//  · Anillos (ver bovedaLogica.js): respuesta de 2-3 palabras = un anillo por palabra (exterior = 1.ª);
//    respuesta de 1 palabra/número = un solo anillo con las opciones (distractores repetidos hasta 6 sectores).
//  · Giro: arrastre circular sobre el anillo (useDrag de @use-gesture, ángulo acumulado sin saltos) con encaje
//    magnético al soltar; botones ↺ ↻ por anillo; teclado: Tab elige anillo, flechas giran.
//  · Bonus suave de rapidez (hasta +50) si se abre antes de que se vacíe la barra; nunca penaliza.
//
// { tipo: "caja-fuerte", titulo?, instruccion?, segundosBonus? (por defecto 20; 0 = sin bonus),
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const ACENTO = '#22d3ee';
const COLOR_ANILLO = ['#1e293b', '#273449', '#1b2638'];
const NOMBRE_ANILLO = ['exterior', 'del medio', 'interior'];

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const reducirMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Camino SVG de un sector de corona (ángulos en grados, horario desde arriba). */
function sectorCorona(rIn, rOut, a0, a1) {
  const p = (r, a) => {
    const rad = (a * Math.PI) / 180;
    return `${(Math.sin(rad) * r).toFixed(2)} ${(-Math.cos(rad) * r).toFixed(2)}`;
  };
  const grande = a1 - a0 > 180 ? 1 : 0;
  return `M${p(rOut, a0)} A${rOut} ${rOut} 0 ${grande} 1 ${p(rOut, a1)} L${p(rIn, a1)} A${rIn} ${rIn} 0 ${grande} 0 ${p(rIn, a0)} Z`;
}

export default function CajaFuerte({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const segundosBonus = Number.isFinite(Number(actividad.segundosBonus)) ? Math.max(0, Number(actividad.segundosBonus)) : 20;
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('girar'); // girar | abriendo | alarma | revelar
  const [i, setI] = useState(0);
  const [boveda, setBoveda] = useState(null); // { modo, anillos }
  const [indices, setIndices] = useState([]); // sector en la ventana por anillo (para el visor)
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [bonusTotal, setBonusTotal] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [foco, setFoco] = useState(-1);
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const anillos = boveda?.anillos || [];

  const giros = useRef([]); // giro objetivo (grados) por anillo
  const mostrados = useRef([]); // giro dibujado (se acerca al objetivo)
  const nodos = useRef([]);
  const arrastre = useRef(null); // { anillo } mientras se gira un anillo (lo lee el bucle de animación)
  const ultimoSector = useRef([]);
  const ultimoTic = useRef(0);
  const silencioHasta = useRef(0);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const svg = useRef(null);
  const timers = useRef(new Set());
  const sinMovimiento = useRef(reducirMovimiento());

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const restante = useCuentaRegresiva(segundosBonus, fase === 'juego' && estado === 'girar', () => {}, `${partida}-${i}`);
  const bonusActual = segundosBonus ? Math.round(50 * Math.max(0, restante ?? 0)) : 0;

  // Geometría y etiquetas (solo cambia con la bóveda)
  const geo = useMemo(() => {
    const radios = radiosAnillos(anillos.length || 1, { ...VISTA, radioCentro: anillos.length === 1 ? 58 : VISTA.radioCentro });
    return anillos.map((a, k) => {
      const r = radios[k];
      const paso = 360 / a.items.length;
      const ancho = 2 * (r.medio - r.grosor * 0.12) * Math.sin(((paso / 2) * Math.PI) / 180) - 10;
      const etiquetas = a.items.map((t) => ajustarEtiqueta(t, Math.max(30, ancho), { altoMax: r.grosor - 10, max: anillos.length === 1 ? 17 : 16, min: 8 }));
      return { ...r, paso, etiquetas };
    });
  }, [anillos]);

  // ---------- Rondas ----------
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    const b = construirAnillos(r);
    const iniciales = girosIniciales(b.anillos);
    giros.current = iniciales;
    // Pequeño giro de entrada (sin sonido de tic)
    mostrados.current = iniciales.map((g, k) => (sinMovimiento.current ? g : g + (k % 2 ? -1 : 1) * 140));
    silencioHasta.current = performance.now() + 900;
    ultimoSector.current = b.anillos.map((a, k) => sectorEnVentana(iniciales[k], a.items.length));
    arrastre.current = null;
    setBoveda(b);
    setIndices(ultimoSector.current);
    setI(indice);
    setEstado('girar');
    setAviso(null);
    setFoco(-1);
  };

  const siguiente = (vidasRestantes) => {
    if (vidasRestantes <= 0 || i + 1 >= rondas.length) setFase('fin');
    else prepararRonda(i + 1);
  };

  const girar = (k, dir) => {
    if (estadoRef.current !== 'girar' || !anillos[k]) return;
    const n = anillos[k].items.length;
    giros.current[k] = encajar(giros.current[k], n) + (dir * 360) / n;
  };

  const abrir = () => {
    if (estadoRef.current !== 'girar' || !boveda) return;
    // Encaja cualquier anillo que esté a medio girar
    arrastre.current = null;
    giros.current = giros.current.map((g, k) => encajar(g, anillos[k].items.length));
    const correcta = combinacionCorrecta(anillos, giros.current);
    if (correcta) {
      const nuevaRacha = racha + 1;
      const fr = segundosBonus ? Math.max(0, restante ?? 0) : 0;
      const ganados = puntosApertura(fr, nuevaRacha);
      setEstado('abriendo');
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setAciertos((a) => a + 1);
      setPuntos((p) => p + ganados);
      setBonusTotal((b) => b + Math.round(50 * fr));
      setConfeti((c) => c + 1);
      sonar('luz');
      esperar(() => sonar('moneda'), 260);
      esperar(() => sonar('correcto'), 620);
      vibrar([30, 40, 30, 40, 90]);
      setAviso({ tipo: 'ok', texto: `¡Acceso concedido! +${ganados}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      esperar(() => siguiente(vidas), ronda.explicacion ? 3000 : 2300);
    } else {
      const v = vidas - 1;
      setEstado('alarma');
      setVidas(v);
      setRacha(0);
      setFallos((f) => f + 1);
      sonar('choque');
      esperar(() => sonar('incorrecto'), 160);
      vibrar([120, 60, 120]);
      const clave = anillos.map((a) => a.items[a.correcto]).join(' ');
      setAviso({ tipo: 'mal', texto: v <= 0 ? `¡Alarma! Sin vidas. La clave era «${clave}».` : `¡Alarma! La clave era «${clave}».${ronda.explicacion ? ` ${ronda.explicacion}` : ''}` });
      // Tras la alarma, los anillos giran solos hasta la combinación correcta
      esperar(() => {
        setEstado('revelar');
        silencioHasta.current = performance.now() + 900;
        giros.current = giros.current.map((g, k) => giroParaSector(g, anillos[k].correcto, anillos[k].items.length));
      }, 900);
      esperar(() => siguiente(v), ronda.explicacion ? 3800 : 3000);
    }
  };

  // ---------- Bucle de animación (giro suave + encaje, sin re-render por cuadro) ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      raf = requestAnimationFrame(cuadro);
      const dt = Math.min(0.05, (t - anterior) / 1000);
      anterior = t;
      const as = boveda?.anillos || [];
      let cambio = false;
      as.forEach((a, k) => {
        const objetivo = giros.current[k] ?? 0;
        const arrastrando = arrastre.current?.anillo === k;
        let m = mostrados.current[k] ?? objetivo;
        if (arrastrando || sinMovimiento.current) m = objetivo;
        else {
          m += (objetivo - m) * Math.min(1, dt * 16);
          if (Math.abs(objetivo - m) < 0.05) m = objetivo;
        }
        mostrados.current[k] = m;
        nodos.current[k]?.setAttribute('transform', `rotate(${m.toFixed(2)})`);
        const s = sectorEnVentana(m, a.items.length);
        if (s !== ultimoSector.current[k]) {
          ultimoSector.current[k] = s;
          cambio = true;
          if (t > silencioHasta.current && t - ultimoTic.current > 45) {
            ultimoTic.current = t;
            sonar('paso');
          }
        }
      });
      if (cambio) setIndices([...ultimoSector.current]);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase, boveda]);

  // ---------- Arrastre circular ----------
  const aSvg = (e) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(m.inverse());
  };
  const anilloEn = (p) => {
    const r = Math.hypot(p.x, p.y);
    return geo.findIndex((g) => r >= g.interior - 3 && r <= g.exterior + 3);
  };
  // Un único gesto por bóveda: el ángulo previo y lo girado viajan en `memo` (sin re-render por cuadro).
  const bind = useDrag(
    ({ first, last, xy: [x, y], event, memo }) => {
      if (first) {
        if (estadoRef.current !== 'girar') return undefined;
        const p = aSvg({ clientX: x, clientY: y });
        if (!p) return undefined;
        const k = anilloEn(p);
        if (k < 0) return undefined;
        event.preventDefault();
        arrastre.current = { anillo: k };
        setFoco(k);
        return { previo: anguloDePunto(p.x, p.y), movido: 0 };
      }
      const a = arrastre.current;
      if (!a || !memo) return memo;
      if (last) {
        arrastre.current = null;
        const n = anillos[a.anillo]?.items.length;
        if (!n) return memo;
        giros.current[a.anillo] = encajar(giros.current[a.anillo], n);
        if (memo.movido > 3) sonar('click');
        return memo;
      }
      const p = aSvg({ clientX: x, clientY: y });
      if (!p || Math.hypot(p.x, p.y) < 12) return memo; // cerca del centro el ángulo es inestable
      const ang = anguloDePunto(p.x, p.y);
      const d = normalizarDelta(ang - memo.previo);
      giros.current[a.anillo] += d;
      return { previo: ang, movido: memo.movido + Math.abs(d) };
    },
    { pointer: { capture: true, keys: false } }, // sin flechas de use-gesture: el teclado lo maneja cada anillo
  );

  const teclaAnillo = (k) => (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      girar(k, 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      girar(k, -1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      abrir();
    }
  };

  const empezar = () => {
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setBonusTotal(0);
    setConfeti(0);
    setPartida((p) => p + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={LockKeyhole}
        titulo={actividad.titulo || 'Decodificador de caja fuerte'}
        instruccion={
          actividad.instruccion ||
          'Gira los anillos de la bóveda hasta que la ventana de arriba muestre la respuesta correcta y pulsa «Abrir». Si fallas, suena la alarma.'
        }
        color="linear-gradient(135deg,#0f172a,#0e7490)"
        reglas={['3 vidas', 'Arrastra o usa ↺ ↻', segundosBonus ? 'Bonus por rapidez' : 'Sin prisa', 'Tab + flechas']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Te atrapó la alarma!' : `¡Bóvedas abiertas!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos, bonusRapidez: bonusTotal } })}
      />
    );

  if (!boveda) return null;

  const textoLectura = anillos.map((a, k) => a.items[indices[k] ?? 0]).join(' ');
  const abierta = estado === 'abriendo';
  const alarma = estado === 'alarma';
  const revelar = estado === 'revelar';
  const nombreAnillo = (k) => (anillos.length === 1 ? 'Dial' : `Anillo ${NOMBRE_ANILLO[anillos.length === 2 && k === 1 ? 2 : k]}`);
  const rCentro = geo[geo.length - 1]?.interior ?? 40;

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`${i + 1}/${rondas.length}`} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      {segundosBonus > 0 && (
        <div className="mx-auto mb-3 flex max-w-sm items-center gap-2" aria-hidden="true">
          <Zap className="size-4 text-amber-600" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-amber-400 transition-[width] duration-200 ease-linear" style={{ width: `${Math.max(0, restante ?? 0) * 100}%` }} />
          </div>
          <span className="w-20 text-right text-xs font-extrabold text-suave tabular-nums">{bonusActual > 0 ? `Bonus +${bonusActual}` : 'Sin bonus'}</span>
        </div>
      )}

      {/* Bóveda */}
      <div className={`escenario relative aspect-square [--ratio:1] [--reservado:30rem] [--max:22rem] ${alarma ? 'caj-sacudir' : ''}`}>
        {/* Interior que aparece al abrir */}
        <div
          className={`absolute inset-[4%] flex flex-col items-center justify-center rounded-full text-center transition-opacity duration-300 ${abierta ? 'opacity-100' : 'opacity-0'}`}
          style={{ background: 'radial-gradient(circle, #fef9c3 0%, #fde047 35%, #0e7490 75%, #0f172a 100%)' }}
          aria-hidden="true"
        >
          <ShieldCheck className="size-16 text-[#0f172a]" />
          <span className="mt-1 text-lg font-black text-[#0f172a]">ACCESO CONCEDIDO</span>
        </div>

        <div className={`caj-puerta absolute inset-0 ${abierta ? 'caj-abrir' : ''}`} key={`p-${i}`}>
          <svg
            ref={svg}
            viewBox="-180 -180 360 360"
            className="block size-full touch-none select-none"
            role="group"
            aria-label={`Bóveda con ${anillos.length === 1 ? 'un dial' : `${anillos.length} anillos`}. Lectura actual: ${textoLectura}.`}
            {...bind()}
          >
            <defs>
              <radialGradient id="caj-metal" cx="0.35" cy="0.3" r="0.8">
                <stop offset="0" stopColor="#64748b" />
                <stop offset="0.55" stopColor="#334155" />
                <stop offset="1" stopColor="#0f172a" />
              </radialGradient>
              <radialGradient id="caj-hub" cx="0.4" cy="0.35" r="0.7">
                <stop offset="0" stopColor="#94a3b8" />
                <stop offset="1" stopColor="#1e293b" />
              </radialGradient>
            </defs>

            {/* Marco y cerrojos */}
            <circle r="178" fill="#0b1220" />
            <g className={abierta ? 'caj-cerrojos-abiertos' : 'caj-cerrojos'}>
              {Array.from({ length: 8 }, (_, k) => (
                <rect key={k} x="-9" y="-178" width="18" height="16" rx="3" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" transform={`rotate(${k * 45 + 22.5})`} />
              ))}
            </g>
            <circle r="166" fill="url(#caj-metal)" stroke={alarma ? '#f43f5e' : '#475569'} strokeWidth="4" />
            {/* Marcas del borde */}
            {Array.from({ length: 60 }, (_, k) => (
              <line key={k} x1="0" y1={-164} x2="0" y2={k % 5 ? -161 : -157} stroke="#94a3b8" strokeWidth={k % 5 ? 1 : 2} transform={`rotate(${k * 6})`} />
            ))}

            {/* Anillos */}
            {anillos.map((a, k) => {
              const g = geo[k];
              if (!g) return null;
              const activo = foco === k && estado === 'girar';
              return (
                <g
                  key={`${i}-${k}`}
                  tabIndex={estado === 'girar' ? 0 : -1}
                  role="slider"
                  aria-label={nombreAnillo(k)}
                  aria-valuemin={0}
                  aria-valuemax={a.items.length - 1}
                  aria-valuenow={indices[k] ?? 0}
                  aria-valuetext={a.items[indices[k] ?? 0]}
                  onFocus={() => setFoco(k)}
                  onBlur={() => setFoco((f) => (f === k ? -1 : f))}
                  onKeyDown={teclaAnillo(k)}
                  className="caj-anillo cursor-grab outline-none"
                >
                  <g ref={(n) => (nodos.current[k] = n)}>
                    <circle r={g.medio} fill="none" stroke={COLOR_ANILLO[k % COLOR_ANILLO.length]} strokeWidth={g.grosor} />
                    <circle r={g.exterior - 1} fill="none" stroke="#64748b" strokeWidth="1.5" />
                    <circle r={g.interior + 1} fill="none" stroke="#0f172a" strokeWidth="1.5" />
                    {a.items.map((t, s) => {
                      const et = g.etiquetas[s];
                      const inter = et.tam * 1.12;
                      return (
                        <g key={s} transform={`rotate(${s * g.paso})`}>
                          <line x1="0" y1={-g.interior} x2="0" y2={-g.exterior} stroke="#0b1220" strokeWidth="2" transform={`rotate(${g.paso / 2})`} />
                          <circle cy={-g.exterior + 5} r="1.6" fill="#64748b" />
                          <text
                            y={-g.medio - ((et.lineas.length - 1) * inter) / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#e2e8f0"
                            fontWeight="900"
                            fontSize={et.tam}
                            style={{ pointerEvents: 'none' }}
                          >
                            {et.lineas.map((l, n) => (
                              <tspan key={n} x="0" dy={n ? inter : 0}>
                                {l}
                              </tspan>
                            ))}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                  {/* Ventana de lectura de este anillo (fija) */}
                  <path
                    d={sectorCorona(g.interior + 1, g.exterior - 1, -g.paso / 2, g.paso / 2)}
                    fill={revelar ? '#f59e0b33' : abierta ? '#22c55e33' : `${ACENTO}1f`}
                    stroke={revelar ? '#f59e0b' : abierta ? '#22c55e' : alarma ? '#f43f5e' : ACENTO}
                    strokeWidth={activo ? 4 : 2.5}
                    style={{ pointerEvents: 'none' }}
                  />
                  {activo && <circle r={g.medio} fill="none" stroke={ACENTO} strokeOpacity=".55" strokeWidth={g.grosor + 4} strokeDasharray="4 8" style={{ pointerEvents: 'none' }} />}
                </g>
              );
            })}

            {/* Marca superior */}
            <path d="M-11 -179 L11 -179 L0 -163 Z" fill={alarma ? '#f43f5e' : ACENTO} />

            {/* Volante central */}
            <g className={abierta ? 'caj-volante' : ''}>
              <circle r={rCentro - 3} fill="url(#caj-hub)" stroke="#0f172a" strokeWidth="2" />
              {[0, 120, 240].map((a) => (
                <rect key={a} x="-3.5" y={-(rCentro - 8)} width="7" height={rCentro - 8} rx="3.5" fill="#cbd5e1" transform={`rotate(${a})`} />
              ))}
              <circle r={Math.max(8, rCentro * 0.28)} fill={abierta ? '#22c55e' : alarma ? '#f43f5e' : '#0f172a'} stroke="#cbd5e1" strokeWidth="2" className={alarma ? 'caj-led' : ''} />
            </g>

            {/* Luz de alarma */}
            {alarma && <circle r="178" fill="#f43f5e" className="caj-flash" style={{ pointerEvents: 'none' }} />}
          </svg>
        </div>
      </div>

      {/* Visor digital */}
      <div
        className={`mx-auto mt-4 max-w-sm rounded-2xl border-2 px-4 py-3 font-mono ${alarma ? 'border-[#f43f5e] bg-[#1f0a10]' : revelar ? 'border-[#f59e0b] bg-[#1c1404]' : 'border-[#155e75] bg-[#04110f]'}`}
        aria-live="polite"
      >
        <p className={`text-xs font-bold tracking-[0.2em] ${alarma ? 'text-[#fda4af]' : revelar ? 'text-[#fcd34d]' : 'text-[#67e8f9]'}`}>
          {alarma ? 'ALARMA' : revelar ? 'CLAVE CORRECTA' : abierta ? 'DESBLOQUEADO' : 'LECTURA'}
        </p>
        <p className={`mt-0.5 text-lg leading-snug font-black break-words sm:text-xl ${alarma ? 'text-[#fecdd3]' : revelar ? 'text-[#fde68a]' : 'text-[#86efac]'}`}>{textoLectura}</p>
      </div>

      {/* Controles por anillo */}
      <div className="mx-auto mt-3 max-w-sm space-y-2">
        {anillos.map((a, k) => (
          <div key={`${i}-${k}`} className={`flex items-center gap-2 rounded-2xl border p-1.5 ${foco === k ? 'border-cyan-500 ring-2 ring-cyan-500/40' : 'border-borde'} bg-superficie`}>
            <button
              type="button"
              onClick={() => girar(k, -1)}
              disabled={estado !== 'girar'}
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#0f172a] text-[#ffffff] transition active:scale-95 disabled:opacity-40"
              aria-label={`Girar ${nombreAnillo(k).toLowerCase()} a la izquierda`}
            >
              <RotateCcw className="size-6" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <p className="text-[11px] font-extrabold tracking-wider text-suave uppercase">{nombreAnillo(k)}</p>
              <p className="truncate text-base font-black text-tinta">{a.items[indices[k] ?? 0]}</p>
            </div>
            <button
              type="button"
              onClick={() => girar(k, 1)}
              disabled={estado !== 'girar'}
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#0f172a] text-[#ffffff] transition active:scale-95 disabled:opacity-40"
              aria-label={`Girar ${nombreAnillo(k).toLowerCase()} a la derecha`}
            >
              <RotateCw className="size-6" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-center">
        <Boton variante="cta" tamano="lg" className="w-full max-w-xs" onClick={abrir} disabled={estado !== 'girar'}>
          {abierta ? <Unlock className="size-5" aria-hidden="true" /> : <KeyRound className="size-5" aria-hidden="true" />} {abierta ? '¡Abierta!' : 'Abrir'}
        </Boton>
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-base font-black sm:text-lg ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : 'text-suave'}`}
      >
        {aviso?.texto || 'Arrastra los anillos (o usa ↺ ↻) hasta leer la respuesta en la ventana.'}
      </p>

      <style>{`
        .caj-puerta { transform-origin: 6% 50%; }
        .caj-abrir { animation: caj-abrir 1.1s .55s cubic-bezier(.5,0,.3,1) forwards; }
        @keyframes caj-abrir { to { transform: perspective(900px) rotateY(-78deg); filter: brightness(.7); } }
        .caj-cerrojos-abiertos { animation: caj-cerrojos .35s ease-in forwards; transform-origin: 0 0; }
        @keyframes caj-cerrojos { to { transform: scale(.9); opacity: .6; } }
        .caj-volante { animation: caj-volante .7s ease-in-out forwards; transform-origin: 0 0; }
        @keyframes caj-volante { to { transform: rotate(240deg); } }
        .caj-anillo:focus-visible { outline: none; }
        @keyframes caj-sacudir { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-10px) rotate(-1.5deg) } 40% { transform: translateX(9px) rotate(1deg) } 60% { transform: translateX(-6px) } 80% { transform: translateX(4px) } }
        .caj-sacudir { animation: caj-sacudir .5s ease-in-out; }
        @keyframes caj-flash { 0%,100% { opacity: 0 } 25%,75% { opacity: .28 } 50% { opacity: .08 } }
        .caj-flash { animation: caj-flash .9s ease-in-out forwards; }
        @keyframes caj-led { 0%,100% { opacity: 1 } 50% { opacity: .3 } }
        .caj-led { animation: caj-led .3s linear 3; }
        @media (prefers-reduced-motion: reduce) {
          .caj-abrir { animation: none; opacity: .15; transition: opacity .3s; }
          .caj-volante, .caj-sacudir, .caj-cerrojos-abiertos, .caj-led { animation: none; }
          .caj-flash { animation: none; opacity: .18; }
        }
      `}</style>
    </div>
  );
}
