import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { CarFront, Coins, Flame, Gauge, Hand, Keyboard } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { CARRILES, ESCENA_RUNNER, VEL_BASE, VEL_MAX, VEL_MIN, direccionDeslizamiento, moverCarril, nuevaVelocidad, proyectar, puntosPortal } from '../../dominio/juegos/runner.js';
import { carrilMonedas, distanciaParaRepetir, normalizarRondas, pasadaQuitaVida, planificarOla, resolverFila, trazarOla } from '../../dominio/juegos/kartLogica.js';
import TextoSvg from './TextoSvg.jsx';

// Kart de respuestas
// Un kart avanza solo por una pista de carreras de 3 carriles. Por la pista vienen cápsulas brillantes
// con las respuestas: cambia de carril (gira el volante, desliza, toca a un lado o flechas / A-D) para
// RECOGER la correcta y esquivar las incorrectas. Con 4 opciones la ola trae dos filas.
// - Correcta: ¡turbo!, puntos, explicación y siguiente pregunta.
// - Incorrecta: derrape, una vida menos y se repite la ronda (carriles mezclados).
// - Si la fila con la correcta pasa sin recoger nada (o chocas el cono): vuelve a venir la misma fila.
//   La 1.ª vez en la ronda no quita vida; desde la 2.ª sí (ver pasadaQuitaVida en kartLogica.js).
//
// { tipo: "kart", titulo?, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const { ancho: W, alto: H, horizonte: HZ, piso: PISO } = ESCENA_RUNNER;
const COLORES = ['#db2777', '#2563eb', '#059669'];
const NOMBRE_CARRIL = ['izquierdo', 'del medio', 'derecho'];
const ESPERA_LECTURA = 1200; // ms con todo quieto al empezar cada ronda («¡Prepárate!»)
const LADO = 6; // objetos decorativos por lado (se reciclan al pasar)
const CAPSULA = { w: 106, h: 70, alto: 46 }; // alto = cuánto flota sobre la pista

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
const reduceMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Cuadrilátero de pista entre dos profundidades y dos «carriles» (fraccionarios). */
function quad(z0, z1, c0, c1) {
  const a = proyectar(z0, c0);
  const b = proyectar(z0, c1);
  const c = proyectar(z1, c1);
  const d = proyectar(z1, c0);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}L${c.x.toFixed(1)} ${c.y.toFixed(1)}L${d.x.toFixed(1)} ${d.y.toFixed(1)}Z`;
}

const GIRO_CARRIL = 60; // ángulo del volante en cada carril: −60° izquierdo, 0° medio, +60° derecho
const GIRO_MAX = 80; // el volante no gira más que esto (se ve al tope)
const CORTE = GIRO_CARRIL / 2; // pasado este ángulo desde el centro, el kart va al carril de ese lado
const ETIQUETA_CARRIL = ['Izquierda', 'Medio', 'Derecha'];

/** Carril (0, 1, 2) que corresponde a un ángulo del volante. */
const carrilDeAngulo = (a) => (a <= -CORTE ? 0 : a >= CORTE ? 2 : 1);

/** Ángulo (grados) del punto respecto al centro del elemento; 0 = arriba, positivo = a la derecha. */
function anguloDe(el, x, y) {
  const r = el.getBoundingClientRect();
  return (Math.atan2(x - (r.left + r.width / 2), -(y - (r.top + r.height / 2))) * 180) / Math.PI;
}

/**
 * Volante táctil, como uno de verdad: la posición del volante ES el carril (−60° izquierdo, 0° medio, +60° derecho).
 * Se gira arrastrando con el dedo o el mouse y, al soltar, queda fijo en el carril más cercano (no vuelve solo al
 * centro: para volver al medio se endereza el volante). Un toque a un lado mueve un carril hacia ese lado.
 * Con flechas / A-D o deslizando sobre la pista, el volante gira solo hasta el carril nuevo.
 * Debajo, tres etiquetas (Izquierda · Medio · Derecha) muestran el carril actual y también se pueden tocar.
 */
function Volante({ onGirar, desactivado, carril }) {
  const caja = useRef(null);
  const giro = useRef(null); // { id, previo, angulo, carril, movido }
  const [angulo, setAngulo] = useState(null); // null = sigue al carril
  const reposo = (carril - 1) * GIRO_CARRIL;
  const visto = angulo ?? reposo;

  /** Lleva el kart del carril `desde` al `hasta` (de a un paso: onGirar es relativo). */
  const irA = (desde, hasta) => {
    for (let c = desde; c !== hasta; c += Math.sign(hasta - desde)) onGirar(Math.sign(hasta - desde));
  };

  const abajo = (e) => {
    if (desactivado) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    giro.current = { id: e.pointerId, previo: anguloDe(caja.current, e.clientX, e.clientY), angulo: reposo, carril, movido: 0 };
    setAngulo(reposo);
  };
  const mover = (e) => {
    const g = giro.current;
    if (!g || g.id !== e.pointerId) return;
    const a = anguloDe(caja.current, e.clientX, e.clientY);
    let d = a - g.previo;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    g.previo = a;
    g.movido += Math.abs(d);
    g.angulo = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, g.angulo + d));
    const destino = carrilDeAngulo(g.angulo);
    if (destino !== g.carril) {
      irA(g.carril, destino);
      g.carril = destino;
    }
    setAngulo(g.angulo);
  };
  const arriba = (e) => {
    const g = giro.current;
    if (!g || g.id !== e.pointerId) return;
    giro.current = null;
    if (e.type !== 'pointercancel' && g.movido < 6) {
      // Toque: un carril hacia el lado tocado
      const r = caja.current.getBoundingClientRect();
      const dir = e.clientX < r.left + r.width / 2 ? -1 : 1;
      onGirar(dir);
    }
    setAngulo(null); // queda en el ángulo del carril (se acomoda con animación)
  };

  return (
    <div className="krt-volante mx-auto mt-2 flex flex-col items-center gap-1.5">
      <div
        ref={caja}
        className={`krt-volante-caja relative aspect-square touch-none select-none ${desactivado ? 'opacity-60' : 'cursor-grab active:cursor-grabbing'}`}
        onPointerDown={abajo}
        onPointerMove={mover}
        onPointerUp={arriba}
        onPointerCancel={arriba}
        aria-hidden="true"
        title="Gira el volante: a la izquierda, al medio o a la derecha"
      >
        <svg
          viewBox="0 0 100 100"
          className="block size-full drop-shadow-[0_4px_0_rgba(15,23,42,0.35)]"
          style={{ transform: `rotate(${visto}deg)`, transition: angulo !== null ? 'none' : 'transform 0.3s cubic-bezier(.34,1.4,.64,1)' }}
        >
          <defs>
            <radialGradient id="krt-aro" cx="50%" cy="40%" r="60%">
              <stop offset="0" stopColor="#475569" />
              <stop offset="1" stopColor="#0f172a" />
            </radialGradient>
            <radialGradient id="krt-centro" cx="45%" cy="35%" r="70%">
              <stop offset="0" stopColor="#2dd4bf" />
              <stop offset="1" stopColor="#0f766e" />
            </radialGradient>
          </defs>
          {/* Aro con agarres */}
          <circle cx="50" cy="50" r="42" fill="none" stroke="url(#krt-aro)" strokeWidth="11" />
          <circle cx="50" cy="50" r="47.2" fill="none" stroke="#94a3b8" strokeOpacity=".35" strokeWidth="1" />
          {[-120, -60, 60, 120].map((g) => (
            <rect key={g} x="46" y="3.5" width="8" height="11" rx="3" fill="#1e293b" transform={`rotate(${g} 50 50)`} />
          ))}
          {/* Marca de arriba (para ver el giro) */}
          <rect x="45" y="3" width="10" height="12" rx="3" fill="#f59e0b" />
          {/* Rayos */}
          <path d="M14 54 L38 50 L38 58 L16 62 Z" fill="#334155" />
          <path d="M86 54 L62 50 L62 58 L84 62 Z" fill="#334155" />
          <path d="M45 62 L55 62 L57 88 L43 88 Z" fill="#334155" />
          {/* Centro */}
          <circle cx="50" cy="54" r="15" fill="url(#krt-centro)" stroke="#134e4a" strokeWidth="2" />
          <circle cx="50" cy="54" r="7" fill="#ffffff" fillOpacity=".9" />
          <circle cx="50" cy="54" r="3.2" fill="#0d9488" />
          <ellipse cx="45" cy="47" rx="6" ry="3" fill="#ffffff" fillOpacity=".35" />
        </svg>
      </div>
      {/* Carril actual: se ve cuál está elegido y cada uno se puede tocar */}
      <div className="flex gap-1 rounded-full bg-slate-100 p-1" role="radiogroup" aria-label="Carril">
        {ETIQUETA_CARRIL.map((t, c) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={carril === c}
            disabled={desactivado}
            onClick={() => irA(carril, c)}
            className={`krt-carril rounded-full px-3 py-1 text-xs font-black transition sm:text-sm ${carril === c ? 'bg-[#0d9488] text-[#ffffff] shadow' : 'text-suave hover:text-tinta'}`}
          >
            {c === 0 && '← '}
            {t}
            {c === 2 && ' →'}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function KartRespuestas({ actividad, onComplete }) {
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('listo'); // listo | correr | pausa
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [pasadas, setPasadas] = useState(0);
  const [monedas, setMonedas] = useState(0);
  // Monedas recogidas en la ola actual: se cuentan en refs y se pasan a React al resolver la fila
  const monedasPend = useRef(0);
  const chipMonedas = useRef(null);
  useEffect(() => {
    if (chipMonedas.current) chipMonedas.current.textContent = String(monedas + monedasPend.current);
  });
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto, extra? }
  const [confeti, setConfeti] = useState(0);
  const [carril, setCarril] = useState(1);
  const [ola, setOla] = useState([]); // filas de 3 casillas
  const [filaActual, setFilaActual] = useState(0);
  const [turbo, setTurbo] = useState(0);
  const [sacudida, setSacudida] = useState(null); // { tipo: 'derrape' | 'golpe', n }
  const [ganado, setGanado] = useState(null); // { n, k } para el «+puntos» flotante
  const [velVista, setVelVista] = useState(VEL_BASE);
  const [partida, setPartida] = useState(0);
  const tactil = useMemo(esTactil, []);
  // Celulares (táctiles y de pantalla chica): sin volante, se juega tocando o deslizando sobre la pista y la pista
  // ocupa todo el alto libre. En PC (y tablets grandes) sí va el volante.
  const sinVolante = useMemo(() => tactil && !!window.matchMedia?.('(max-width: 1023px), (max-height: 520px)').matches, [tactil]);
  const vertical = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches, []);
  const quieto = useMemo(reduceMovimiento, []);

  const ronda = rondas[i];

  // Simulación en refs (60 fps sin re-renderizar React)
  const dist = useRef(0); // avance dentro de la ola
  const vel = useRef(VEL_BASE);
  const carrilObj = useRef(1);
  const carrilX = useRef(1);
  const recorrido = useRef(0); // avance total (decorado)
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const olaRef = useRef([]);
  const filasS = useRef([]);
  const filaRef = useRef(0);
  const monedasS = useRef([]);
  const monedaViva = useRef([]);
  const carrilMon = useRef(0);
  const pasadasRonda = useRef(0);
  const metaPos = useRef(0.32); // posición de la pancarta (en unidades de decorado); null = oculta
  const turboHasta = useRef(0);
  const nodosFila = useRef([[], []]);
  const nodosMoneda = useRef([]);
  const lados = useRef({ izq: [], der: [] });
  const kart = useRef(null);
  const chasis = useRef(null);
  const sombra = useRef(null);
  const llamas = useRef(null);
  const trama = useRef(null);
  const bordillos = useRef(null);
  const rayas = useRef(null);
  const meta = useRef(null);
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

  const arrancarTras = () => {
    setEstado('listo');
    estadoRef.current = 'listo';
    esperar(() => {
      setEstado('correr');
      estadoRef.current = 'correr';
    }, ESPERA_LECTURA);
  };

  /** Nueva ola para la ronda `indice` (también al repetir tras un error: carriles mezclados, sin monedas). */
  const prepararRonda = (indice, { nueva = true } = {}) => {
    const r = rondas[indice];
    if (!r) return;
    const filas = planificarOla(r.opciones.length, r.correcta);
    const tr = trazarOla(filas.length, { conMonedas: nueva });
    olaRef.current = filas;
    setOla(filas);
    filasS.current = tr.filas;
    monedasS.current = tr.monedas;
    monedaViva.current = tr.monedas.map(() => true);
    carrilMon.current = carrilMonedas(carrilObj.current);
    // Sin monedas, la primera fila asoma ya por el horizonte
    dist.current = nueva ? 0 : distanciaParaRepetir(tr.filas[0]);
    filaRef.current = 0;
    setFilaActual(0);
    if (nueva) pasadasRonda.current = 0;
    arrancarTras();
  };

  const cambiarCarril = (dir) => {
    if (fase !== 'juego' || estadoRef.current === 'pausa') return;
    const nuevo = moverCarril(carrilObj.current, dir);
    if (nuevo === carrilObj.current) return;
    carrilObj.current = nuevo;
    setCarril(nuevo);
    sonar('paso');
  };

  /** El kart cruzó una fila que decide la ronda. */
  const resolver = useRef(() => {});
  resolver.current = (resultado, fila) => {
    if (monedasPend.current) {
      const n = monedasPend.current;
      monedasPend.current = 0;
      setMonedas((m) => m + n);
      setPuntos((p) => p + n * 10);
    }
    setEstado('pausa');
    estadoRef.current = 'pausa';
    if (resultado === 'acierto') {
      const nuevaRacha = racha + 1;
      vel.current = nuevaVelocidad(vel.current, true);
      const pts = puntosPortal({ vel: vel.current, racha: nuevaRacha });
      setVelVista(vel.current);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + pts);
      setAciertos((a) => a + 1);
      setTurbo((t) => t + 1);
      setGanado({ n: pts, k: Date.now() });
      turboHasta.current = performance.now() + 1500;
      setConfeti((c) => c + 1);
      sonar('moneda');
      esperar(() => sonar('correcto'), 120);
      vibrar([40, 30, 80]);
      const ultima = i + 1 >= rondas.length;
      if (ultima) metaPos.current = recorrido.current * 2.1 + 1.1; // ¡la meta se acerca!
      setAviso({ tipo: 'ok', texto: `¡Correcto!${nuevaRacha > 1 ? ` · ${nuevaRacha} seguidos` : ''}`, extra: ronda.explicacion });
      esperar(
        () => {
          setAviso(null);
          setGanado(null);
          if (ultima) setFase('fin');
          else {
            setI(i + 1);
            prepararRonda(i + 1);
          }
        },
        1800 + (ronda.explicacion ? 1300 : 0),
      );
      return;
    }

    if (resultado === 'error') {
      vel.current = nuevaVelocidad(vel.current, false);
      setVelVista(vel.current);
      setRacha(0);
      setFallos((f) => f + 1);
      setSacudida((s) => ({ tipo: 'derrape', n: (s?.n || 0) + 1 }));
      sonar('incorrecto');
      esperar(() => sonar('choque'), 150);
      vibrar([100, 50, 100]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : '¡Casi! Derrapaste, ¡prueba otra vez! 💪' });
      esperar(() => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        prepararRonda(i, { nueva: false });
      }, 1700);
      return;
    }

    // 'pasada' o 'cono': la fila con la correcta se fue sin recoger nada
    pasadasRonda.current += 1;
    const quita = pasadaQuitaVida(pasadasRonda.current);
    setPasadas((p) => p + 1);
    if (resultado === 'cono') {
      setSacudida((s) => ({ tipo: 'golpe', n: (s?.n || 0) + 1 }));
      sonar('choque');
      vibrar(60);
    } else sonar(quita ? 'incorrecto' : 'click');
    const v = quita ? vidas - 1 : vidas;
    if (quita) {
      setVidas(v);
      setRacha(0);
    }
    const inicio = resultado === 'cono' ? '¡Pum, un cono!' : '¡Se te pasó!';
    setAviso({
      tipo: quita ? 'mal' : 'info',
      texto: v <= 0 ? '¡Se acabaron las vidas!' : `${inicio} ${quita ? 'Pierdes una vida. ' : ''}Ahí viene otra vez: recoge la correcta.`,
    });
    esperar(() => {
      if (v <= 0) return setFase('fin');
      setAviso(null);
      // La misma fila vuelve a salir desde el horizonte (las filas ya esquivadas no se repiten)
      const k = olaRef.current.indexOf(fila);
      filaRef.current = Math.max(0, k);
      setFilaActual(filaRef.current);
      dist.current = distanciaParaRepetir(filasS.current[filaRef.current]);
      monedaViva.current = monedaViva.current.map(() => false);
      arrancarTras();
    }, 1700);
  };

  // ---------- Bucle de animación ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.033, (t - anterior) / 1000);
      anterior = t;
      const est = estadoRef.current;
      const enTurbo = t < turboHasta.current;
      const mult = enTurbo ? 2.6 : est === 'correr' ? 1 : est === 'listo' ? 0.25 : 0.4;
      recorrido.current += vel.current * dt * mult;

      // Ola: avanza y resuelve las filas al llegar al kart
      if (est === 'correr') {
        dist.current += vel.current * dt;
        const r = filaRef.current;
        const fila = olaRef.current[r];
        if (fila && filasS.current[r] - dist.current <= 0) {
          const res = resolverFila(fila, carrilObj.current, ronda.correcta);
          if (res === 'sigue') {
            filaRef.current = r + 1;
            setFilaActual(r + 1);
            sonar('luz');
          } else resolver.current(res, fila);
        }
      }

      // Cápsulas (oculta lo ya pasado y todo durante la pausa)
      const visibles = estadoRef.current !== 'pausa';
      nodosFila.current.forEach((fila, r) =>
        fila.forEach((nodo, k) => {
          if (!nodo) return;
          const zf = (filasS.current[r] ?? 9) - dist.current;
          if (!visibles || r < filaRef.current || zf > 1.02 || zf < -0.05) {
            nodo.style.opacity = '0';
            return;
          }
          const p = proyectar(Math.max(0, zf), k);
          const flota = quieto ? 0 : Math.sin(t / 260 + k * 1.7 + r) * 4 * p.escala;
          nodo.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y + flota).toFixed(1)}) scale(${p.escala.toFixed(3)})`);
          nodo.style.opacity = String(Math.min(1, 0.25 + (1 - zf) * 2));
        }),
      );

      // Kart: cambia de carril con suavidad y se inclina al girar
      carrilX.current += (carrilObj.current - carrilX.current) * Math.min(1, dt * 12);
      const pk = proyectar(0, carrilX.current);
      kart.current?.setAttribute('transform', `translate(${pk.x.toFixed(1)} ${PISO})`);
      const giro = (carrilObj.current - carrilX.current) * 14;
      const vibra = quieto ? 0 : Math.sin(t / 45) * (enTurbo ? 1.4 : 0.6);
      chasis.current?.setAttribute('transform', `translate(0 ${vibra.toFixed(2)}) rotate(${giro.toFixed(1)} 0 -20)`);
      sombra.current?.setAttribute('cx', (giro * -0.6).toFixed(1));
      // Ruedas: la banda de rodadura se desplaza (parecen girar)
      trama.current?.setAttribute('patternTransform', `translate(0 ${((recorrido.current * 260) % 8).toFixed(2)})`);
      if (llamas.current) llamas.current.style.opacity = enTurbo ? String(Math.min(1, (turboHasta.current - t) / 500)) : '0';

      const total = recorrido.current * 2.1;
      // Decorado a los lados: árboles, banderas y gradas que se reciclan (identidad estable por índice)
      for (const [lado, carrilLado, desf] of [['izq', -1.55, 0], ['der', 3.55, 1]]) {
        lados.current[lado].forEach((nodo, k) => {
          if (!nodo) return;
          const idx = Math.floor(total * LADO) + k + 1;
          const zb = idx / LADO - total;
          const pb = proyectar(zb, carrilLado);
          nodo.setAttribute('transform', `translate(${pb.x.toFixed(1)} ${pb.y.toFixed(1)}) scale(${pb.escala.toFixed(3)})`);
          const tipo = (idx + desf) % 3;
          if (nodo.dataset.tipo !== String(tipo)) {
            nodo.dataset.tipo = String(tipo);
            for (let n = 0; n < 3; n++) nodo.children[n].style.display = n === tipo ? '' : 'none';
          }
          nodo.style.opacity = String(Math.min(1, (1 - zb) * 3));
        });
      }
      // Bordillos rojos (sobre la franja blanca) y rayas entre carriles
      if (bordillos.current) {
        const desfase = total % 0.2;
        let d = '';
        for (let k = 0; k < 7; k++) {
          const z0 = k * 0.2 - desfase;
          const z1 = z0 + 0.1;
          if (z1 < 0 || z0 > 1) continue;
          const a = Math.max(-0.2, z0);
          const b = Math.min(1, z1);
          d += quad(a, b, -0.72, -0.5) + quad(a, b, 2.5, 2.72);
        }
        bordillos.current.setAttribute('d', d);
      }
      if (rayas.current) {
        const desfase = total % 0.125;
        let d = '';
        for (const c of [0.5, 1.5]) {
          for (let k = 0; k < 9; k++) {
            const z0 = k * 0.125 - desfase;
            const z1 = z0 + 0.06;
            if (z1 < 0 || z0 > 1) continue;
            const a0 = proyectar(Math.max(0, z0), c);
            const a1 = proyectar(Math.min(1, z1), c);
            d += `M${a0.x.toFixed(1)} ${a0.y.toFixed(1)}L${a1.x.toFixed(1)} ${a1.y.toFixed(1)}`;
          }
        }
        rayas.current.setAttribute('d', d);
      }
      // Pancarta de salida / meta
      if (meta.current) {
        const zm = metaPos.current == null ? -1 : metaPos.current - total;
        if (zm < -0.02 || zm > 1) meta.current.style.opacity = '0';
        else {
          const pm = proyectar(zm, 1);
          meta.current.setAttribute('transform', `translate(${pm.x.toFixed(1)} ${pm.y.toFixed(1)}) scale(${pm.escala.toFixed(3)})`);
          meta.current.style.opacity = '1';
        }
      }
      // Monedas: llegan antes que las cápsulas; se recogen pasando por su carril
      nodosMoneda.current.forEach((nodo, k) => {
        if (!nodo) return;
        const zm = (monedasS.current[k] ?? 9) - dist.current;
        const viva = monedaViva.current[k] && estadoRef.current !== 'pausa';
        if (viva && zm <= 0.02 && carrilObj.current === carrilMon.current && Math.abs(carrilX.current - carrilMon.current) < 0.5) {
          monedaViva.current[k] = false;
          monedasPend.current += 1;
          if (chipMonedas.current) chipMonedas.current.textContent = String(Number(chipMonedas.current.textContent || 0) + 1);
          sonar('moneda');
        }
        if (!viva || zm < 0 || zm > 1) {
          nodo.style.opacity = '0';
          return;
        }
        const pm = proyectar(zm, carrilMon.current);
        const vuelta = quieto ? 1 : Math.abs(Math.cos(t / 180 + k));
        nodo.setAttribute('transform', `translate(${pm.x.toFixed(1)} ${(pm.y - 30 * pm.escala).toFixed(1)}) scale(${(pm.escala * Math.max(0.15, vuelta)).toFixed(3)} ${pm.escala.toFixed(3)})`);
        nodo.style.opacity = '1';
      });
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
    // `ronda` cambia con `i`: el bucle se reinicia con la ronda nueva
  }, [fase, i]);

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
        // Toque simple: hacia el lado tocado respecto al kart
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
    metaPos.current = 0.32; // pancarta de salida justo delante
    turboHasta.current = 0;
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
    setPasadas(0);
    setMonedas(0);
    monedasPend.current = 0;
    setAviso(null);
    setGanado(null);
    setPartida((n) => n + 1);
    empezar();
  };

  // Partes fijas de la escena memorizadas: cambiar de carril, sumar puntos o mostrar avisos
  // no vuelve a dibujar cientos de nodos SVG (eso causaba tirones en celulares).
  // Capa fija (cielo, gradas, césped y asfalto): va en su propio SVG debajo y no se redibuja en cada cuadro.
  const fondoFijo = useMemo(
    () => (
      <>
          <defs>
            <linearGradient id={`${uid}-cielo`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#60a5fa" className="krt-cielo-a" />
              <stop offset="1" stopColor="#dbeafe" className="krt-cielo-b" />
            </linearGradient>
            <linearGradient id={`${uid}-asfalto`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#94a3b8" />
              <stop offset="1" stopColor="#475569" />
            </linearGradient>
            <radialGradient id={`${uid}-brillo`} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#ffffff" stopOpacity=".9" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            <pattern id={`${uid}-publico`} width="12" height="10" patternUnits="userSpaceOnUse">
              <circle cx="3" cy="4" r="2.6" fill="#f472b6" />
              <circle cx="9" cy="7" r="2.6" fill="#facc15" />
            </pattern>
            <pattern id={`${uid}-cuadros`} width="24" height="24" patternUnits="userSpaceOnUse">
              <rect width="24" height="24" fill="#ffffff" />
              <rect width="12" height="12" fill="#0f172a" />
              <rect x="12" y="12" width="12" height="12" fill="#0f172a" />
            </pattern>
          </defs>

          {/* Cielo, nubes y gradas al fondo */}
          <rect width={W} height={HZ + 2} fill={`url(#${uid}-cielo)`} />
          <g fill="#ffffff" opacity=".85" aria-hidden="true">
            <ellipse cx="70" cy="40" rx="30" ry="10" />
            <ellipse cx="90" cy="34" rx="20" ry="10" />
            <ellipse cx="270" cy="56" rx="34" ry="9" />
          </g>
          <g aria-hidden="true">
            <rect x="0" y={HZ - 34} width={W} height="34" fill="#334155" />
            <rect x="0" y={HZ - 30} width={W} height="26" fill={`url(#${uid}-publico)`} opacity=".9" />
            <path d={`M-6 ${HZ - 34} L${W + 6} ${HZ - 34} L${W - 6} ${HZ - 44} L6 ${HZ - 44} Z`} fill="#e11d48" />
            {[40, 120, 200, 280].map((x) => (
              <g key={x}>
                <line x1={x} y1={HZ - 44} x2={x} y2={HZ - 62} stroke="#1e293b" strokeWidth="2" />
                <path d={`M${x} ${HZ - 62} l14 4 l-14 4 Z`} fill={x % 80 ? '#facc15' : '#22d3ee'} />
              </g>
            ))}
          </g>
          {/* Césped */}
          <rect y={HZ} width={W} height={H - HZ} fill="#22c55e" />

          {/* Pista: franjas blancas de los bordillos y asfalto (las partes que se mueven van en la capa de arriba) */}
          {(() => {
            const a = proyectar(1, -0.72);
            const b = proyectar(1, 2.72);
            const c = proyectar(-0.2, 2.72);
            const d = proyectar(-0.2, -0.72);
            return <polygon points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`} fill="#ffffff" />;
          })()}
          {(() => {
            const a = proyectar(1, -0.5);
            const b = proyectar(1, 2.5);
            const c = proyectar(-0.2, 2.5);
            const d = proyectar(-0.2, -0.5);
            return <polygon points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`} fill={`url(#${uid}-asfalto)`} />;
          })()}
      </>
    ),
    [uid],
  );
  const fondo = useMemo(
    () => (
      <>
          <defs>
            <pattern ref={trama} id={`${uid}-rueda`} width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#1f2937" />
              <rect y="0" width="8" height="3" fill="#4b5563" />
            </pattern>
          </defs>
          {/* Decorado lateral: árbol, bandera a cuadros, bloque de gradas (los más lejanos primero) */}
          {['izq', 'der'].map((lado) =>
            Array.from({ length: LADO }, (_, n) => LADO - 1 - n).map((k) => (
              <g key={`${lado}-${k}`} ref={(nodo) => (lados.current[lado][k] = nodo)} style={{ opacity: 0 }} aria-hidden="true">
                <g>
                  <rect x="-7" y="-50" width="14" height="50" rx="4" fill="#92400e" />
                  <circle cx="0" cy="-80" r="38" fill="#15803d" />
                  <circle cx="-14" cy="-92" r="16" fill="#22c55e" opacity=".7" />
                </g>
                <g>
                  <rect x="-4" y="-150" width="8" height="150" rx="3" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
                  <rect x={lado === 'izq' ? 4 : -64} y="-150" width="60" height="40" fill={`url(#${uid}-cuadros)`} stroke="#0f172a" strokeWidth="2" />
                </g>
                <g>
                  <path d="M-60 0 V-60 L60 -100 V0 Z" fill="#475569" />
                  <path d="M-54 -6 V-56 L54 -92 V-6 Z" fill={`url(#${uid}-publico)`} />
                  <path d="M-66 -62 L66 -106 L66 -116 L-66 -72 Z" fill="#2563eb" />
                </g>
              </g>
            )),
          )}

          {/* Pista: asfalto, franjas blancas de los bordillos y rayas */}
          <path ref={bordillos} fill="#dc2626" />
          <path ref={rayas} stroke="#ffffff" strokeOpacity=".85" strokeWidth="4" strokeLinecap="round" fill="none" />
      </>
    ),
    [uid],
  );
  const capsulas = useMemo(
    () => (
      <>
          {/* Monedas */}
          {Array.from({ length: 4 }, (_, n) => 3 - n).map((k) => (
            <g key={`m-${k}`} ref={(nodo) => (nodosMoneda.current[k] = nodo)} style={{ opacity: 0 }} aria-hidden="true">
              <circle r="15" fill="#facc15" stroke="#b45309" strokeWidth="3" />
              <circle r="9" fill="none" stroke="#fde68a" strokeWidth="2.5" />
              <path d="M0 -7 L2 -2.2 L7 -2.2 L3 0.9 L4.5 6 L0 3 L-4.5 6 L-3 0.9 L-7 -2.2 L-2 -2.2 Z" fill="#92400e" />
            </g>
          ))}

          {/* Cápsulas de respuesta (las filas lejanas primero) */}
          {[1, 0].map((r) =>
            [0, 1, 2].map((k) => {
              const it = ola[r]?.[k];
              const clave = `${i}-${r}-${k}-${it?.tipo}-${it?.indice}`;
              if (!it || it.tipo === 'libre')
                return <g key={clave} ref={(n) => (nodosFila.current[r][k] = n)} style={{ opacity: 0 }} />;
              if (it.tipo === 'cono')
                return (
                  <g key={clave} ref={(n) => (nodosFila.current[r][k] = n)} style={{ opacity: 0 }} aria-hidden="true">
                    <ellipse cx="0" cy="0" rx="34" ry="8" fill="#000" opacity=".2" />
                    <rect x="-32" y="-8" width="64" height="10" rx="3" fill="#c2410c" />
                    <path d="M-24 -8 L-8 -74 Q0 -80 8 -74 L24 -8 Z" fill="#f97316" />
                    <path d="M-18 -30 L18 -30 L15 -44 L-15 -44 Z M-11 -56 L11 -56 L9 -64 L-9 -64 Z" fill="#ffffff" />
                  </g>
                );
              const texto = ronda?.opciones[it.indice];
              const aj = ajustarEtiqueta(texto, CAPSULA.w - 22, { altoMax: CAPSULA.h - 16, max: 21, min: 10 });
              const inter = aj.tam * 1.12;
              const cy = -CAPSULA.alto - CAPSULA.h / 2;
              return (
                <g key={clave} ref={(n) => (nodosFila.current[r][k] = n)} style={{ opacity: 0 }}>
                  <ellipse cx="0" cy="0" rx="40" ry="8" fill="#000" opacity=".22" />
                  <ellipse cx="0" cy={cy} rx={CAPSULA.w / 2 + 14} ry={CAPSULA.h / 2 + 14} fill={COLORES[k]} opacity=".28" className="krt-aura" />
                  <rect x={-CAPSULA.w / 2} y={cy - CAPSULA.h / 2} width={CAPSULA.w} height={CAPSULA.h} rx={CAPSULA.h / 2} fill="#ffffff" stroke={COLORES[k]} strokeWidth="6" />
                  <ellipse cx={-CAPSULA.w / 4} cy={cy - CAPSULA.h / 2 + 10} rx="20" ry="5" fill={`url(#${uid}-brillo)`} />
                  <path d={`M${CAPSULA.w / 2 - 12} ${cy - CAPSULA.h / 2 - 10} l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 Z`} fill="#facc15" stroke="#ffffff" strokeWidth="1" />
                  <TextoSvg lineas={aj.lineas} tam={aj.tam} inter={inter} cy={cy} fill="#0f172a" />
                </g>
              );
            }),
          )}

      </>
    ),
    [uid, ola, i, ronda],
  );

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={CarFront}
        titulo={actividad.titulo || 'Kart de respuestas'}
        instruccion={actividad.instruccion || 'Maneja tu kart: cambia de carril y recoge la cápsula con la respuesta correcta. ¡Esquiva las demás!'}
        color="#0d9488"
        reglas={['3 vidas', '3 carriles', 'Correcta = ¡turbo!']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Cruzaste la meta!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { puntos, monedas, fallos, pasadas, mejorRacha, vidas: Math.max(0, vidas), terminado: vidas > 0 },
          })
        }
      />
    );

  const pctVel = Math.round(((velVista - VEL_MIN) / (VEL_MAX - VEL_MIN)) * 100);

  return (
    <div className="tarjeta overflow-hidden inf-kart" key={partida}>
      <style>{ESTILOS_INFANTIL}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="inf-cinta mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      {/* Sin adelantar las respuestas: se leen solo en las cápsulas de la pista */}
      {ola.length > 1 && (
        <p className="mb-1 text-center text-xs font-extrabold text-suave">
          Fila {Math.min(filaActual, ola.length - 1) + 1} de {ola.length}
        </p>
      )}

      <div className="mb-2 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        <span className="chip bg-teal-100 text-teal-800" aria-label={`Velocidad ${pctVel} por ciento`}>
          <Gauge className="size-4" aria-hidden="true" /> Velocidad
          <span className="ml-1 inline-block h-2 w-12 overflow-hidden rounded-full bg-teal-200">
            <span className="block h-full rounded-full bg-teal-600 transition-all duration-500" style={{ width: `${Math.max(8, pctVel)}%` }} />
          </span>
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        <span className="chip bg-amber-100 text-amber-800 tabular-nums" aria-label={`${monedas} monedas`}>
          <Coins className="size-4" aria-hidden="true" /> <span ref={chipMonedas} />
        </span>
        <span className="chip bg-sky-100 text-sky-800">
          {tactil ? <Hand className="size-4" aria-hidden="true" /> : <Keyboard className="size-4" aria-hidden="true" />}
          {sinVolante ? 'Toca un lado o desliza' : tactil ? 'Gira el volante' : 'Volante, flechas ← → o A / D'}
        </span>
      </div>

      <div className="escenario relative [--ratio:0.75] [--reservado:24rem]">
        <div className="krt-capas relative h-full w-full">
        {/* Capa fija debajo (no se redibuja en cada cuadro) */}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={vertical ? 'xMidYMid slice' : undefined} className="krt-fijo pointer-events-none absolute inset-0 size-full rounded-3xl will-change-transform" aria-hidden="true">
          {fondoFijo}
        </svg>
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio={vertical ? 'xMidYMid slice' : undefined}
          className={`krt-svg relative block w-full touch-none rounded-3xl shadow-inner ring-4 ring-teal-900/20 select-none ${vertical ? 'krt-llena' : ''}`}
          role="img"
          aria-label={`Pista de carreras de 3 carriles. Tu kart va por el carril ${NOMBRE_CARRIL[carril]}.`}
          {...bindGesto()}
        >
          {fondo}

          {/* Pancarta de salida / meta con línea a cuadros */}
          <g ref={meta} style={{ opacity: 0 }} aria-hidden="true">
            <rect x="-168" y="-7" width="336" height="14" fill={`url(#${uid}-cuadros)`} />
            <rect x="-196" y="-190" width="10" height="190" fill="#e2e8f0" stroke="#334155" strokeWidth="2" />
            <rect x="186" y="-190" width="10" height="190" fill="#e2e8f0" stroke="#334155" strokeWidth="2" />
            <rect x="-196" y="-214" width="392" height="44" rx="8" fill="#0f172a" />
            <rect x="-190" y="-208" width="40" height="32" fill={`url(#${uid}-cuadros)`} />
            <rect x="150" y="-208" width="40" height="32" fill={`url(#${uid}-cuadros)`} />
            <TextoSvg lineas={[i + 1 >= rondas.length && estado === 'pausa' && aviso?.tipo === 'ok' ? '¡META!' : 'SALIDA']} tam={30} cy={-191} fill="#facc15" />
          </g>

          {capsulas}
          {/* Líneas de velocidad (turbo) */}
          {turbo > 0 && !quieto && (
            <g key={`turbo-${turbo}`} className="krt-veloz" aria-hidden="true">
              {[24, 70, 290, 336, 50, 310].map((x, n) => (
                <line key={n} x1={x} y1={190 + n * 34} x2={x + (x < 180 ? -24 : 24)} y2={240 + n * 34} stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
              ))}
            </g>
          )}

          {/* Kart (visto desde atrás): piloto con casco, ruedas, escapes con humito y banderín */}
          <g ref={kart} transform={`translate(${W / 2} ${PISO})`}>
            <ellipse ref={sombra} cx="0" cy="2" rx="54" ry="9" fill="#000" opacity=".3" />
            <g key={`s-${sacudida?.n || 0}`} className={sacudida ? `krt-${sacudida.tipo}` : undefined}>
              <g ref={chasis}>
                <g transform="scale(1.08)">
                  {/* Humito de los escapes */}
                  <g className="krt-humos" aria-hidden="true">
                    <circle cx="-13" cy="-14" r="5" fill="#cbd5e1" className="krt-humo" />
                    <circle cx="13" cy="-14" r="5" fill="#cbd5e1" className="krt-humo krt-humo-2" />
                    <circle cx="0" cy="-14" r="4" fill="#e2e8f0" className="krt-humo krt-humo-3" />
                  </g>
                  {/* Llamas del turbo */}
                  <g ref={llamas} style={{ opacity: 0 }} aria-hidden="true">
                    <path d="M-19 -14 Q-13 14 -13 26 Q-9 12 -7 -14 Z M7 -14 Q9 12 13 26 Q13 14 19 -14 Z" fill="#f97316" />
                    <path d="M-16 -14 Q-13 6 -13 14 Q-11 6 -10 -14 Z M10 -14 Q11 6 13 14 Q13 6 16 -14 Z" fill="#fde047" />
                  </g>
                  {/* Ruedas delanteras (más arriba y estrechas) */}
                  <rect x="-44" y="-50" width="13" height="18" rx="4" fill="#1f2937" />
                  <rect x="31" y="-50" width="13" height="18" rx="4" fill="#1f2937" />
                  {/* Banderín de seguridad */}
                  <line x1="26" y1="-40" x2="30" y2="-112" stroke="#334155" strokeWidth="2" />
                  <path d="M30 -112 L52 -104 L30 -96 Z" fill="#f97316" className="krt-banderin" />
                  {/* Piloto: hombros con chaqueta, casco con franja */}
                  <path d="M-20 -40 Q-20 -60 0 -62 Q20 -60 20 -40 Z" fill="#7c3aed" />
                  <rect x="-3" y="-60" width="6" height="20" fill="#facc15" />
                  <circle cx="0" cy="-75" r="16" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
                  <path d="M-4 -91 Q0 -92 4 -91 L4 -59 Q0 -58 -4 -59 Z" fill="#e11d48" />
                  <path d="M-16 -74 Q-12 -66 -6 -63 L-6 -70 Q-12 -72 -16 -78 Z M16 -74 Q12 -66 6 -63 L6 -70 Q12 -72 16 -78 Z" fill="#334155" opacity=".55" />
                  {/* Carrocería trasera */}
                  <path d="M-36 -42 L36 -42 L40 -10 Q40 -4 34 -4 L-34 -4 Q-40 -4 -40 -10 Z" fill="#0d9488" stroke="#115e59" strokeWidth="2" />
                  <rect x="-36" y="-30" width="72" height="6" fill="#facc15" />
                  <rect x="-24" y="-20" width="48" height="12" rx="4" fill="#334155" />
                  <circle cx="-13" cy="-14" r="4.5" fill="#94a3b8" stroke="#1e293b" strokeWidth="2" />
                  <circle cx="13" cy="-14" r="4.5" fill="#94a3b8" stroke="#1e293b" strokeWidth="2" />
                  <circle cx="0" cy="-37" r="9" fill="#ffffff" stroke="#115e59" strokeWidth="2" />
                  <text y="-36.5" textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="900" fill="#0f172a">
                    1
                  </text>
                  {/* Ruedas traseras grandes (la banda se mueve) */}
                  <rect x="-56" y="-36" width="19" height="36" rx="6" fill={`url(#${uid}-rueda)`} stroke="#111827" strokeWidth="2" />
                  <rect x="37" y="-36" width="19" height="36" rx="6" fill={`url(#${uid}-rueda)`} stroke="#111827" strokeWidth="2" />
                  {/* Chispas del turbo */}
                  {turbo > 0 && !quieto && (
                    <g key={`ch-${turbo}`} aria-hidden="true">
                      {[-52, -44, 44, 52].map((x, n) => (
                        <line key={n} x1={x} y1="-2" x2={x + (x < 0 ? -10 : 10)} y2="8" stroke="#fde047" strokeWidth="3" strokeLinecap="round" className="krt-chispa" style={{ animationDelay: `${n * 60}ms` }} />
                      ))}
                    </g>
                  )}
                </g>
              </g>
            </g>
          </g>

          {/* +puntos flotante */}
          {ganado && (
            <text key={ganado.k} x={W / 2} y={PISO - 130} textAnchor="middle" fontSize="28" fontWeight="900" fill="#facc15" stroke="#0f172a" strokeWidth="5" paintOrder="stroke" className="krt-sube">
              ¡Bien!
            </text>
          )}
          {estado === 'listo' && (
            <text x={W / 2} y={HZ + 64} textAnchor="middle" fontSize="28" fontWeight="900" fill="#ffffff" stroke="#134e4a" strokeWidth="6" paintOrder="stroke" className="animate-pop">
              ¡Prepárate!
            </text>
          )}
        </svg>
        </div>
      </div>

      {/* Volante para cambiar de carril (también: deslizar sobre la pista, flechas / A-D) */}
      {!sinVolante && <Volante onGirar={cambiarCarril} desactivado={estado === 'pausa'} carril={carril} />}
      <span className="sr-only" aria-live="polite">
        Carril {NOMBRE_CARRIL[carril]}
      </span>

      <div role="status" aria-live="assertive" className="mt-3 min-h-7 text-center">
        <p className={`text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : aviso?.tipo === 'info' ? 'text-amber-800' : 'text-suave'}`}>
          {aviso?.texto || (estado === 'listo' ? 'Lee la pregunta… ¡ya vienen las cápsulas!' : 'Recoge la cápsula con la respuesta correcta.')}
        </p>
        {aviso?.extra && <p className="mx-auto mt-1 max-w-2xl text-base font-bold text-tinta">{aviso.extra}</p>}
      </div>

      <style>{`
        :root.oscuro .krt-cielo-a { stop-color: #1e3a8a }
        :root.oscuro .krt-cielo-b { stop-color: #7c3aed }
        @keyframes krt-veloz { from { opacity: 1; transform: translateY(-20px) } to { opacity: 0; transform: translateY(70px) } }
        .krt-veloz { animation: krt-veloz .6s ease-out 2 }
        @keyframes krt-derrape {
          0% { transform: rotate(0) translateX(0) }
          20% { transform: rotate(-28deg) translateX(-14px) }
          45% { transform: rotate(24deg) translateX(12px) scaleX(.8) }
          70% { transform: rotate(-12deg) translateX(-6px) }
          100% { transform: rotate(0) translateX(0) }
        }
        .krt-derrape { transform-box: fill-box; transform-origin: center bottom; animation: krt-derrape .9s ease-in-out }
        @keyframes krt-golpe { 0%,100% { transform: translateY(0) } 30% { transform: translateY(-14px) rotate(-5deg) } 60% { transform: translateY(0) rotate(4deg) } }
        .krt-golpe { transform-box: fill-box; transform-origin: center bottom; animation: krt-golpe .5s ease-out }
        @keyframes krt-humo { 0% { opacity: .8; transform: translate(0, 0) scale(.6) } 100% { opacity: 0; transform: translate(0, 26px) scale(2.2) } }
        .krt-humo { transform-box: fill-box; transform-origin: center; animation: krt-humo 1.1s ease-out infinite }
        .krt-humo-2 { animation-delay: .37s }
        .krt-humo-3 { animation-delay: .74s }
        @keyframes krt-banderin { 0%,100% { transform: skewY(0) scaleX(1) } 50% { transform: skewY(8deg) scaleX(.85) } }
        .krt-banderin { transform-box: fill-box; transform-origin: left center; animation: krt-banderin .5s ease-in-out infinite }
        @keyframes krt-aura { 0%,100% { opacity: .2 } 50% { opacity: .45 } }
        .krt-aura { animation: krt-aura 1.2s ease-in-out infinite }
        @keyframes krt-chispa { 0% { opacity: 1; transform: translate(0, 0) } 100% { opacity: 0; transform: translate(0, 14px) } }
        .krt-chispa { animation: krt-chispa .35s ease-out 4 }
        @keyframes krt-sube { 0% { opacity: 0; transform: translateY(10px) } 20% { opacity: 1 } 100% { opacity: 0; transform: translateY(-40px) } }
        .krt-sube { animation: krt-sube 1.3s ease-out forwards }
        .krt-volante-caja { width: clamp(6.5rem, 28dvh, 12rem) }
        @media (max-width: 640px) and (orientation: portrait) { .krt-volante-caja { width: clamp(6rem, 17dvh, 8.5rem) } }
        /* Celular vertical: el escenario tiene alto fijo (index.css); la pista se ajusta a ese alto sin tapar el volante */
        @media (max-width: 640px) and (orientation: portrait) { .ajuste-caja .krt-svg { height: 100%; width: auto; max-width: 100%; margin-inline: auto } .krt-svg.krt-llena { width: 100%; height: 100% } }
        @media (max-height: 520px) and (orientation: landscape) { .krt-volante-caja { width: clamp(4rem, 24dvh, 6rem) } .krt-volante { margin-top: .25rem; gap: .25rem } .krt-carril { padding: .1rem .5rem } }
        @media (prefers-reduced-motion: reduce) {
          .krt-veloz, .krt-derrape, .krt-golpe, .krt-banderin, .krt-aura, .krt-chispa { animation: none }
          .krt-humos { display: none }
          .krt-sube { animation: none; opacity: 1 }
        }
      `}</style>
    </div>
  );
}

const ESTILOS_INFANTIL = `
/* Estilo infantil (naranja): fondo suave, cinta de la pregunta de color fuerte, chips amarillos, escena con borde y botones que se hunden. */
.tarjeta.inf-kart, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-kart { background: linear-gradient(160deg, #fff7ed 0%, #fef9c3 60%, #ffedd5 100%) !important; border: 2px solid #fed7aa !important; }
:root.oscuro .tarjeta.inf-kart, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-kart { background: linear-gradient(160deg, #2a1d14 0%, #2a2418 60%, #2b1a12 100%) !important; border-color: #7c2d12 !important; }
.inf-kart .inf-cinta { align-items: center; background: #c2410c; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #9a3412; padding: .45rem .7rem; }
.inf-kart .inf-cinta h2 { color: #fff; }
.inf-kart .inf-cinta > button { background: #fff; color: #ea580c; }
.inf-kart > .mb-3.space-y-2 .tabular-nums, .inf-kart .chip:not(button) { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; font-weight: 900; }
.inf-kart > .mb-3.space-y-2 .tabular-nums { padding: .05rem .6rem; }
.inf-kart > .mb-3.space-y-2 > div > div:first-child { flex: 1 1 auto; white-space: normal; }
.inf-kart > .mb-3.space-y-2 > div > div:first-child .chip { white-space: normal; }
.inf-kart .chip:not(button) :is(span, svg) { color: inherit; }
.inf-kart :is(button.underline, button.chip, .mb-3.space-y-2 button) { --k: #ea580c; display: inline-flex; align-items: center; gap: .3rem; padding: .25rem .7rem; border: 2px solid var(--k); border-radius: 999px; background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--k); font-weight: 900; text-decoration: none; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); transition: transform .1s, box-shadow .1s; }
.inf-kart .mb-3.space-y-2 button { padding: 0; justify-content: center; border-radius: .9rem; }
:root.oscuro .inf-kart :is(button.underline, button.chip, .mb-3.space-y-2 button) { color: #fdba74; border-color: #fdba74; }
.inf-kart :is(button.underline, button.chip, .mb-3.space-y-2 button):hover { transform: translateY(-1px); }
.inf-kart :is(button.underline, button.chip, .mb-3.space-y-2 button):active { transform: translateY(2px); box-shadow: none; }
.inf-kart .escenario { border: 2px solid #fb923c; border-radius: 1.6rem; box-shadow: 0 11px 24px -9px #c2410c; }
:root.oscuro .inf-kart .escenario { border-color: #c2410c; box-shadow: 0 11px 24px -9px #7c2d12; }
.inf-kart [role="status"].text-suave, .inf-kart [role="status"] .text-suave { color: #c2410c; }
:root.oscuro .inf-kart [role="status"].text-suave, :root.oscuro .inf-kart [role="status"] .text-suave { color: #fdba74; }
@media (max-width: 640px) {
  .tarjeta.inf-kart, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-kart { padding: .5rem !important; border-width: 2px !important; }
  .inf-kart .escenario { border-width: 2px; border-radius: 1.25rem; box-shadow: 0 9px 20px -7px #c2410c; }
  .inf-kart .inf-cinta { padding: .35rem .5rem; }
}
`;
