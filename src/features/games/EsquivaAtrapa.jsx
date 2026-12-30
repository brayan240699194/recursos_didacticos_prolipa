import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Hand, RotateCcw, Rocket, Smartphone } from 'lucide-react';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { Aviso, AvisoMotivo, BotonHerramienta, Cabecera, MOTIVOS_GIRO, MarcoSensor, anguloPantalla, detectarSensores, esTactil, iniciarBucle, mensajeAcierto, motivoSensores, pedirPermisoSensores, useMedidaEscena, vibrar } from './SensorUI.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { inclinacionAEntrada, suavizarLectura } from '../../dominio/juegos/fisica.js';
import { ESPACIO, VEL_NAVE, caerPiezas, carriles, intervaloAparicion, moverNave, planificarAparicion, tableroEspacio, tocaNave, velocidadCaida, velocidadHaciaDedo } from '../../dominio/juegos/espacio.js';
import { seguidasTras } from '../../dominio/comun/animo.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Atrapa en el espacio (esquivar y atrapar, 1.º de Básica)
// El niño mueve su cohete a izquierda y derecha INCLINANDO el dispositivo (giroscopio · deviceorientation).
// Del cielo caen meteoros con las opciones: atrapa solo la correcta y esquiva las demás.
// Sin sensores: arrastrar con el dedo (el cohete sigue al dedo) o flechas ←/→ y A/D en PC.
// El espacio ocupa toda la pantalla: el tablero se adapta a la forma de la escena (vertical u horizontal, con más carriles).
//
// { tipo: "esquiva-atrapa", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["Avanzar", "Girar"], correcta: 0, explicacion? }] }

// Color del anillo de cada meteoro (solo decorativo: no delata la respuesta)
const COLORES = ['#60a5fa', '#fb923c', '#c084fc', '#f472b6'];
const ESPERA_CALIBRAR = 250; // ms de lecturas estables antes de fijar la posición «neutra»
const INVULNERABLE = 1300; // ms tras un choque en que el cohete parpadea y no se pierde otra vida
const PREPARAR = 1300; // ms entre la pregunta y el primer meteoro
const SENSIBILIDAD = 26; // grados de inclinación lateral para ir a toda velocidad

/** Estrellas tenues (posiciones deterministas: no cambian entre renders). */
const estrellasDe = (W, H) =>
  Array.from({ length: Math.round((W * H) / 5200) }, (_, k) => ({
    x: (k * 97.31 + 13) % W,
    y: (k * 61.73 + (k % 7) * 17) % H,
    r: k % 6 === 0 ? 1.6 : 0.9,
    o: 0.25 + (k % 4) * 0.08,
  }));

const CSS = `
.sx-espacio { background: linear-gradient(180deg, #17407a 0%, #1d5199 100%); }
@keyframes esp-llama { 0%,100% { transform: scaleY(1) } 50% { transform: scaleY(.68) } }
.esp-llama { transform-box: fill-box; transform-origin: center top; animation: esp-llama .18s ease-in-out infinite }
@keyframes esp-parpadeo { 0%,100% { opacity: 1 } 50% { opacity: .25 } }
.esp-golpe { animation: esp-parpadeo .22s linear 6 }
@keyframes esp-deriva { from { transform: translateY(0) } to { transform: translateY(var(--h)) } }
.esp-deriva { animation: esp-deriva 6s linear infinite }
.esp-deriva-rapida { animation-duration: 3.2s }
@keyframes esp-pop { 0% { transform: scale(1) } 35% { transform: scale(1.28) } 100% { transform: scale(1) } }
.esp-pop { transform-box: fill-box; transform-origin: center; animation: esp-pop .55s cubic-bezier(.3,1.6,.5,1) }
.esp-pop { filter: drop-shadow(0 0 8px #86efac) }
@keyframes esp-sacude { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-6px) } 40% { transform: translateX(5px) } 60% { transform: translateX(-3px) } 80% { transform: translateX(2px) } }
.esp-sacude { animation: esp-sacude .45s ease-in-out }
@keyframes esp-anillo { from { transform: scale(.3); opacity: .9 } to { transform: scale(3.2); opacity: 0 } }
.esp-anillo { transform-box: fill-box; transform-origin: center; animation: esp-anillo .65s ease-out both }
@keyframes esp-estrella { from { transform: translate(0,0) rotate(0) scale(.4); opacity: 1 } 70% { opacity: 1 } to { transform: translate(var(--dx),var(--dy)) rotate(var(--giro)) scale(1.1); opacity: 0 } }
.esp-estrella { transform-box: fill-box; transform-origin: center; animation: esp-estrella .7s cubic-bezier(.2,.7,.4,1) both }
.esp-rastro { transform-box: fill-box; transform-origin: center top; animation: esp-llama .26s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) { .esp-llama, .esp-golpe, .esp-deriva, .esp-pop, .esp-sacude, .esp-anillo, .esp-estrella, .esp-rastro { animation: none } .esp-anillo, .esp-estrella { opacity: 0 } }
`;

/** Contorno irregular de un meteoro (determinista según su id). */
function formaRoca(id, RP) {
  return Array.from({ length: 13 }, (_, k) => {
    const a = (k / 13) * Math.PI * 2;
    const r = RP * (0.95 + 0.06 * Math.sin(id * 12.9898 + k * 78.233));
    return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
}

export default function EsquivaAtrapa({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [fase, setFase] = useState('inicio'); // inicio | detectando | juego | fin
  const [modo, setModo] = useState('teclado'); // sensor | teclado (dedo/teclas)
  const [motivo, setMotivo] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const tactil = useMemo(esTactil, []);
  const uid = useId().replace(/:/g, '');
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('preparar'); // preparar | jugar | pausa
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [piezasVista, setPiezasVista] = useState([]); // { id, x, opcion } (la posición y va por refs)
  const [golpe, setGolpe] = useState(0); // contador para reiniciar el parpadeo del cohete
  const [efecto, setEfecto] = useState(null); // { k, x, tipo: 'ok' | 'mal' } estallido de estrellas junto al cohete
  const [partida, setPartida] = useState(0);
  const [totales, setTotales] = useState({ choques: 0, esquivadas: 0 });

  const escena = useRef(null);
  const { dim, tab } = useMedidaEscena(escena, fase === 'juego', tableroEspacio, ESPACIO);
  const { ancho: W, alto: H, radioPieza: RP, naveY: NY } = tab;
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const estrellas = useMemo(() => estrellasDe(W, H), [W, H]);
  // Líneas entre carriles (por donde caen los meteoros): solo una guía muy tenue
  const marcasCarril = useMemo(() => {
    const c = carriles(W, RP);
    return c.slice(1).map((x, k) => Math.round((c[k] + x) / 2));
  }, [W, RP]);

  const ronda = rondas[i];

  // Estado de la simulación en refs (60 veces por segundo sin re-renderizar React)
  const piezas = useRef([]); // { id, x, y, vel, opcion }
  const nave = useRef({ x: ESPACIO.ancho / 2, vx: 0 });
  const entradaTilt = useRef(0); // -1..1
  const teclas = useRef(new Set());
  const dedo = useRef(null); // x del dedo/ratón en coordenadas del tablero
  const base = useRef(null);
  const lectura = useRef(null);
  const inicioCalib = useRef(0);
  const sinCorrecta = useRef(1);
  const proxima = useRef(0); // instante (ms) de la próxima aparición
  const invulnerable = useRef(0);
  const siguienteId = useRef(1);
  const nodos = useRef(new Map()); // id → <g> del meteoro
  const naveNodo = useRef(null);
  const seguidas = useRef(0); // aciertos seguidos (solo para la frase de ánimo; nunca se muestra)
  const svg = useRef(null);
  const timers = useRef(new Set());
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const rondaRef = useRef({ ronda, i, total: rondas.length });
  rondaRef.current = { ronda, i, total: rondas.length };

  // Si el tablero cambia de forma, la nave y los meteoros conservan su lugar relativo.
  const tabPrevio = useRef(null);
  useLayoutEffect(() => {
    if (!dim) return;
    const ant = tabPrevio.current;
    tabPrevio.current = tab;
    if (!ant) nave.current = { x: tab.ancho / 2, vx: 0 };
    else if (ant !== tab) {
      nave.current = { x: (nave.current.x * tab.ancho) / ant.ancho, vx: 0 };
      piezas.current = piezas.current.map((p) => ({ ...p, x: (p.x * tab.ancho) / ant.ancho, y: (p.y * tab.alto) / ant.alto, vel: (p.vel * tab.alto) / ant.alto }));
      setPiezasVista(piezas.current.map(({ id, x, opcion }) => ({ id, x, opcion })));
    }
  }, [tab, dim]);

  /** setTimeout que se cancela solo si el juego se desmonta o se reinicia. */
  const programar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  const cancelarTodo = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  };
  useEffect(() => () => cancelarTodo(), []);

  const ponerEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };

  /** Limpia el cielo y da un respiro antes de que caiga el primer meteoro. */
  const iniciarRonda = () => {
    piezas.current = [];
    setEfecto(null);
    setPiezasVista([]);
    sinCorrecta.current = 1; // la correcta sale entre los dos primeros meteoros
    ponerEstado('preparar');
    programar(() => {
      proxima.current = performance.now();
      ponerEstado('jugar');
    }, PREPARAR);
  };

  // Eventos del juego (se reasignan en cada render para leer el estado más reciente)
  const eventos = useRef({});
  eventos.current = {
    atrapar() {
      ponerEstado('pausa');
      setEfecto({ k: performance.now(), x: nave.current.x, tipo: 'ok' });
      sonar('whoosh'); sonar('moneda');
      programar(() => sonar('correcto'), 160);
      vibrar([60, 40, 120]);
      setAciertos((a) => a + 1);
      seguidas.current = seguidasTras(seguidas.current, true);
      piezas.current = [];
      setPiezasVista([]);
      setAviso({ tipo: 'ok', texto: mensajeAcierto(seguidas.current, ronda.explicacion) });
      programar(
        () => {
          setAviso(null);
          if (i + 1 >= rondas.length) setFase('fin');
          else {
            setI(i + 1);
            iniciarRonda();
          }
        },
        ronda.explicacion ? 2600 : 1800,
      );
    },
    chocar(p) {
      invulnerable.current = performance.now() + INVULNERABLE;
      setTotales((t) => ({ ...t, choques: t.choques + 1 }));
      sonar('choque');
      vibrar([100, 50, 100]);
      setGolpe((g) => g + 1);
      setEfecto({ k: performance.now(), x: nave.current.x, tipo: 'mal' });
      seguidas.current = 0;
      piezas.current = piezas.current.filter((q) => q.id !== p.id);
      setPiezasVista((l) => l.filter((q) => q.id !== p.id));
      const v = vidas - 1;
      setVidas(v);
      if (v <= 0) {
        ponerEstado('pausa');
        setAviso({ tipo: 'mal', texto: 'Se acabaron las vidas.' });
        programar(() => setFase('fin'), 1300);
      } else {
        setAviso({ tipo: 'mal', texto: 'Esa no era.' });
        programar(() => setAviso((a) => (a?.tipo === 'mal' ? null : a)), 1200);
      }
    },
    escapar(p, esCorrecta) {
      if (esCorrecta) {
        sinCorrecta.current = 2; // vuelve a caer enseguida
        sonar('paso');
      } else {
        setTotales((t) => ({ ...t, esquivadas: t.esquivadas + 1 }));
      }
    },
  };

  // ---------- Giroscopio: inclinar a izquierda/derecha ----------
  useEffect(() => {
    if (fase !== 'juego' || modo !== 'sensor') return undefined;
    const orientar = (e) => {
      if (e.beta == null || e.gamma == null) return;
      const ahora = performance.now();
      lectura.current = suavizarLectura(lectura.current, e);
      if (!base.current) {
        // Calibra con la postura en que el niño sostiene el equipo, cuando ya está estable.
        if (!inicioCalib.current) inicioCalib.current = ahora;
        if (ahora - inicioCalib.current < ESPERA_CALIBRAR) {
          entradaTilt.current = 0;
          return;
        }
        base.current = { ...lectura.current };
        inicioCalib.current = 0;
      }
      entradaTilt.current = inclinacionAEntrada(lectura.current, base.current, anguloPantalla(), SENSIBILIDAD, 0.12).ax;
    };
    window.addEventListener('deviceorientation', orientar);
    return () => {
      window.removeEventListener('deviceorientation', orientar);
      entradaTilt.current = 0;
    };
  }, [fase, modo]);

  // ---------- Teclado (siempre activo: accesibilidad en PC) ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const MAPA_TECLAS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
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
    const soltarTodo = () => teclas.current.clear();
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    window.addEventListener('blur', soltarTodo);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
      window.removeEventListener('blur', soltarTodo);
      soltarTodo();
    };
  }, [fase]);

  // ---------- Bucle del juego ----------
  useEffect(() => {
    if (fase !== 'juego' || !dim) return undefined;
    return iniciarBucle((t, dt) => {
      const { ronda: r, i: idx, total } = rondaRef.current;
      const T = tabRef.current;

      // Entrada: teclas > dedo > inclinación (la velocidad lateral crece con el ancho del tablero)
      const k = teclas.current;
      const dir = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0);
      let objetivo = 0;
      if (dir) objetivo = dir * VEL_NAVE * T.kx;
      else if (dedo.current != null) objetivo = velocidadHaciaDedo(nave.current.x, dedo.current) * T.kx;
      else objetivo = entradaTilt.current * VEL_NAVE * T.kx;
      nave.current = moverNave(nave.current, objetivo, dt, T);
      const inclinacion = Math.max(-16, Math.min(16, (nave.current.vx / T.kx) * 0.035));
      naveNodo.current?.setAttribute('transform', `translate(${nave.current.x.toFixed(1)} ${T.naveY}) rotate(${inclinacion.toFixed(1)}) scale(${T.esc.toFixed(2)})`);

      if (estadoRef.current === 'jugar' && r) {
        // ¿Cae un meteoro nuevo?
        if (t >= proxima.current) {
          const plan = planificarAparicion({ piezas: piezas.current, n: r.opciones.length, correcta: r.correcta, sinCorrecta: sinCorrecta.current, tablero: T });
          if (plan) {
            const nueva = { id: siguienteId.current++, ...plan, vel: velocidadCaida(idx, total) * T.ky };
            piezas.current = [...piezas.current, nueva];
            sinCorrecta.current = plan.opcion === r.correcta ? 0 : sinCorrecta.current + 1;
            proxima.current = t + intervaloAparicion(idx, total) * 1000;
            setPiezasVista(piezas.current.map(({ id, x, opcion }) => ({ id, x, opcion })));
          } else proxima.current = t + 250;
        }

        // Caída y choques
        const { piezas: quedan, escapadas } = caerPiezas(piezas.current, dt, T);
        piezas.current = quedan;
        for (const p of quedan) nodos.current.get(p.id)?.setAttribute('transform', `translate(${p.x} ${p.y.toFixed(1)})`);
        for (const p of quedan) {
          if (estadoRef.current !== 'jugar') break;
          const esCorrecta = p.opcion === r.correcta;
          if (!tocaNave(p, nave.current.x, esCorrecta, T)) continue;
          if (esCorrecta) eventos.current.atrapar();
          else if (t >= invulnerable.current) eventos.current.chocar(p);
        }
        if (escapadas.length && estadoRef.current === 'jugar') {
          for (const p of escapadas) eventos.current.escapar(p, p.opcion === r.correcta);
          const ids = new Set(escapadas.map((p) => p.id));
          setPiezasVista((l) => l.filter((q) => !ids.has(q.id)));
        }
      }
    });
  }, [fase, dim]);

  // ---------- Arrastre con el dedo / ratón: el cohete sigue al dedo en x ----------
  const puntoSvg = (clientX, clientY) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(m.inverse()).x;
  };
  // use-gesture: sin umbral, el cohete reacciona desde el primer contacto; al soltar (o cancelar) se suelta el dedo.
  const bindArrastre = useDrag(
    ({ active, first, xy: [x, y] }) => {
      if (!active) dedo.current = null;
      else dedo.current = first ? puntoSvg(x, y) : (puntoSvg(x, y) ?? dedo.current);
    },
    { enabled: fase === 'juego', pointer: { capture: true, keys: false } },
  );

  /** Pide permiso y detecta el giroscopio. Debe llamarse directamente desde un clic. */
  const activarSensores = async () => {
    const permiso = pedirPermisoSensores(); // primero, para no perder el gesto del usuario
    setFase((f) => (f === 'inicio' ? 'detectando' : f));
    const { estado: r, detalle: d } = await permiso;
    const hay = r === 'ok' && (await detectarSensores());
    base.current = null;
    lectura.current = null;
    inicioCalib.current = 0;
    entradaTilt.current = 0;
    setMotivo(motivoSensores(r, hay));
    setDetalle(hay ? null : d || null);
    setModo(hay ? 'sensor' : 'teclado');
    return hay;
  };

  const empezar = async () => {
    await activarSensores();
    nave.current = { x: tabRef.current.ancho / 2, vx: 0 };
    setFase('juego');
    iniciarRonda();
  };

  const reiniciar = () => {
    cancelarTodo();
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setAviso(null);
    seguidas.current = 0;
    setTotales({ choques: 0, esquivadas: 0 });
    setPartida((n) => n + 1);
    nave.current = { x: tabRef.current.ancho / 2, vx: 0 };
    invulnerable.current = 0;
    setFase('juego');
    iniciarRonda();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio' || fase === 'detectando')
    return (
      <InicioJuego
        requiereGesto="ios"
        icono={Rocket}
        titulo={actividad.titulo || 'Atrapa en el espacio'}
        instruccion={actividad.instruccion || 'Mueve el cohete para atrapar el meteoro con la respuesta correcta y esquivar los demás.'}
        color="#4338ca"
        reglas={[
          `${maxVidas} vidas`,
          tactil ? 'Inclina el dispositivo o desliza el dedo para mover el cohete' : 'Flechas ← → o A / D para mover el cohete (o arrastra con el mouse)',
          'Atrapa solo la respuesta correcta',
        ]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Atrapaste ${aciertos} ${aciertos === 1 ? 'respuesta' : 'respuestas'}!`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { modo, choques: totales.choques, esquivadas: totales.esquivadas } })}
      />
    );

  return (
    <MarcoSensor clase="sx-espacio-marco" key={partida}>
      <style>{CSS}</style>
      <Cabecera actual={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta}>
        {modo === 'sensor' && <BotonHerramienta Icono={RotateCcw} etiqueta="Recalibrar" onClick={() => { base.current = null; inicioCalib.current = 0; }} />}
        {modo === 'sensor' && <BotonHerramienta Icono={Hand} etiqueta="Usar el dedo" onClick={() => setModo('teclado')} />}
        {modo !== 'sensor' && tactil && motivo !== 'inseguro' && <BotonHerramienta Icono={Smartphone} etiqueta="Activar giroscopio" onClick={activarSensores} />}
      </Cabecera>

      <div ref={escena} className="sx-escena sx-espacio">
        {dim && (
          <svg
            ref={svg}
            viewBox={`0 0 ${W} ${H}`}
            className="sx-lienzo"
            role="img"
            aria-label={`Espacio con tu cohete. Pregunta: ${ronda.pregunta}. Opciones: ${ronda.opciones.join(', ')}.`}
            {...bindArrastre()}
          >
            <defs>
              <radialGradient id={`${uid}-roca`} cx=".35" cy=".3" r=".9">
                <stop offset="0" stopColor="#475569" />
                <stop offset="1" stopColor="#1e293b" />
              </radialGradient>
            </defs>

            {/* Estrellas tenues y marcas de carril muy suaves */}
            {[0, -H].map((dy) => (
              <g key={dy} className={`esp-deriva${estado === 'jugar' ? ' esp-deriva-rapida' : ''}`} style={{ '--h': `${H}px` }} transform={`translate(0 ${dy})`}>
                {estrellas.map((e, n) => (
                  <circle key={n} cx={e.x} cy={e.y} r={e.r} fill="#ffffff" opacity={e.o} />
                ))}
              </g>
            ))}
            {marcasCarril.map((x) => (
              <line key={x} x1={x} x2={x} y1="0" y2={H} stroke="#ffffff" strokeOpacity=".07" strokeWidth="2" strokeDasharray="8 12" />
            ))}

            {/* Meteoros con las opciones */}
            {piezasVista.map((p) => {
              const color = COLORES[p.opcion % COLORES.length];
              const texto = ronda.opciones[p.opcion] ?? '';
              const ajuste = ajustarEtiqueta(texto, RP * 1.38, { altoMax: RP * 1.15, min: 9, max: 22 });
              const interlinea = ajuste.tam * 1.12;
              return (
                <g
                  key={p.id}
                  ref={(el) => {
                    if (el) nodos.current.set(p.id, el);
                    else nodos.current.delete(p.id);
                  }}
                  transform={`translate(${p.x} ${-RP})`}
                >
                  <polygon points={formaRoca(p.id, RP)} fill={`url(#${uid}-roca)`} stroke={color} strokeWidth="5" strokeLinejoin="round" />
                  <text
                    y={-((ajuste.lineas.length - 1) * interlinea) / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ffffff"
                    fontWeight="900"
                    fontSize={ajuste.tam}
                    style={{ pointerEvents: 'none' }}
                  >
                    {ajuste.lineas.map((l, k) => (
                      <tspan key={k} x="0" dy={k ? interlinea : 0}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}

            {/* Cohete (original): cuerpo, punta, ventanilla, aletas y llama */}
            <g ref={naveNodo} transform={`translate(${W / 2} ${NY}) scale(${tab.esc.toFixed(2)})`}>
              <g key={`${golpe}-${efecto?.k ?? 0}`} className={`${golpe ? 'esp-golpe' : ''}${efecto?.tipo === 'ok' ? ' esp-pop' : efecto?.tipo === 'mal' ? ' esp-sacude' : ''}`.trim() || undefined}>
                <path className="esp-rastro" d="M-3 40 Q0 92 3 40 Z" fill="#fde047" opacity=".28" />
                <path className="esp-llama" d="M-8 29 Q0 58 8 29 Z" fill="#f97316" />
                <path className="esp-llama" d="M-4.5 29 Q0 46 4.5 29 Z" fill="#fde047" />
                <path d="M-12 8 L-27 27 L-27 33 L-11 25 Z" fill="#e11d48" stroke="#334155" strokeWidth="2" strokeLinejoin="round" />
                <path d="M12 8 L27 27 L27 33 L11 25 Z" fill="#e11d48" stroke="#334155" strokeWidth="2" strokeLinejoin="round" />
                <rect x="-8" y="24" width="16" height="6" rx="2" fill="#475569" />
                <path d="M0 -33 C17 -20 16 4 12 26 L-12 26 C-16 4 -17 -20 0 -33 Z" fill="#f8fafc" stroke="#334155" strokeWidth="2.5" strokeLinejoin="round" />
                <path d="M0 -33 C8 -27 12 -21 13.5 -15 L-13.5 -15 C-12 -21 -8 -27 0 -33 Z" fill="#e11d48" />
                <circle cy="-3" r="7.5" fill="#38bdf8" stroke="#334155" strokeWidth="2.5" />
                <circle cx="-2.5" cy="-5.5" r="2.2" fill="#ffffff" opacity=".85" />
                <path d="M-1.5 26 V12" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
              </g>
            </g>

            {/* Estallido junto al cohete: estrellas al atrapar, chispas rojas al chocar */}
            {efecto && (
              <g key={efecto.k} transform={`translate(${efecto.x.toFixed(1)} ${NY - 6})`} aria-hidden="true" style={{ pointerEvents: 'none' }}>
                <circle className="esp-anillo" r="22" fill="none" stroke={efecto.tipo === 'ok' ? '#fde047' : '#fb7185'} strokeWidth="4" />
                {Array.from({ length: efecto.tipo === 'ok' ? 10 : 7 }, (_, k, a = efecto.tipo === 'ok' ? 10 : 7) => {
                  const ang = (k / a) * Math.PI * 2 - Math.PI / 2;
                  const d = 52 + (k % 3) * 18;
                  return efecto.tipo === 'ok' ? (
                    <path
                      key={k}
                      className="esp-estrella"
                      d="M0 -9 L2.6 -2.8 9.2 -2.5 4.1 1.6 5.8 8 0 4.4 -5.8 8 -4.1 1.6 -9.2 -2.5 -2.6 -2.8Z"
                      fill={['#fde047', '#ffffff', '#86efac', '#7dd3fc'][k % 4]}
                      style={{ '--dx': `${(Math.cos(ang) * d).toFixed(0)}px`, '--dy': `${(Math.sin(ang) * d).toFixed(0)}px`, '--giro': `${(k % 2 ? 1 : -1) * 200}deg` }}
                    />
                  ) : (
                    <circle
                      key={k}
                      className="esp-estrella"
                      r="4"
                      fill={k % 2 ? '#fb923c' : '#fb7185'}
                      style={{ '--dx': `${(Math.cos(ang) * d * 0.7).toFixed(0)}px`, '--dy': `${(Math.sin(ang) * d * 0.7).toFixed(0)}px`, '--giro': '0deg' }}
                    />
                  );
                })}
              </g>
            )}
          </svg>
        )}

        {modo !== 'sensor' && tactil && motivo && <AvisoMotivo texto={MOTIVOS_GIRO[motivo]} detalle={detalle} />}

        <Aviso aviso={aviso} />
      </div>
    </MarcoSensor>
  );
}
