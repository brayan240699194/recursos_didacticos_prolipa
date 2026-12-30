import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, House, Timer } from 'lucide-react';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { AvisoEscena, CabAccion, cssAccion, useBucle, useSeguidas } from './accionCompacta.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import {
  CENTRO,
  DURACION_TORMENTA,
  LADO,
  NOMBRE_ESQUINA,
  RADIO_INICIO,
  alcanzado,
  asignarEsquinas,
  centroRefugio,
  dentroDelMapa,
  moverDireccion,
  moverHacia,
  normalizarRondas,
  puntoExpulsion,
  radioTormenta,
  refugioEn,
  refugioTocado,
  refugios,
  sacarDe,
  tiempoMedio,
  tiempoRestante,
} from '../../dominio/juegos/zonaLogica.js';

// Zona segura
// Un círculo seguro se va cerrando desde el borde del mapa. En las esquinas hay refugios con las respuestas: llega al
// refugio correcto antes de que el círculo se cierre. Se camina con las flechas/WASD, con los botones, arrastrando el
// dedo, o tocando un refugio: el personaje va solo hasta él.
//
// Decisiones:
// · Refugio equivocado: −1 vida, el refugio se cierra y el personaje sale despedido hacia el centro; puede seguir
//   intentando con el tiempo que quede (la tormenta se detiene solo durante el rebote).
// · La tormenta te alcanza (o se acaba el tiempo): −1 vida y se REPITE la misma pregunta con los
//   refugios mezclados (así se practica la respuesta; las vidas evitan un bucle infinito).
//
// { tipo: "zona-segura", titulo?, instruccion?, segundos? (15-18 recomendado),
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }   (acepta `preguntas`)

const RECTS = refugios();
// Color del borde de cada refugio y su relleno claro (el verde queda reservado para «correcto»)
const ESTILO = [
  { borde: '#c2410c', relleno: '#ffedd5' },
  { borde: '#1d4ed8', relleno: '#dbeafe' },
  { borde: '#be185d', relleno: '#fce7f3' },
  { borde: '#0e7490', relleno: '#cffafe' },
];
const MS_LISTO = 900;
const MS_REBOTE = 650;
const SIGNO = { ancho: 100, alto: 64 };

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const GRANDE = 3000; // la tormenta y el fondo cubren también lo que rodea al mapa en pantallas anchas o altas

/** Medidas del mundo según la caja disponible: el mapa (cuadrado) se acomoda a lo que sobra de la caja y el fondo llena el resto. */
function vistaDe(w, h, rc, rb) {
  const S = Math.max(120, Math.min(w - rc, h - rb));
  const px = rc + (w - rc - S) / 2;
  const py = (h - rb - S) / 2;
  const k = LADO / S;
  const r1 = (n) => Math.round(n * 10) / 10;
  return { x0: r1(-px * k), y0: r1(-py * k), w: r1(w * k), h: r1(h * k) };
}

/** Camino del anillo de tormenta: todo el mapa menos un círculo de radio r (regla evenodd). */
function caminoTormenta(r) {
  const R = Math.max(0.5, r);
  const { x, y } = CENTRO;
  return `M-${GRANDE} -${GRANDE}H${LADO + GRANDE}V${LADO + GRANDE}H-${GRANDE}Z M${(x + R).toFixed(1)} ${y} A${R.toFixed(1)} ${R.toFixed(1)} 0 1 0 ${(x - R).toFixed(1)} ${y} A${R.toFixed(1)} ${R.toFixed(1)} 0 1 0 ${(x + R).toFixed(1)} ${y}Z`;
}

export default function ZonaSegura({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);
  const duracion = Math.min(40, Math.max(8, Number(actividad.segundos) || DURACION_TORMENTA));
  const seguidas = useSeguidas();

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('listo'); // listo | mover | rebote | pausa
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [tormentas, setTormentas] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto, extra? }
  const [vista, setVista] = useState({ x0: 0, y0: 0, w: LADO, h: LADO });
  const [cruceta, setCruceta] = useState(false); // botones en pantalla (celulares); con teclado o arrastrando no hacen falta
  const [asignacion, setAsignacion] = useState([null, null, null, null]);
  const [cerrados, setCerrados] = useState([]);
  const [salvo, setSalvo] = useState(null); // esquina donde quedó a salvo
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];

  // Simulación en refs (60 fps sin re-renderizar React)
  const pos = useRef({ ...CENTRO });
  const objetivo = useRef(null); // destino del dedo/ratón o del refugio tocado
  const teclas = useRef(new Set());
  const botones = useRef(new Set());
  const tTormenta = useRef(0);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const asigRef = useRef(asignacion);
  asigRef.current = asignacion;
  const cerradosRef = useRef(cerrados);
  cerradosRef.current = cerrados;
  const salvoRef = useRef(false);
  const rebote = useRef(null); // { desde, hasta, t0 }
  const tiempos = useRef([]);
  const svg = useRef(null);
  const jugador = useRef(null);
  const tormenta = useRef(null);
  const borde = useRef(null);
  const halo = useRef(null);
  const capaTormenta = useRef(null);
  const escena = useRef(null);
  const relojTexto = useRef(null);
  const timers = useRef(new Set());

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const cambiarEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };

  /** Prepara una ronda (nueva o repetida): refugios mezclados y tormenta abierta. */
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    const a = asignarEsquinas(r.opciones.length);
    asigRef.current = a;
    cerradosRef.current = [];
    salvoRef.current = false;
    setAsignacion(a);
    setCerrados([]);
    setSalvo(null);
    pos.current = { ...CENTRO };
    objetivo.current = null;
    tTormenta.current = 0;
    rebote.current = null;
    cambiarEstado('listo');
    esperar(() => cambiarEstado('mover'), MS_LISTO);
  };

  /** Entró a un refugio. */
  const resolver = useRef(() => {});
  resolver.current = (esquina) => {
    if (estadoRef.current !== 'mover') return;
    const opcion = asigRef.current[esquina];
    objetivo.current = null;
    if (opcion === ronda.correcta) {
      cambiarEstado('pausa');
      salvoRef.current = true;
      tiempos.current.push(tTormenta.current);
      const animo = seguidas.acierto();
      setSalvo(esquina);
      setAciertos((a) => a + 1);
      sonar('correcto');
      vibrar([40, 30, 80]);
      setAviso({ tipo: 'ok', texto: animo || '¡A salvo!', extra: ronda.explicacion });
      esperar(() => {
        setAviso(null);
        if (i + 1 >= rondas.length) setFase('fin');
        else {
          setI(i + 1);
          prepararRonda(i + 1);
        }
      }, ronda.explicacion ? 2800 : 1500);
    } else {
      // Refugio equivocado: se cierra y el personaje sale rebotado hacia el centro
      seguidas.fallo();
      const v = vidas - 1;
      setVidas(v);
      setFallos((f) => f + 1);
      const nuevos = [...cerradosRef.current, esquina];
      cerradosRef.current = nuevos;
      setCerrados(nuevos);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : 'Ese no era. Prueba otro' });
      if (v <= 0) {
        cambiarEstado('pausa');
        esperar(() => setFase('fin'), 1500);
        return;
      }
      esperar(() => setAviso(null), 1500);
      rebote.current = { desde: { ...pos.current }, hasta: puntoExpulsion(RECTS[esquina]), t0: performance.now() };
      cambiarEstado('rebote');
    }
  };

  /** La tormenta alcanzó al personaje (o se acabó el tiempo). */
  const atrapado = useRef(() => {});
  atrapado.current = () => {
    if (estadoRef.current !== 'mover') return;
    cambiarEstado('pausa');
    objetivo.current = null;
    seguidas.fallo();
    const v = vidas - 1;
    setVidas(v);
    setTormentas((n) => n + 1);
    sonar('choque');
    vibrar([60, 40, 60, 40, 60]);
    setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : 'Te alcanzó la tormenta. Otra vez' });
    esperar(() => {
      if (v <= 0) return setFase('fin');
      setAviso(null);
      prepararRonda(i);
    }, 1600);
  };

  // ---------- Bucle de animación ----------
  const seg = useRef(-1);
  const ultimoPaso = useRef(0);
  useBucle(fase === 'juego', (t, dt) => {
    const st = estadoRef.current;

    if (st === 'mover') {
      tTormenta.current += dt;
      const k = teclas.current;
      const b = botones.current;
      const dir = {
        x: (k.has('r') || b.has('r') ? 1 : 0) - (k.has('l') || b.has('l') ? 1 : 0),
        y: (k.has('d') || b.has('d') ? 1 : 0) - (k.has('u') || b.has('u') ? 1 : 0),
      };
      const antes = pos.current;
      let p = antes;
      if (dir.x || dir.y) {
        objetivo.current = null;
        p = moverDireccion(p, dir, dt);
      } else if (objetivo.current) {
        p = moverHacia(p, objetivo.current, dt);
        if (p.x === objetivo.current.x && p.y === objetivo.current.y) objetivo.current = null;
      }
      p = dentroDelMapa(p);
      for (const c of cerradosRef.current) p = sacarDe(p, RECTS[c]);
      pos.current = p;
      if (Math.hypot(p.x - antes.x, p.y - antes.y) > 0.01 && t - ultimoPaso.current > 260) {
        ultimoPaso.current = t;
        sonar('paso');
      }
      const k2 = refugioEn(p, asigRef.current, cerradosRef.current, RECTS);
      if (k2 >= 0) resolver.current(k2);
      else if (tiempoRestante(tTormenta.current, duracion) <= 0 || alcanzado(p, radioTormenta(tTormenta.current, duracion))) atrapado.current();
    } else if (st === 'rebote' && rebote.current) {
      const { desde, hasta, t0 } = rebote.current;
      const f = Math.min(1, (t - t0) / MS_REBOTE);
      const e = 1 - (1 - f) ** 3;
      pos.current = { x: desde.x + (hasta.x - desde.x) * e, y: desde.y + (hasta.y - desde.y) * e - Math.sin(f * Math.PI) * 26 };
      if (f >= 1) {
        pos.current = { ...hasta };
        rebote.current = null;
        cambiarEstado('mover');
      }
    }

    // Tormenta: radio del círculo seguro y su anillo
    const r = st === 'listo' ? RADIO_INICIO : radioTormenta(tTormenta.current, duracion);
    const d = caminoTormenta(r);
    tormenta.current?.setAttribute('d', d);
    const rr = Math.max(0.5, r).toFixed(1);
    borde.current?.setAttribute('r', rr);
    halo.current?.setAttribute('r', rr);
    if (capaTormenta.current) capaTormenta.current.style.opacity = salvoRef.current ? '0' : '1';

    // Reloj
    const restante = st === 'listo' ? duracion : tiempoRestante(tTormenta.current, duracion);
    const s = Math.ceil(restante);
    if (s !== seg.current) {
      seg.current = s;
      if (relojTexto.current) {
        relojTexto.current.textContent = `${s} s`;
        relojTexto.current.parentElement.dataset.urgente = s <= 5 ? '1' : '0';
      }
      if (s <= 3 && s > 0 && st === 'mover') sonar('click');
    }

    jugador.current?.setAttribute('transform', `translate(${pos.current.x.toFixed(1)} ${pos.current.y.toFixed(1)})`);
  });

  // El mapa se acomoda a la caja (y a la cabecera flotante o los botones, si los hay); el fondo llena el resto.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const el = escena.current;
    if (!el) return undefined;
    const medir = () => {
      if (el.clientWidth < 20 || el.clientHeight < 20) return;
      const conBotones = !!window.matchMedia?.('(pointer: coarse), (max-width: 640px)').matches;
      setCruceta(conBotones);
      const cab = el.closest('.ac-raiz')?.querySelector('.ac-cab');
      const flota = cab && getComputedStyle(cab).position === 'absolute';
      const vertical = !flota;
      const rc = flota ? cab.offsetWidth + 14 : 0;
      const rb = conBotones && vertical ? 140 : 0;
      const n = vistaDe(el.clientWidth, el.clientHeight, rc, rb);
      setVista((a) => (a.x0 === n.x0 && a.y0 === n.y0 && a.w === n.w && a.h === n.h ? a : n));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fase]);

  // ---------- Teclado ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const MAPA_TECLAS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      const t = MAPA_TECLAS[e.code];
      if (t) {
        e.preventDefault();
        teclas.current.add(t);
      }
    };
    const arriba = (e) => {
      const t = MAPA_TECLAS[e.code];
      if (t) teclas.current.delete(t);
    };
    const soltar = () => {
      teclas.current.clear();
      botones.current.clear();
    };
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    window.addEventListener('blur', soltar);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
      window.removeEventListener('blur', soltar);
      soltar();
    };
  }, [fase]);

  // ---------- Tocar / arrastrar: el personaje sigue al dedo; tocar un refugio lo lleva hasta su centro ----------
  const destinoDe = (e) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const q = pt.matrixTransform(m.inverse());
    const k = refugioTocado(q, asigRef.current, cerradosRef.current, RECTS);
    return k >= 0 ? centroRefugio(RECTS[k]) : dentroDelMapa({ x: q.x, y: q.y });
  };
  // useDrag con umbral 0: el handler se llama ya en pointerdown, así que tocar y arrastrar hacen lo
  // mismo («ir allí»). No usamos filterTaps porque un toque no debe esperar a levantar el dedo.
  // Al soltar (last), el personaje sigue hasta el último punto tocado.
  const bindMapa = useDrag(
    ({ event, last }) => {
      if (!last) objetivo.current = destinoDe(event);
    },
    { pointer: { capture: true, keys: false } },
  );

  const empezar = () => {
    tiempos.current = [];
    seguidas.fallo();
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
    setTormentas(0);
    setAviso(null);
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={House}
        titulo={actividad.titulo || 'Zona segura'}
        instruccion={actividad.instruccion || 'Llega al refugio con la respuesta correcta antes de que se cierre el círculo seguro.'}
        color="#7c3aed"
        reglas={['Toca un refugio, arrastra el dedo, usa los botones o las flechas y WASD', `${maxVidas} vidas`, `${duracion} s por pregunta`]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : '¡Llegaste a salvo a todos los refugios!'}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos, total: rondas.length, detalle: { fallos, tormentas, tiempoMedio: tiempoMedio(tiempos.current) } })
        }
      />
    );

  const descripcion = asignacion
    .map((o, k) => (o == null ? null : `${NOMBRE_ESQUINA[k]}: ${ronda.opciones[o]}${cerrados.includes(k) ? ' (cerrado)' : ''}`))
    .filter(Boolean)
    .join('; ');
  const botonDir = 'ac-tecla zns-dir select-none touch-none [&_*]:pointer-events-none';
  const hudReloj = (
    <span className="ac-pastilla zns-reloj" data-urgente="0">
      <Timer className="size-4" aria-hidden="true" />
      <span ref={relojTexto}>{`${duracion} s`}</span>
    </span>
  );

  return (
    <div className="tarjeta ac ac-zona" key={partida}>
      <style>{cssAccion('ac-zona', { acento: '#6d28d9', fondo: 'linear-gradient(160deg,#f5f3ff,#faf5ff 60%,#f5f3ff)', fondoOscuro: 'linear-gradient(160deg,#1b1533,#22142e 60%,#1b1533)' })}</style>
      <style>{ESTILOS}</style>
      <div className="ac-raiz">
        <CabAccion progreso={{ actual: i + 1, total: rondas.length }} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta} extra={hudReloj} claveRonda={i} />

        <div className="ac-area">
          <div ref={escena} className={`ac-escena${aviso?.tipo === 'ok' ? ' zns-ok' : aviso?.tipo === 'mal' ? ' zns-mal' : ''}`}>
            <svg
              ref={svg}
              viewBox={`${vista.x0} ${vista.y0} ${vista.w} ${vista.h}`}
              preserveAspectRatio="xMidYMid slice"
              className="touch-none select-none [&_*]:pointer-events-none"
              role="img"
              aria-label={`Mapa visto desde arriba con refugios: ${descripcion}. El círculo seguro se cierra desde el borde.`}
              {...bindMapa()}
            >
              {/* Fondo liso que llena todo el espacio y el mapa encima */}
              <rect x={-GRANDE} y={-GRANDE} width={LADO + 2 * GRANDE} height={LADO + 2 * GRANDE} className="zns-fondo" />
              <rect x="1.5" y="1.5" width={LADO - 3} height={LADO - 3} rx="26" className="zns-mapa" strokeWidth="3" />

              {/* Refugios (debajo de la tormenta) */}
              {RECTS.map((q, k) => {
                if (asignacion[k] == null) return null;
                const est = ESTILO[k];
                const cerrado = cerrados.includes(k);
                const ok = salvo === k;
                return (
                  <rect
                    key={`h${k}`}
                    x={q.x}
                    y={q.y}
                    width={q.w}
                    height={q.h}
                    rx="16"
                    className={ok ? 'zns-refugio-ok' : cerrado ? 'zns-refugio-cerrado' : undefined}
                    fill={ok ? '#bbf7d0' : cerrado ? '#e2e8f0' : est.relleno}
                    stroke={ok ? '#15803d' : cerrado ? '#94a3b8' : est.borde}
                    strokeWidth={ok ? 8 : 5}
                    strokeDasharray={cerrado ? '10 8' : undefined}
                  />
                );
              })}

              {/* Tormenta: todo lo que queda fuera del círculo seguro, con un anillo claro en su borde */}
              <g ref={capaTormenta} aria-hidden="true">
                <path ref={tormenta} d={caminoTormenta(RADIO_INICIO)} className="zns-tormenta" fillRule="evenodd" />
                <circle ref={halo} cx={CENTRO.x} cy={CENTRO.y} r={RADIO_INICIO} fill="none" stroke="#c4b5fd" strokeOpacity=".55" strokeWidth="14" className="zns-halo" />
                <circle ref={borde} cx={CENTRO.x} cy={CENTRO.y} r={RADIO_INICIO} fill="none" stroke="#ffffff" strokeWidth="5" />
              </g>

              {/* Carteles (encima de la tormenta: siempre legibles) */}
              {RECTS.map((q, k) => {
                const o = asignacion[k];
                if (o == null) return null;
                const est = ESTILO[k];
                const cerrado = cerrados.includes(k);
                const ok = salvo === k;
                const cx = q.x + q.w / 2;
                const cy = q.y + q.h / 2;
                const aj = ajustarEtiqueta(ronda.opciones[o], SIGNO.ancho - 12, { altoMax: SIGNO.alto - 12, max: 26, min: 13 });
                const inter = aj.tam * 1.12;
                return (
                  <g key={`c${k}-${i}-${o}`} opacity={cerrado ? 0.7 : 1} className={`zns-cartel${cerrado ? ' zns-cartel-cerrado' : ''}${ok ? ' zns-cartel-ok' : ''}`} style={{ animationDelay: `${k * 0.07}s` }}>
                    <rect x={cx - SIGNO.ancho / 2} y={cy - SIGNO.alto / 2} width={SIGNO.ancho} height={SIGNO.alto} rx="12" fill={cerrado ? '#e2e8f0' : '#ffffff'} stroke={ok ? '#15803d' : cerrado ? '#94a3b8' : est.borde} strokeWidth={ok ? 6 : 4} />
                    <text x={cx} y={cy - ((aj.lineas.length - 1) * inter) / 2} textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontWeight="900" fontSize={aj.tam}>
                      {aj.lineas.map((l, n) => (
                        <tspan key={n} x={cx} dy={n ? inter : 0}>
                          {l}
                        </tspan>
                      ))}
                    </text>
                    {cerrado && (
                      <g transform={`translate(${cx + SIGNO.ancho / 2 - 4} ${cy - SIGNO.alto / 2 + 4})`}>
                        <circle r="13" fill="#64748b" stroke="#ffffff" strokeWidth="2.5" />
                        <rect x="-5.5" y="-1" width="11" height="8" rx="2" fill="#ffffff" />
                        <path d="M-3.5 -1 V-3.5 a3.5 3.5 0 0 1 7 0 V-1" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
                      </g>
                    )}
                    {ok && <circle cx={cx} cy={cy} r="34" className="zns-onda" fill="none" stroke="#22c55e" strokeWidth="6" />}
                    {ok && <circle cx={cx} cy={cy} r="34" className="zns-onda zns-onda2" fill="none" stroke="#86efac" strokeWidth="4" />}
                    {ok && (
                      <g transform={`translate(${cx + SIGNO.ancho / 2 - 4} ${cy - SIGNO.alto / 2 + 4})`} className="zns-sello">
                        <circle r="13" fill="#15803d" stroke="#ffffff" strokeWidth="2.5" />
                        <path d="M-5.5 0 L-1.5 4.5 L6 -4.5" stroke="#ffffff" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Personaje: una ficha */}
              <g ref={jugador} transform={`translate(${CENTRO.x} ${CENTRO.y})`}>
                <ellipse cx="0" cy="14" rx="12" ry="4.5" fill="#000" opacity=".25" />
                <g className={`zns-ficha${estado === 'rebote' ? ' zns-rebota' : ''}${salvo != null ? ' zns-salva' : ''}`}>
                  <circle r="14" fill="#6d28d9" stroke="#ffffff" strokeWidth="3.5" />
                  <circle r="4.5" fill="#ffffff" />
                  <circle cx="0" cy="-9" r="2.2" fill="#c4b5fd" />
                </g>
              </g>
            </svg>

            <AvisoEscena aviso={aviso} />

            {/* Cruceta (celulares): mantener pulsado para caminar; el arrastre, el toque en un refugio y el teclado hacen lo mismo */}
            {cruceta && (
              <div className="zns-cruceta" role="group" aria-label="Mover al personaje">
                <span />
                <BotonCruceta d="u" etiqueta="Arriba" Icono={ArrowUp} botones={botones} className={botonDir} />
                <span />
                <BotonCruceta d="l" etiqueta="Izquierda" Icono={ArrowLeft} botones={botones} className={botonDir} />
                <BotonCruceta d="d" etiqueta="Abajo" Icono={ArrowDown} botones={botones} className={botonDir} />
                <BotonCruceta d="r" etiqueta="Derecha" Icono={ArrowRight} botones={botones} className={botonDir} />
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="sr-only">Refugios: {descripcion}.</p>
    </div>
  );
}

const ESTILOS = `
.ac-zona .zns-reloj[data-urgente="1"] { background: #be123c; color: #fff; box-shadow: none; }
.ac-zona .zns-cruceta { position: absolute; z-index: 4; left: 50%; bottom: .7rem; transform: translateX(-50%); display: grid; grid-template-columns: repeat(3, 3.6rem); grid-template-rows: repeat(2, 3.6rem); gap: .3rem; }
.ac-zona .zns-dir { width: 3.6rem; height: 3.6rem; }
.ac-zona .zns-ficha { transform-box: fill-box; transform-origin: center; animation: zns-respira 1.4s ease-in-out infinite; }
.ac-zona .zns-rebota { animation: zns-gira .65s cubic-bezier(.3,1,.5,1); }
.ac-zona .zns-salva { animation: zns-brinca .55s cubic-bezier(.3,1.4,.5,1) 2; }
.ac-zona .zns-halo { animation: zns-pulso 1.3s ease-in-out infinite; }
.ac-zona:has(.zns-reloj[data-urgente="1"]) .zns-halo { animation-duration: .42s; }
.ac-zona .ac-escena::before { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none; opacity: 0; box-shadow: inset 0 0 70px 10px rgba(225,29,72,.55); }
.ac-zona:has(.zns-reloj[data-urgente="1"]) .ac-escena::before { animation: zns-peligro .7s ease-in-out infinite; }
.ac-zona .zns-cartel { transform-box: fill-box; transform-origin: center; animation: zns-entra .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.ac-zona .zns-cartel-cerrado { animation: zns-sacude-cartel .5s ease-in-out; }
.ac-zona .zns-cartel-ok { animation: zns-cartel-ok .6s cubic-bezier(.34,1.56,.64,1); }
.ac-zona .zns-refugio-ok { transform-box: fill-box; transform-origin: center; animation: zns-refugio-ok .6s cubic-bezier(.34,1.56,.64,1); }
.ac-zona .zns-refugio-cerrado { transition: opacity .3s; }
.ac-zona .zns-onda { transform-box: fill-box; transform-origin: center; animation: zns-onda .8s ease-out forwards; }
.ac-zona .zns-onda2 { animation-delay: .18s; opacity: 0; animation-fill-mode: backwards; }
.ac-zona .zns-sello { transform-box: fill-box; transform-origin: center; animation: zns-sello .5s .15s cubic-bezier(.34,1.56,.64,1) backwards; }
.ac-zona .zns-mal > svg { animation: zns-sacude .5s ease-in-out; }
.ac-zona .zns-ok::after { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none; background: radial-gradient(circle at 50% 50%, rgba(74,222,128,.45), transparent 65%); animation: zns-destello .8s ease-out forwards; }
@keyframes zns-respira { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08, .94); } }
@keyframes zns-gira { 0% { transform: scale(1.3) rotate(0); } 60% { transform: scale(.8) rotate(540deg); } 100% { transform: scale(1) rotate(720deg); } }
@keyframes zns-brinca { 0%, 100% { transform: translateY(0) scale(1.1, .85); } 45% { transform: translateY(-14px) scale(.9, 1.15); } }
@keyframes zns-pulso { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
@keyframes zns-peligro { 0%, 100% { opacity: 0; } 50% { opacity: 1; } }
@keyframes zns-entra { from { opacity: 0; transform: scale(.5); } }
@keyframes zns-sacude-cartel { 0%, 100% { transform: none; } 20% { transform: translateX(-9px) rotate(-4deg); } 40% { transform: translateX(8px) rotate(3deg); } 60% { transform: translateX(-5px); } 80% { transform: translateX(3px); } }
@keyframes zns-cartel-ok { 0% { transform: scale(1); } 45% { transform: scale(1.18); } 100% { transform: scale(1.06); } }
@keyframes zns-refugio-ok { 0% { transform: scale(1); } 45% { transform: scale(1.12); } 100% { transform: scale(1.04); } }
@keyframes zns-onda { from { opacity: .9; transform: scale(.7); } to { opacity: 0; transform: scale(3.2); } }
@keyframes zns-sello { from { opacity: 0; transform: scale(0) rotate(-90deg); } }
@keyframes zns-sacude { 0%, 100% { transform: none; } 20% { transform: translateX(-8px); } 40% { transform: translateX(7px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(2px); } }
@keyframes zns-destello { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ac-zona :is(.zns-ficha, .zns-rebota, .zns-salva, .zns-halo, .zns-cartel, .zns-cartel-cerrado, .zns-cartel-ok, .zns-refugio-ok, .zns-onda, .zns-sello, .zns-mal > svg, .zns-ok::after, .ac-escena::before) { animation: none !important; } .ac-zona .zns-onda { display: none; } }
.ac-zona .zns-fondo { fill: #86efac; }
.ac-zona .zns-mapa { fill: #f0fdf4; stroke: #22c55e; }
.ac-zona .zns-tormenta { fill: #4c1d95; fill-opacity: .55; }
:root.oscuro .ac-zona .zns-fondo { fill: #1e1b3a; }
:root.oscuro .ac-zona .zns-mapa { fill: #2a2450; stroke: #5b4b9a; }
@media (min-width: 640px) and (orientation: landscape) { .ac-zona .zns-cruceta { left: .7rem; transform: none; } }
`;

/**
 * Botón de la cruceta: mantener pulsado = caminar. Cada botón tiene su propio controlador useDrag
 * para que se puedan pulsar dos a la vez (diagonal) con dos dedos.
 */
function BotonCruceta({ d, etiqueta, Icono, botones, className }) {
  const bind = useDrag(
    ({ first, active, event }) => {
      if (first) event.preventDefault();
      if (active) botones.current.add(d);
      else botones.current.delete(d); // soltar, cancelar o perder la captura
    },
    { pointer: { capture: true, keys: false } },
  );
  return (
    <button type="button" className={className} aria-label={etiqueta} {...bind()} onContextMenu={(e) => e.preventDefault()}>
      <Icono className="size-7" aria-hidden="true" />
    </button>
  );
}
