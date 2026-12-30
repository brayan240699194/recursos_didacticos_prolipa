import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { CarFront, ChevronLeft, ChevronRight } from 'lucide-react';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { AvisoEscena, CabAccion, cssAccion, useBucle, useSeguidas } from './accionCompacta.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { CARRILES, direccionDeslizamiento, moverCarril, proyectar, segundosDeLlegada } from '../../dominio/juegos/runner.js';
import { distanciaParaRepetir, normalizarRondas, pasadaQuitaVida, planificarOla, resolverFila, trazarOla } from '../../dominio/juegos/kartLogica.js';
import TextoSvg from './TextoSvg.jsx';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Kart de respuestas
// Un kart avanza solo por una pista de 3 carriles. Por la pista vienen cápsulas con las respuestas: cambia de carril
// (desliza, toca a un lado, flechas / A-D o los botones) para RECOGER la correcta y esquivar las incorrectas.
// Con 4 opciones la ola trae dos filas. Las cápsulas tardan más en llegar si la respuesta es larga y tras cada fallo
// (`segundosDeLlegada`): quien lee despacio no pierde por rapidez.
// - Correcta: siguiente pregunta.
// - Incorrecta: una vida menos y se repite la ronda (carriles mezclados).
// - Si la fila con la correcta pasa sin recoger nada (o chocas el cono): vuelve a venir la misma fila.
//   La 1.ª vez en la ronda no quita vida; desde la 2.ª sí (ver pasadaQuitaVida en kartLogica.js).
//
// { tipo: "kart", titulo?, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const NOMBRE_CARRIL = ['izquierdo', 'del medio', 'derecho'];
const ESPERA_LECTURA = 1500; // ms con todo quieto mientras se encienden las luces del semáforo
const CAPSULA = { w: 106, h: 76, alto: 42 }; // alto = cuánto flota sobre la pista

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

/** Medidas de la escena según la caja disponible: el ancho de la pista es fijo y el resto del espacio se llena con fondo liso. */
function escenaDe(w, h) {
  const a = (w || 360) / (h || 480);
  const ancho = a >= 360 / 420 ? Math.round(420 * a) : 360;
  const alto = a >= 360 / 420 ? 420 : Math.round(360 / a);
  return { ancho, alto, horizonte: alto * 0.25, piso: alto * 0.875, anchoCarril: 112 };
}

/** Como `proyectar`, pero sin recortar la profundidad: sirve para dibujar el suelo por debajo del kart. */
function proyectarLibre(z, carril, e) {
  const p = 1 / (1 + 3 * Math.max(z, -0.3));
  const t = (p - 0.25) / 0.75;
  return { x: e.ancho / 2 + (carril - 1) * e.anchoCarril * p, y: e.horizonte + (e.piso - e.horizonte) * t, escala: p };
}

export default function KartRespuestas({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const seguidas = useSeguidas();
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('listo'); // listo | correr | pausa
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [pasadas, setPasadas] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto, extra? }
  const [carril, setCarril] = useState(1);
  const [ola, setOla] = useState([]); // filas de 3 casillas
  const [partida, setPartida] = useState(0);
  const [esc, setEsc] = useState(() => escenaDe(360, 480));

  const ronda = rondas[i];

  // Simulación en refs (60 fps sin re-renderizar React)
  const escRef = useRef(esc);
  escRef.current = esc;
  const dist = useRef(0); // avance dentro de la ola
  const vel = useRef(1 / segundosDeLlegada([], 0)); // z por segundo
  const fallosRef = useRef(0);
  const carrilObj = useRef(1);
  const carrilX = useRef(1);
  const recorrido = useRef(0); // avance total (rayas de la pista)
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const olaRef = useRef([]);
  const filasS = useRef([]);
  const filaRef = useRef(0);
  const pasadasRonda = useRef(0);
  const nodosFila = useRef([[], []]);
  const escena = useRef(null);
  const kart = useRef(null);
  const chasis = useRef(null);
  const rayas = useRef(null);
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

  const arrancarTras = (r) => {
    vel.current = 1 / segundosDeLlegada(r.opciones, fallosRef.current);
    setEstado('listo');
    estadoRef.current = 'listo';
    esperar(() => {
      setEstado('correr');
      estadoRef.current = 'correr';
    }, ESPERA_LECTURA);
  };

  /** Nueva ola para la ronda `indice` (también al repetir tras un error: carriles mezclados). */
  const prepararRonda = (indice, { nueva = true } = {}) => {
    const r = rondas[indice];
    if (!r) return;
    const filas = planificarOla(r.opciones.length, r.correcta);
    const tr = trazarOla(filas.length);
    olaRef.current = filas;
    setOla(filas);
    filasS.current = tr;
    // La primera fila asoma ya por el horizonte
    dist.current = distanciaParaRepetir(tr[0]);
    filaRef.current = 0;
    if (nueva) pasadasRonda.current = 0;
    arrancarTras(r);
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
    setEstado('pausa');
    estadoRef.current = 'pausa';
    if (resultado === 'acierto') {
      const animo = seguidas.acierto();
      setAciertos((a) => a + 1);
      sonar('whoosh'); sonar('correcto');
      vibrar([40, 30, 80]);
      const ultima = i + 1 >= rondas.length;
      setAviso({ tipo: 'ok', texto: animo || '¡Correcto!', extra: ronda.explicacion });
      esperar(
        () => {
          setAviso(null);
          if (ultima) setFase('fin');
          else {
            setI(i + 1);
            prepararRonda(i + 1);
          }
        },
        1400 + (ronda.explicacion ? 1300 : 0),
      );
      return;
    }

    if (resultado === 'error') {
      seguidas.fallo();
      fallosRef.current += 1;
      setFallos((f) => f + 1);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : 'Esa no era. Prueba otra vez' });
      esperar(() => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        prepararRonda(i, { nueva: false });
      }, 1600);
      return;
    }

    // 'pasada' o 'cono': la fila con la correcta se fue sin recoger nada
    seguidas.fallo();
    fallosRef.current += 1;
    pasadasRonda.current += 1;
    const quita = pasadaQuitaVida(pasadasRonda.current);
    setPasadas((p) => p + 1);
    if (resultado === 'cono') {
      sonar('choque');
      vibrar(60);
    } else sonar(quita ? 'incorrecto' : 'click');
    const v = quita ? vidas - 1 : vidas;
    if (quita) setVidas(v);
    const inicio = resultado === 'cono' ? 'Chocaste un cono.' : 'Pasaste de largo.';
    setAviso({
      tipo: quita ? 'mal' : 'info',
      texto: v <= 0 ? '¡Se acabaron las vidas!' : `${inicio} Vuelve a pasar`,
    });
    esperar(() => {
      if (v <= 0) return setFase('fin');
      setAviso(null);
      // La misma fila vuelve a salir desde el horizonte (las filas ya esquivadas no se repiten)
      const k = olaRef.current.indexOf(fila);
      filaRef.current = Math.max(0, k);
      dist.current = distanciaParaRepetir(filasS.current[filaRef.current]);
      arrancarTras(ronda);
    }, 1600);
  };

  // ---------- Bucle de animación ----------
  useBucle(fase === 'juego', (t, dt) => {
    const e = escRef.current;
    const P = (zz, c) => proyectar(zz, c, e);
    const est = estadoRef.current;
    const mult = est === 'correr' ? 1 : est === 'listo' ? 0.25 : 0.4;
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
          sonar('luz');
        } else resolver.current(res, fila);
      }
    }

    // Cápsulas (oculta lo ya pasado y todo durante la pausa): crecen, y su texto con ellas, al acercarse
    const visibles = estadoRef.current !== 'pausa';
    nodosFila.current.forEach((fila, r) =>
      fila.forEach((nodo, k) => {
        if (!nodo) return;
        const zf = (filasS.current[r] ?? 9) - dist.current;
        if (!visibles || r < filaRef.current || zf > 1.02 || zf < -0.05) {
          nodo.style.opacity = '0';
          return;
        }
        const p = P(Math.max(0, zf), k);
        nodo.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.escala.toFixed(3)})`);
        nodo.style.opacity = String(Math.min(1, 0.6 + (1 - zf) * 1.5));
      }),
    );

    // Kart: cambia de carril con suavidad y se inclina al girar
    carrilX.current += (carrilObj.current - carrilX.current) * Math.min(1, dt * 12);
    const pk = P(0, carrilX.current);
    kart.current?.setAttribute('transform', `translate(${pk.x.toFixed(1)} ${e.piso.toFixed(1)})`);
    const giro = (carrilObj.current - carrilX.current) * 14;
    chasis.current?.setAttribute('transform', `rotate(${giro.toFixed(1)} 0 -20)`);

    // Rayas entre carriles
    if (rayas.current) {
      const total = recorrido.current * 2.1;
      const desfase = total % 0.125;
      let d = '';
      for (const c of [0.5, 1.5]) {
        for (let k = 0; k < 9; k++) {
          const z0 = k * 0.125 - desfase;
          const z1 = z0 + 0.06;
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
        // Toque simple: hacia el lado tocado respecto al kart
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
    setPasadas(0);
    setAviso(null);
    setPartida((n) => n + 1);
    empezar();
  };

  // Partes fijas de la escena memorizadas: cambiar de carril o mostrar avisos no vuelve a dibujarlas.
  const { ancho: W, alto: H, horizonte: HZ, piso: PISO } = esc;
  const fondoFijo = useMemo(() => {
    const poligono = (z0, z1, c0, c1) => {
      const a = proyectarLibre(z0, c0, esc);
      const b = proyectarLibre(z0, c1, esc);
      const c = proyectarLibre(z1, c1, esc);
      const d = proyectarLibre(z1, c0, esc);
      return `${a.x.toFixed(1)},${a.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)} ${c.x.toFixed(1)},${c.y.toFixed(1)} ${d.x.toFixed(1)},${d.y.toFixed(1)}`;
    };
    return (
      <>
        <defs>
          <linearGradient id={`${uid}-asfalto`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#94a3b8" />
            <stop offset="1" stopColor="#475569" />
          </linearGradient>
        </defs>
        <rect width={W} height={H} className="krt-suelo" />
        <rect width={W} height={HZ + 2} className="krt-cielo" />
        {/* Pista: franjas blancas de los bordes y asfalto */}
        <polygon points={poligono(1, -0.3, -0.62, 2.62)} fill="#ffffff" />
        <polygon points={poligono(1, -0.3, -0.5, 2.5)} fill={`url(#${uid}-asfalto)`} />
      </>
    );
  }, [uid, esc, W, H, HZ]);

  const capsulas = useMemo(
    () => (
      <>
        {/* Cápsulas de respuesta (las filas lejanas primero) */}
        {[1, 0].map((r) =>
          [0, 1, 2].map((k) => {
            const it = ola[r]?.[k];
            const clave = `${i}-${r}-${k}-${it?.tipo}-${it?.indice}`;
            if (!it || it.tipo === 'libre') return <g key={clave} ref={(n) => (nodosFila.current[r][k] = n)} style={{ opacity: 0 }} />;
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
            const aj = ajustarEtiqueta(texto, CAPSULA.w - 22, { altoMax: CAPSULA.h - 14, max: 26, min: 13 });
            const inter = aj.tam * 1.12;
            const cy = -CAPSULA.alto - CAPSULA.h / 2;
            return (
              <g key={clave} ref={(n) => (nodosFila.current[r][k] = n)} style={{ opacity: 0 }}>
                <ellipse cx="0" cy="0" rx="40" ry="8" fill="#000" opacity=".22" />
                <rect x={-CAPSULA.w / 2} y={cy - CAPSULA.h / 2} width={CAPSULA.w} height={CAPSULA.h} rx="26" fill="#ffffff" stroke="#0f766e" strokeWidth="6" />
                <TextoSvg lineas={aj.lineas} tam={aj.tam} inter={inter} cy={cy} fill="#0f172a" />
              </g>
            );
          }),
        )}
      </>
    ),
    [ola, i, ronda],
  );

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={CarFront}
        titulo={actividad.titulo || 'Kart de respuestas'}
        instruccion={actividad.instruccion || 'Maneja tu kart: cambia de carril y recoge la cápsula con la respuesta correcta. Esquiva las demás.'}
        color="#0f766e"
        reglas={['Cambia de carril con las flechas, con A y D, deslizando el dedo o con los botones', `${maxVidas} vidas`]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : '¡Cruzaste la meta!'}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { fallos, pasadas, vidas: Math.max(0, vidas), terminado: vidas > 0 },
          })
        }
      />
    );

  return (
    <div className="tarjeta ac ac-kart" key={partida}>
      <style>{cssAccion('ac-kart', { acento: '#0f766e', fondo: 'linear-gradient(160deg,#f0fdfa,#ecfeff 55%,#f0fdfa)', fondoOscuro: 'linear-gradient(160deg,#0c211e,#0d2129 55%,#0c211e)' })}</style>
      <style>{ESTILOS}</style>
      <div className="ac-raiz">
        <CabAccion progreso={{ actual: i + 1, total: rondas.length }} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta} claveRonda={i} />

        <div className="ac-area">
          <div ref={escena} className={`ac-escena${aviso?.tipo === 'ok' ? ' krt-ok' : aviso?.tipo === 'mal' ? ' krt-mal' : ''}${estado === 'correr' ? ' krt-corre' : ''}`}>
            <svg
              ref={svg}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMid slice"
              className="touch-none"
              role="img"
              aria-label={`Pista de 3 carriles. Tu kart va por el carril ${NOMBRE_CARRIL[carril]}.`}
              {...bindGesto()}
            >
              {fondoFijo}
              <path ref={rayas} stroke="#ffffff" strokeOpacity=".85" strokeWidth="4" strokeLinecap="round" fill="none" />

              {capsulas}

              {/* Kart visto desde atrás */}
              <g ref={kart} transform={`translate(${W / 2} ${PISO})`}>
                <ellipse cx="0" cy="2" rx="54" ry="9" fill="#000" opacity=".3" />
                <g key={`derrape${carril}`} className="krt-derrape" aria-hidden="true">
                  <circle cx="-48" cy="-4" r="11" fill="#fff" /><circle cx="48" cy="-4" r="11" fill="#fff" /><circle cx="-38" cy="-8" r="8" fill="#e2e8f0" /><circle cx="38" cy="-8" r="8" fill="#e2e8f0" />
                </g>
                <g className="krt-polvo" aria-hidden="true">
                  {[-48, 48].map((x) => [0, 1, 2].map((n) => <circle key={`${x}${n}`} cx={x} cy="-4" r="7" fill="#fff" style={{ animationDelay: `${n * 0.2}s` }} />))}
                </g>
                <g className="krt-llamas" aria-hidden="true">
                  {[-26, 26].map((x) => (
                    <path key={x} d={`M${x - 7} -12 Q${x} 18 ${x + 7} -12 Z`} fill="#fb923c" stroke="#fde047" strokeWidth="3" />
                  ))}
                </g>
                <g ref={chasis}>
                  <g className="krt-vibra"><g transform="scale(1.08)">
                    <rect x="-58" y="-36" width="18" height="36" rx="6" fill="#1f2937" />
                    <rect x="40" y="-36" width="18" height="36" rx="6" fill="#1f2937" />
                    <rect x="-40" y="-54" width="80" height="48" rx="14" fill="#0f766e" stroke="#ffffff" strokeWidth="4" />
                    <rect x="-17" y="-70" width="34" height="26" rx="10" fill="#14b8a6" stroke="#ffffff" strokeWidth="3" />
                    <rect x="-24" y="-16" width="48" height="8" rx="4" fill="#0b3b36" />
                  </g></g>
                </g>
              </g>
            </svg>

            <AvisoEscena aviso={aviso} semaforo={estado === 'listo'} />

            {/* Botones grandes para cambiar de carril (sirven con el dedo y con el mouse) */}
            <button type="button" onClick={() => cambiarCarril(-1)} disabled={carril === 0 || estado === 'pausa'} className="ac-tecla krt-izq" aria-label="Carril de la izquierda">
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" onClick={() => cambiarCarril(1)} disabled={carril === CARRILES - 1 || estado === 'pausa'} className="ac-tecla krt-der" aria-label="Carril de la derecha">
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
.ac-kart .krt-izq, .ac-kart .krt-der { position: absolute; bottom: .7rem; z-index: 4; }
.ac-kart .krt-izq { left: .7rem; }
.ac-kart .krt-vibra { animation: krt-vibra .14s linear infinite alternate paused; }
.ac-kart .krt-corre .krt-vibra { animation-play-state: running; }
.ac-kart .krt-polvo circle { transform-box: fill-box; transform-origin: center; opacity: 0; animation: krt-polvo .6s ease-out infinite paused; }
.ac-kart .krt-corre .krt-polvo circle { animation-play-state: running; }
.ac-kart .krt-derrape circle { transform-box: fill-box; transform-origin: center; opacity: 0; animation: krt-derrape .5s ease-out; }
.ac-kart .krt-llamas { opacity: 0; transform-box: fill-box; }
.ac-kart .krt-ok .krt-llamas { animation: krt-llama .6s ease-out; }
.ac-kart .krt-llamas path { transform-box: fill-box; transform-origin: 50% 0; animation: krt-parpadeo .08s linear infinite alternate; }
.ac-kart .krt-ok::after { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 3; background: radial-gradient(circle at 50% 85%, rgba(250,204,21,.5), transparent 60%); animation: krt-destello .7s ease-out forwards; }
.ac-kart .krt-ok > svg { animation: krt-turbo .6s cubic-bezier(.34,1.56,.64,1); }
.ac-kart .krt-ok .krt-vibra { animation: krt-brinco .5s cubic-bezier(.3,1.4,.5,1); }
.ac-kart .krt-mal::after { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 3; box-shadow: inset 0 0 60px 8px rgba(225,29,72,.5); animation: krt-destello .7s ease-out forwards; }
.ac-kart .krt-mal > svg { animation: krt-sacude .5s ease-in-out; }
.ac-kart .krt-mal .krt-vibra { animation: krt-trompo .7s ease-out forwards; }
@keyframes krt-vibra { from { transform: translateY(0); } to { transform: translateY(-1.6px); } }
@keyframes krt-polvo { 0% { opacity: .6; transform: translate(0, 0) scale(.4); } 100% { opacity: 0; transform: translate(0, 18px) scale(1.7); } }
@keyframes krt-derrape { 0% { opacity: .8; transform: scale(.3); } 100% { opacity: 0; transform: scale(1.8) translateY(-6px); } }
@keyframes krt-llama { 0% { opacity: 0; } 15%, 70% { opacity: 1; } 100% { opacity: 0; } }
@keyframes krt-parpadeo { from { transform: scaleY(.7); } to { transform: scaleY(1.25); } }
@keyframes krt-destello { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; } }
@keyframes krt-turbo { 0%, 100% { transform: scale(1); } 35% { transform: scale(1.05) translateY(6px); } }
@keyframes krt-brinco { 0% { transform: none; } 30% { transform: translateY(-18px) rotate(-4deg); } 60% { transform: translateY(0) rotate(2deg); } 100% { transform: none; } }
@keyframes krt-sacude { 0%, 100% { transform: none; } 20% { transform: translateX(-8px); } 40% { transform: translateX(7px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(2px); } }
@keyframes krt-trompo { 0% { transform: none; } 50% { transform: rotate(-24deg) translateY(-6px); } 100% { transform: rotate(10deg); opacity: .75; } }
@media (prefers-reduced-motion: reduce) { .ac-kart :is(.krt-vibra, .krt-polvo circle, .krt-derrape circle, .krt-llamas, .krt-llamas path, .krt-ok::after, .krt-mal::after, .krt-ok > svg, .krt-mal > svg, .krt-ok .krt-vibra, .krt-mal .krt-vibra) { animation: none; } }
.ac-kart .krt-der { right: .7rem; }
.ac-kart .krt-cielo { fill: #7dd3fc; }
.ac-kart .krt-suelo { fill: #4ade80; }
:root.oscuro .ac-kart .krt-cielo { fill: #0f2f2c; }
:root.oscuro .ac-kart .krt-suelo { fill: #134e4a; }
`;
