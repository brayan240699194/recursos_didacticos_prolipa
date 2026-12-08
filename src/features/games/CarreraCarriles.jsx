import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { ChevronLeft, ChevronRight, Coins, Flame, Footprints, Hand, Keyboard, Zap } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { CARRILES, ESCENA_RUNNER, VEL_BASE, VEL_MAX, VEL_MIN, direccionDeslizamiento, moverCarril, nuevaVelocidad, proyectar, puntosPortal, repartirCarriles } from '../../dominio/juegos/runner.js';
import TextoSvg from './TextoSvg.jsx';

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
// Ciudad a los lados de la pista (edificios reutilizados: se reciclan al pasar)
const EDIFICIOS = 7;
const COLOR_EDIF = ['#f472b6', '#60a5fa', '#fbbf24', '#34d399', '#a78bfa', '#fb923c'];
const ALTO_EDIF = [150, 210, 120, 180, 240, 165];
// Monedas: una fila en un carril, llegan antes que los portales
const MONEDAS = 4;
const SEP_MONEDA = 0.085;
const ADELANTO_MONEDAS = 0.62; // cuánto antes que los portales llega la primera moneda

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
  const [monedas, setMonedas] = useState(0);
  // Monedas de la ronda: se cuentan en refs (sin redibujar la escena) y se pasan a React al resolver
  const monedasPend = useRef(0);
  const chipMonedas = useRef(null);
  useEffect(() => {
    if (chipMonedas.current) chipMonedas.current.textContent = String(monedas + monedasPend.current);
  });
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
  const baldosas = useRef(null);
  const cuerpo = useRef(null);
  const sombra = useRef(null);
  const estela = useRef(null);
  const turboHasta = useRef(0);
  const edificios = useRef({ izq: [], der: [] });
  const nodosMoneda = useRef([]);
  const monedaViva = useRef([]);
  const carrilMonedas = useRef(1);
  const metros = useRef(null);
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
    // Fila de monedas en un carril al azar (distinto del actual cuando se puede: invita a moverse)
    const otros = [0, 1, 2].filter((c) => c !== carrilObj.current);
    carrilMonedas.current = otros[Math.floor(Math.random() * otros.length)];
    monedaViva.current = Array.from({ length: MONEDAS }, () => true);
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
    if (monedasPend.current) {
      const n = monedasPend.current;
      monedasPend.current = 0;
      setMonedas((m) => m + n);
      setPuntos((p) => p + n * 10);
    }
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
      turboHasta.current = performance.now() + 1400;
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
      // Corredor: cambia de carril con suavidad, rebota al correr y se inclina al cambiar de carril
      carrilX.current += (carrilObj.current - carrilX.current) * Math.min(1, dt * 14);
      const pc = proyectar(0, carrilX.current);
      corredor.current?.setAttribute('transform', `translate(${pc.x.toFixed(1)} ${PISO})`);
      const paso = recorrido.current * 38;
      const a = Math.sin(paso) * 30;
      const rebote = Math.abs(Math.sin(paso)) * 6;
      const inclinacion = (carrilObj.current - carrilX.current) * 16;
      cuerpo.current?.setAttribute('transform', `translate(0 ${(-rebote).toFixed(1)}) rotate(${inclinacion.toFixed(1)} 0 -40)`);
      sombra.current?.setAttribute('rx', (26 - rebote * 0.8).toFixed(1));
      piernaI.current?.setAttribute('transform', `rotate(${a.toFixed(1)} -7 -38)`);
      piernaD.current?.setAttribute('transform', `rotate(${(-a).toFixed(1)} 7 -38)`);
      brazoI.current?.setAttribute('transform', `rotate(${(-a * 0.9).toFixed(1)} -16 -70)`);
      brazoD.current?.setAttribute('transform', `rotate(${(a * 0.9).toFixed(1)} 16 -70)`);
      if (estela.current) estela.current.style.opacity = t < turboHasta.current ? String(Math.min(1, (turboHasta.current - t) / 600)) : '0';

      const total = recorrido.current * 1.6; // misma velocidad que las rayas
      // Ciudad: edificios que se acercan y se reciclan (identidad estable → color y altura fijos)
      for (const [lado, carrilLado, signo] of [['izq', -1.45, -1], ['der', 3.45, 1]]) {
        edificios.current[lado].forEach((nodo, k) => {
          if (!nodo) return;
          const idx = Math.floor(total * EDIFICIOS) + k + 1;
          const zb = idx / EDIFICIOS - total;
          const pb = proyectar(zb, carrilLado);
          const alto = ALTO_EDIF[(idx * 7 + (signo > 0 ? 3 : 0)) % ALTO_EDIF.length];
          nodo.setAttribute('transform', `translate(${pb.x.toFixed(1)} ${pb.y.toFixed(1)}) scale(${pb.escala.toFixed(3)})`);
          // Forma y color solo cambian al reciclar el edificio (no en cada cuadro).
          if (nodo.dataset.idx !== String(idx)) {
            nodo.dataset.idx = String(idx);
            const [fachada, ventanas, techo] = nodo.children;
            fachada.setAttribute('y', String(-alto));
            fachada.setAttribute('height', String(alto));
            fachada.setAttribute('fill', COLOR_EDIF[(idx + (signo > 0 ? 2 : 0)) % COLOR_EDIF.length]);
            ventanas.setAttribute('d', `M-18 ${5 - alto}V-6M0 ${5 - alto}V-6M18 ${5 - alto}V-6`);
            techo.setAttribute('y', String(-alto - 8));
          }
          const op = Math.min(1, (1 - zb) * 3);
          const opTxt = op >= 1 ? '1' : op.toFixed(2);
          if (nodo.style.opacity !== opTxt) nodo.style.opacity = opTxt;
        });
      }
      // Baldosas de la pista
      if (baldosas.current) {
        const desfase = total % 0.125;
        let d = '';
        for (let k = 0; k < 9; k++) {
          const zt = k * 0.125 - desfase;
          if (zt < 0 || zt > 1) continue;
          const i0 = proyectar(zt, -0.5);
          const i1 = proyectar(zt, 2.5);
          d += `M${i0.x.toFixed(1)} ${i0.y.toFixed(1)}L${i1.x.toFixed(1)} ${i1.y.toFixed(1)}`;
        }
        baldosas.current.setAttribute('d', d);
      }
      // Rayas entre carriles (sensación de velocidad)
      if (rayas.current) {
        const desfase = total % 0.125;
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
      // Monedas: llegan antes que los portales; se recogen pasando por su carril
      nodosMoneda.current.forEach((nodo, k) => {
        if (!nodo) return;
        const zm = z.current - ADELANTO_MONEDAS + k * SEP_MONEDA;
        const viva = monedaViva.current[k] && estadoRef.current !== 'pausa';
        if (viva && zm <= 0.02 && carrilObj.current === carrilMonedas.current && Math.abs(carrilX.current - carrilMonedas.current) < 0.5) {
          monedaViva.current[k] = false;
          monedasPend.current += 1;
          if (chipMonedas.current) chipMonedas.current.textContent = String(Number(chipMonedas.current.textContent || 0) + 1);
          sonar('moneda');
        }
        if (!viva || zm < 0 || zm > 1) {
          nodo.style.opacity = '0';
          return;
        }
        const pm = proyectar(zm, carrilMonedas.current);
        const giro = Math.abs(Math.cos(t / 180 + k)).toFixed(2);
        nodo.setAttribute('transform', `translate(${pm.x.toFixed(1)} ${(pm.y - 34 * pm.escala).toFixed(1)}) scale(${(pm.escala * giro).toFixed(3)} ${pm.escala.toFixed(3)})`);
        nodo.style.opacity = '1';
      });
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
        const xc = proyectar(0, carrilObj.current).x;
        if (Math.abs(p.x - xc) > 30) cambiarCarril(p.x < xc ? -1 : 1);
        return memo;
      }
      if (memo.usado) return memo;
      // Desplazamiento real desde el punto de contacto (movement de use-gesture descuenta el umbral de toque)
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
    setMonedas(0);
    monedasPend.current = 0;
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
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos, monedas, metros: Math.round(recorrido.current * 40) } })}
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
        <span className="chip bg-amber-100 text-amber-800 tabular-nums" aria-label={`${monedas} monedas`}>
          <Coins className="size-4" aria-hidden="true" /> <span ref={chipMonedas} />
        </span>
        <span className="chip bg-sky-100 text-sky-800">
          {tactil ? <Hand className="size-4" aria-hidden="true" /> : <Keyboard className="size-4" aria-hidden="true" />}
          {tactil ? 'Desliza ← → para cambiar de carril' : 'Flechas ← → o A / D · o desliza'}
        </span>
      </div>

      <div className="escenario relative [--ratio:0.75] [--reservado:19rem]">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none rounded-3xl shadow-inner ring-4 ring-violet-900/20 select-none"
          role="img"
          aria-label={`Pista de 3 carriles. Portales: ${items.map((it, k) => `${NOMBRE_CARRIL[k]}: ${it.tipo === 'valla' ? 'valla' : ronda.opciones[it.indice]}`).join('; ')}.`}
          {...bindGesto()}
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
          {/* Ciudad (los más lejanos primero) */}
          {['izq', 'der'].map((lado) =>
            Array.from({ length: EDIFICIOS }, (_, n) => EDIFICIOS - 1 - n).map((k) => (
              <g key={`${lado}-${k}`} ref={(nodo) => (edificios.current[lado][k] = nodo)} style={{ opacity: 0 }} aria-hidden="true">
                <rect x="-34" y="-150" width="68" height="150" rx="4" fill="#60a5fa" stroke="#0f172a" strokeOpacity=".25" strokeWidth="2" />
                <path d="M-18 -145V-6M0 -145V-6M18 -145V-6" stroke="#fef9c3" strokeOpacity=".85" strokeWidth="8" strokeDasharray="10 10" fill="none" />
                <rect x="-38" y="-158" width="76" height="10" rx="3" fill="#334155" />
              </g>
            )),
          )}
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
          <path ref={baldosas} stroke="#ffffff" strokeOpacity=".14" strokeWidth="3" fill="none" />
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
                    <TextoSvg lineas={['🚧']} tam={26} cy={-75} peso={400} />
                  </g>
                ) : (
                  <g>
                    <ellipse cx="0" cy="0" rx="48" ry="9" fill="#000" opacity=".18" />
                    <path d={`M${-PORTAL.w / 2} 0 V${-PORTAL.h + 40} A${PORTAL.w / 2} 40 0 0 1 ${PORTAL.w / 2} ${-PORTAL.h + 40} V0`} fill="url(#cc-portal)" stroke={COLORES[k]} strokeWidth="9" />
                    <path d={`M${-PORTAL.w / 2 + 9} -4 V${-PORTAL.h + 42} A${PORTAL.w / 2 - 9} 33 0 0 1 ${PORTAL.w / 2 - 9} ${-PORTAL.h + 42} V-4`} fill="none" stroke="#ffffff" strokeOpacity=".7" strokeWidth="2" strokeDasharray="6 6" />
                    <rect x="-42" y={-PORTAL.h / 2 - 30} width="84" height="58" rx="10" fill="#ffffff" stroke={COLORES[k]} strokeWidth="3" />
                    <TextoSvg lineas={aj.lineas} tam={aj.tam} inter={inter} cy={-PORTAL.h / 2 - 1} fill="#0f172a" />
                  </g>
                )}
              </g>
            );
          })}

          {/* Monedas */}
          {Array.from({ length: MONEDAS }, (_, k) => MONEDAS - 1 - k).map((k) => (
            <g key={`m-${k}`} ref={(nodo) => (nodosMoneda.current[k] = nodo)} style={{ opacity: 0 }} aria-hidden="true">
              <circle r="15" fill="#facc15" stroke="#b45309" strokeWidth="3" />
              <circle r="9" fill="none" stroke="#fde68a" strokeWidth="2.5" />
              <path d="M-2 -6 h4 v12 h-4 z" fill="#b45309" />
            </g>
          ))}

          {/* Líneas de velocidad (turbo) */}
          {turbo > 0 && (
            <g key={`turbo-${turbo}`} className="cc-turbo" aria-hidden="true">
              {[30, 80, 280, 330, 60, 300].map((x, n) => (
                <line key={n} x1={x} y1={200 + n * 30} x2={x + (x < 180 ? -26 : 26)} y2={250 + n * 30} stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
              ))}
            </g>
          )}

          {/* Corredor (visto de espaldas): sudadera con capucha, gorra, mochila y zapatillas */}
          <g ref={corredor} transform={`translate(${W / 2} ${PISO})`}>
            <ellipse ref={sombra} cx="0" cy="3" rx="26" ry="7" fill="#000" opacity=".28" />
            {/* Estela del turbo */}
            <g ref={estela} style={{ opacity: 0 }} aria-hidden="true">
              <path d="M-20 -20 L-34 40 M0 -10 L0 50 M20 -20 L34 40" stroke="#fde047" strokeWidth="7" strokeLinecap="round" opacity=".8" />
              <ellipse cx="0" cy="-50" rx="34" ry="52" fill="#fde047" opacity=".25" />
            </g>
            <g key={`t-${tropiezo}`} className={tropiezo ? 'cc-tropiezo' : undefined}>
              <g transform="scale(1.15)">
              <g ref={cuerpo}>
                {/* Piernas con pantalón y zapatillas */}
                <g ref={piernaI}>
                  <rect x="-13" y="-40" width="11" height="34" rx="5.5" fill="#1d4ed8" />
                  <path d="M-16 -9 h15 a4 4 0 0 1 4 4 v3 h-21 v-3 a4 4 0 0 1 2 -4 z" fill="#f43f5e" />
                  <rect x="-17" y="-2" width="21" height="4" rx="2" fill="#ffffff" />
                </g>
                <g ref={piernaD}>
                  <rect x="2" y="-40" width="11" height="34" rx="5.5" fill="#1d4ed8" />
                  <path d="M1 -9 h15 a4 4 0 0 1 2 4 v3 h-21 v-3 a4 4 0 0 1 4 -4 z" fill="#f43f5e" />
                  <rect x="-4" y="-2" width="21" height="4" rx="2" fill="#ffffff" />
                </g>
                {/* Brazos (mangas de la sudadera y manos) */}
                <g ref={brazoI}>
                  <rect x="-25" y="-74" width="11" height="28" rx="5.5" fill="#f97316" />
                  <circle cx="-19.5" cy="-45" r="5" fill="#c68642" />
                </g>
                <g ref={brazoD}>
                  <rect x="14" y="-74" width="11" height="28" rx="5.5" fill="#f97316" />
                  <circle cx="19.5" cy="-45" r="5" fill="#c68642" />
                </g>
                {/* Torso: sudadera naranja con franja */}
                <path d="M-18 -78 Q0 -84 18 -78 L17 -38 Q0 -33 -17 -38 Z" fill="#fb923c" />
                <rect x="-17" y="-46" width="34" height="7" rx="3.5" fill="#ea580c" />
                {/* Mochila */}
                <rect x="-12" y="-74" width="24" height="28" rx="8" fill="#0d9488" stroke="#115e59" strokeWidth="2" />
                <rect x="-8" y="-60" width="16" height="9" rx="3" fill="#14b8a6" />
                <path d="M-12 -72 L-15 -50 M12 -72 L15 -50" stroke="#115e59" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="6" cy="-68" r="2.5" fill="#fde047" />
                {/* Capucha caída */}
                <path d="M-14 -80 Q0 -70 14 -80 Q10 -86 0 -86 Q-10 -86 -14 -80 Z" fill="#ea580c" />
                {/* Cabeza vista desde atrás: pelo, orejas y gorra hacia atrás */}
                <circle cx="-15" cy="-95" r="4" fill="#c68642" />
                <circle cx="15" cy="-95" r="4" fill="#c68642" />
                <rect x="-5" y="-86" width="10" height="8" rx="3" fill="#b07338" />
                <circle cx="0" cy="-96" r="15" fill="#c68642" />
                <path d="M-15 -96 A15 15 0 0 1 15 -96 L14 -90 Q8 -86 0 -87 Q-8 -86 -14 -90 Z" fill="#3f2a1d" />
                <path d="M-15 -100 A15 15 0 0 1 15 -100 Z" fill="#7c3aed" />
                <rect x="-6" y="-102" width="12" height="9" rx="3" fill="#a78bfa" />
                <path d="M-9 -100 Q0 -92 9 -100 L8 -96 Q0 -89 -8 -96 Z" fill="#5b21b6" />
              </g>
              </g>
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
