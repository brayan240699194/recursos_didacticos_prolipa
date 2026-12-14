import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Flame, Keyboard, Rocket, Smartphone } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import AvisoSensor from './AvisoSensor.jsx';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { inclinacionAEntrada, suavizarLectura } from '../../dominio/juegos/fisica.js';
import { ESPACIO, VEL_NAVE, caerPiezas, intervaloAparicion, moverNave, planificarAparicion, puntosAtrapada, tocaNave, velocidadCaida, velocidadHaciaDedo } from '../../dominio/juegos/espacio.js';

// Atrapa en el espacio (esquivar y atrapar, 1.º de Básica)
// El niño mueve su cohete a izquierda y derecha INCLINANDO el dispositivo (giroscopio · deviceorientation).
// Del cielo caen meteoros con las opciones: atrapa solo la correcta y esquiva las demás.
// Sin sensores: arrastrar con el dedo (el cohete sigue al dedo) o flechas ←/→ y A/D en PC.
//
// { tipo: "esquiva-atrapa", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["⬆️ Avanzar", "🔄 Girar"], correcta: 0, explicacion? }] }

const { ancho: W, alto: H, radioPieza: RP, naveY: NY } = ESPACIO;
// Color del anillo de cada meteoro (solo decorativo: no delata la respuesta)
const COLORES = ['#2563eb', '#ea580c', '#9333ea', '#db2777'];
const ESPERA_CALIBRAR = 250; // ms de lecturas estables antes de fijar la posición «neutra»
const INVULNERABLE = 1300; // ms de escudo tras un choque (no se pierden dos vidas seguidas)
const PREPARAR = 1300; // ms entre la pregunta y el primer meteoro
const SENSIBILIDAD = 26; // grados de inclinación lateral para ir a toda velocidad

// Cielo estrellado fijo (posiciones deterministas: no cambian entre renders)
const ESTRELLAS = Array.from({ length: 48 }, (_, k) => ({
  x: (k * 97.31 + 13) % W,
  y: (k * 61.73 + (k % 7) * 17) % H,
  r: k % 6 === 0 ? 1.9 : k % 3 === 0 ? 1.3 : 0.8,
  o: 0.45 + (k % 4) * 0.15,
  titila: k % 5 === 0,
}));

const CSS = `
@keyframes esp-llama { 0%,100% { transform: scaleY(1) } 50% { transform: scaleY(.68) } }
.esp-llama { transform-box: fill-box; transform-origin: center top; animation: esp-llama .18s ease-in-out infinite }
@keyframes esp-giro { to { transform: rotate(360deg) } }
.esp-giro { transform-box: fill-box; transform-origin: center; animation: esp-giro 10s linear infinite }
@keyframes esp-titila { 0%,100% { opacity: 1 } 50% { opacity: .2 } }
.esp-titila { animation: esp-titila 2.6s ease-in-out infinite }
@keyframes esp-parpadeo { 0%,100% { opacity: 1 } 50% { opacity: .25 } }
.esp-golpe { animation: esp-parpadeo .22s linear 6 }
@keyframes esp-escudo { from { opacity: .9 } to { opacity: .35 } }
.esp-escudo { animation: esp-escudo .5s ease-in-out infinite alternate }
@media (prefers-reduced-motion: reduce) { .esp-llama, .esp-giro, .esp-titila, .esp-golpe, .esp-escudo { animation: none } }
`;

/** Feedback háptico: solo si el navegador lo soporta (Android/Chrome; iOS lo ignora). */
function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

/** ¿Es un celular o tablet? (pantalla táctil como entrada principal o disponible). */
const esTactil = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

/**
 * iOS 13+ exige pedir permiso a los sensores dentro de un gesto del usuario (clic).
 * Se llama UNA sola vez y sin ningún await previo (mismo patrón probado en «Fútbol del saber»).
 * Devuelve { estado: 'ok' | 'denegado' | 'gesto' | 'inseguro', detalle? }.
 */
function pedirPermisoSensores() {
  if (typeof window === 'undefined') return Promise.resolve({ estado: 'denegado' });
  if (window.isSecureContext === false) return Promise.resolve({ estado: 'inseguro' });
  const O = window.DeviceOrientationEvent;
  const M = window.DeviceMotionEvent;
  const C = O && typeof O.requestPermission === 'function' ? O : M && typeof M.requestPermission === 'function' ? M : null;
  if (!C) return Promise.resolve({ estado: 'ok' }); // Android y otros: no piden permiso
  try {
    return C.requestPermission().then(
      (r) => ({ estado: r === 'granted' ? 'ok' : 'denegado' }),
      // NotAllowedError: Safari no consideró el toque como gesto del usuario
      (e) => ({ estado: 'gesto', detalle: e?.message || String(e) }),
    );
  } catch (e) {
    return Promise.resolve({ estado: 'gesto', detalle: e?.message || String(e) });
  }
}

/** Comprueba que el giroscopio envía lecturas reales (algunos equipos tardan en emitir la primera). */
function detectarSensores(espera = 2500) {
  return new Promise((resolver) => {
    if (!esTactil() || !('DeviceOrientationEvent' in window)) return resolver(false);
    let listo = false;
    const fin = (v) => {
      if (listo) return;
      listo = true;
      window.removeEventListener('deviceorientation', oir);
      window.removeEventListener('devicemotion', oirMov);
      resolver(v);
    };
    const oir = (e) => e.beta != null && e.gamma != null && fin(true);
    // Si llega el acelerómetro pero aún no la orientación, se espera un poco más a esta.
    const oirMov = (e) => e.accelerationIncludingGravity?.x != null && setTimeout(() => fin(false), 1500);
    window.addEventListener('deviceorientation', oir);
    window.addEventListener('devicemotion', oirMov);
    setTimeout(() => fin(false), espera);
  });
}

/** Brave bloquea los sensores de movimiento con sus escudos (protección anti-rastreo). */
const esBrave = () => typeof navigator !== 'undefined' && !!navigator.brave;

/** Explica por qué no se usan los sensores en un celular/tablet. */
const MOTIVOS = {
  inseguro: 'Tu navegador bloquea el giroscopio porque la página no es segura (http). Ábrela con https para inclinar.',
  denegado:
    'El navegador no dio permiso para los sensores de movimiento. En iPhone/iPad: cierra Safari por completo (desliza la app hacia arriba en el selector), vuelve a abrir la página y toca «Activar giroscopio» → «Permitir». Si no aparece el aviso: Ajustes › Apps › Safari › Avanzado › Datos de sitios web, borra este sitio y vuelve a intentar.',
  brave:
    'Brave bloquea el giroscopio con sus escudos. Toca el ícono del león (Shields) junto a la dirección, desactiva los escudos para este sitio, recarga la página y toca «Activar giroscopio». En Android también puedes ir a Configuración › Configuración de sitios › Sensores de movimiento › Permitir. O abre la página en Chrome o Safari.',
  gesto: 'El navegador no mostró el aviso de permiso. Toca «Activar giroscopio» y elige «Permitir».',
  sinsensor: 'No se recibieron lecturas del giroscopio en este equipo.',
};

const anguloPantalla = () => (typeof screen !== 'undefined' && screen.orientation ? screen.orientation.angle : Number(window.orientation) || 0);
const reducirMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Contorno irregular de un meteoro (determinista según su id). */
function formaRoca(id) {
  return Array.from({ length: 11 }, (_, k) => {
    const a = (k / 11) * Math.PI * 2;
    const r = RP * (0.93 + 0.09 * Math.sin(id * 12.9898 + k * 78.233));
    return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
}

export default function EsquivaAtrapa({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [fase, setFase] = useState('inicio'); // inicio | detectando | juego | fin
  const [modo, setModo] = useState('teclado'); // sensor | teclado (dedo/teclas)
  const [motivo, setMotivo] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const tactil = useMemo(esTactil, []);
  const uid = useId().replace(/:/g, '');
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('preparar'); // preparar | jugar | pausa
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [piezasVista, setPiezasVista] = useState([]); // { id, x, opcion } (la posición y va por refs)
  const [efectos, setEfectos] = useState([]); // chispas { id, x, y, tipo }
  const [celebrar, setCelebrar] = useState(false);
  const [golpe, setGolpe] = useState(0); // contador para reiniciar el parpadeo del cohete
  const [escudo, setEscudo] = useState(false);
  const [confeti, setConfeti] = useState(0);
  const [partida, setPartida] = useState(0);
  const [totales, setTotales] = useState({ choques: 0, esquivadas: 0 });

  const ronda = rondas[i];

  // Estado de la simulación en refs (60 veces por segundo sin re-renderizar React)
  const piezas = useRef([]); // { id, x, y, vel, opcion }
  const nave = useRef({ x: W / 2, vx: 0 });
  const entradaTilt = useRef(0); // -1..1
  const teclas = useRef(new Set());
  const dedo = useRef(null); // x del dedo/ratón en coordenadas del tablero
  const base = useRef(null);
  const lectura = useRef(null);
  const inicioCalib = useRef(0);
  const sinCorrecta = useRef(1);
  const proxima = useRef(0); // instante (ms) de la próxima aparición
  const invulnerable = useRef(0);
  const choquesRonda = useRef(0);
  const siguienteId = useRef(1);
  const nodos = useRef(new Map()); // id → <g> del meteoro
  const naveNodo = useRef(null);
  const cielo = useRef(null);
  const svg = useRef(null);
  const timers = useRef(new Set());
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const rondaRef = useRef({ ronda, i, total: rondas.length });
  rondaRef.current = { ronda, i, total: rondas.length };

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

  const chispa = (x, y, tipo, texto) => {
    const id = siguienteId.current++;
    setEfectos((l) => [...l, { id, x, y, tipo, texto }]);
    programar(() => setEfectos((l) => l.filter((e) => e.id !== id)), 900);
  };

  /** Limpia el cielo y da un respiro antes de que caiga el primer meteoro. */
  const iniciarRonda = () => {
    piezas.current = [];
    setPiezasVista([]);
    sinCorrecta.current = 1; // la correcta sale entre los dos primeros meteoros
    choquesRonda.current = 0;
    ponerEstado('preparar');
    programar(() => {
      proxima.current = performance.now();
      ponerEstado('jugar');
    }, PREPARAR);
  };

  // Eventos del juego (se reasignan en cada render para leer el estado más reciente)
  const eventos = useRef({});
  eventos.current = {
    atrapar(p) {
      ponerEstado('pausa');
      const nuevaRacha = racha + 1;
      const ganados = puntosAtrapada({ choques: choquesRonda.current, racha: nuevaRacha });
      sonar('moneda');
      programar(() => sonar('correcto'), 160);
      vibrar([60, 40, 120]);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((n) => n + ganados);
      setAciertos((a) => a + 1);
      setConfeti((c) => c + 1);
      setCelebrar(true);
      chispa(p.x, NY - 30, 'ok', '¡Bien!');
      piezas.current = [];
      setPiezasVista([]);
      setAviso({ tipo: 'ok', texto: `¡Muy bien!${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      programar(
        () => {
          setCelebrar(false);
          setAviso(null);
          if (i + 1 >= rondas.length) setFase('fin');
          else {
            setI(i + 1);
            iniciarRonda();
          }
        },
        ronda.explicacion ? 2800 : 2000,
      );
    },
    chocar(p) {
      invulnerable.current = performance.now() + INVULNERABLE;
      choquesRonda.current += 1;
      setTotales((t) => ({ ...t, choques: t.choques + 1 }));
      sonar('choque');
      vibrar([100, 50, 100]);
      setRacha(0);
      setGolpe((g) => g + 1);
      setEscudo(true);
      programar(() => setEscudo(false), INVULNERABLE);
      chispa(p.x, p.y, 'mal');
      piezas.current = piezas.current.filter((q) => q.id !== p.id);
      setPiezasVista((l) => l.filter((q) => q.id !== p.id));
      const v = vidas - 1;
      setVidas(v);
      if (v <= 0) {
        ponerEstado('pausa');
        setAviso({ tipo: 'mal', texto: '¡Se acabaron las vidas!' });
        programar(() => setFase('fin'), 1300);
      } else {
        setAviso({ tipo: 'mal', texto: '¡Ay! Esa no era. ¡Esquívala!' });
        programar(() => setAviso((a) => (a?.tipo === 'mal' ? null : a)), 1600);
      }
    },
    escapar(p, esCorrecta) {
      if (esCorrecta) {
        sinCorrecta.current = 2; // vuelve a caer enseguida
        sonar('paso');
        setAviso({ tipo: 'info', texto: '¡Se escapó la correcta! Ya vuelve a caer.' });
        programar(() => setAviso((a) => (a?.tipo === 'info' ? null : a)), 1800);
      } else {
        setPuntos((n) => n + 10);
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
    if (fase !== 'juego') return undefined;
    const quieto = reducirMovimiento();
    let raf;
    let anterior = performance.now();
    let desfaseCielo = 0;
    const cuadro = (t) => {
      const dt = Math.min(0.032, (t - anterior) / 1000); // sin saltos tras volver de otra pestaña
      anterior = t;
      const { ronda: r, i: idx, total } = rondaRef.current;

      // Entrada: teclas > dedo > inclinación
      const k = teclas.current;
      const dir = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0);
      let objetivo = 0;
      if (dir) objetivo = dir * VEL_NAVE;
      else if (dedo.current != null) objetivo = velocidadHaciaDedo(nave.current.x, dedo.current);
      else objetivo = entradaTilt.current * VEL_NAVE;
      nave.current = moverNave(nave.current, objetivo, dt);
      const inclinacion = Math.max(-16, Math.min(16, nave.current.vx * 0.035));
      naveNodo.current?.setAttribute('transform', `translate(${nave.current.x.toFixed(1)} ${NY}) rotate(${inclinacion.toFixed(1)})`);

      // Estrellas que pasan (sensación de vuelo)
      if (!quieto && cielo.current) {
        desfaseCielo = (desfaseCielo + dt * 22) % H;
        cielo.current.setAttribute('transform', `translate(0 ${desfaseCielo.toFixed(1)})`);
      }

      if (estadoRef.current === 'jugar' && r) {
        // ¿Cae un meteoro nuevo?
        if (t >= proxima.current) {
          const plan = planificarAparicion({ piezas: piezas.current, n: r.opciones.length, correcta: r.correcta, sinCorrecta: sinCorrecta.current });
          if (plan) {
            const nueva = { id: siguienteId.current++, ...plan, vel: velocidadCaida(idx, total) };
            piezas.current = [...piezas.current, nueva];
            sinCorrecta.current = plan.opcion === r.correcta ? 0 : sinCorrecta.current + 1;
            proxima.current = t + intervaloAparicion(idx, total) * 1000;
            setPiezasVista(piezas.current.map(({ id, x, opcion }) => ({ id, x, opcion })));
          } else proxima.current = t + 250;
        }

        // Caída y choques
        const { piezas: quedan, escapadas } = caerPiezas(piezas.current, dt);
        piezas.current = quedan;
        for (const p of quedan) nodos.current.get(p.id)?.setAttribute('transform', `translate(${p.x} ${p.y.toFixed(1)})`);
        for (const p of quedan) {
          if (estadoRef.current !== 'jugar') break;
          const esCorrecta = p.opcion === r.correcta;
          if (!tocaNave(p, nave.current.x, esCorrecta)) continue;
          if (esCorrecta) eventos.current.atrapar(p);
          else if (t >= invulnerable.current) eventos.current.chocar(p);
        }
        if (escapadas.length && estadoRef.current === 'jugar') {
          for (const p of escapadas) eventos.current.escapar(p, p.opcion === r.correcta);
          const ids = new Set(escapadas.map((p) => p.id));
          setPiezasVista((l) => l.filter((q) => !ids.has(q.id)));
        }
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase]);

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
    setMotivo(hay ? null : r === 'inseguro' ? r : esBrave() ? 'brave' : r === 'ok' ? 'sinsensor' : r);
    setDetalle(hay ? null : d || null);
    setModo(hay ? 'sensor' : 'teclado');
    return hay;
  };

  const empezar = async () => {
    await activarSensores();
    nave.current = { x: W / 2, vx: 0 };
    setFase('juego');
    iniciarRonda();
  };

  const reiniciar = () => {
    cancelarTodo();
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setAviso(null);
    setEfectos([]);
    setCelebrar(false);
    setEscudo(false);
    setTotales({ choques: 0, esquivadas: 0 });
    setPartida((n) => n + 1);
    nave.current = { x: W / 2, vx: 0 };
    invulnerable.current = 0;
    setFase('juego');
    iniciarRonda();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio' || fase === 'detectando')
    return (
      <InicioJuego
        icono={Rocket}
        titulo={actividad.titulo || 'Atrapa en el espacio'}
        instruccion={actividad.instruccion || 'Inclina la tablet para mover tu cohete. ¡Atrapa la respuesta correcta y esquiva las demás!'}
        color="#4338ca"
        reglas={['3 vidas', 'Atrapa la correcta', 'Esquiva las demás']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Atrapaste ${aciertos} ${aciertos === 1 ? 'respuesta' : 'respuestas'}!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, modo, mejorRacha, choques: totales.choques, esquivadas: totales.esquivadas } })}
      />
    );

  const mensajeBase =
    estado === 'preparar' ? '¡Prepárate! Ya caen los meteoros…' : 'Atrapa la respuesta correcta y esquiva las demás.';

  return (
    <div className="tarjeta overflow-hidden inf-espacio" key={partida}>
      <style>{ESTILOS_INFANTIL}</style>
      <style>{CSS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha}>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        {modo === 'sensor' ? (
          <span className="chip bg-sky-100 text-sky-800">
            <Smartphone className="size-4" aria-hidden="true" /> Inclina a los lados para mover el cohete
          </span>
        ) : tactil ? null : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> Flechas ← → o A / D · o arrastra con el ratón
          </span>
        )}
        {modo === 'sensor' && (
          <button type="button" className="min-h-8 font-extrabold text-marca-700 underline" onClick={() => setModo('teclado')}>
            Usar el dedo
          </button>
        )}
        {modo === 'sensor' && (
          <button
            type="button"
            className="min-h-8 font-extrabold text-marca-700 underline"
            onClick={() => {
              base.current = null; // la postura actual será la nueva posición «neutra»
              inicioCalib.current = 0;
            }}
          >
            Recalibrar
          </button>
        )}
        {modo !== 'sensor' && tactil && motivo !== 'inseguro' && (
          <button type="button" className="chip bg-marca-50 whitespace-nowrap text-marca-700 ring-1 ring-marca-200" onClick={activarSensores}>
            <Smartphone className="size-4" aria-hidden="true" /> Activar giroscopio
          </button>
        )}
      </Marcador>

      <div className="inf-cinta mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      {modo !== 'sensor' && tactil && motivo && (
        <AvisoSensor texto={MOTIVOS[motivo]} detalle={detalle} extra="Mientras tanto, puedes jugar deslizando el dedo." />
      )}

      <div className="escenario relative touch-none select-none [--ratio:0.72] [--reservado:18rem]">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none rounded-3xl shadow-inner ring-4 ring-indigo-950/30 select-none dark:ring-indigo-300/20"
          role="img"
          aria-label={`Espacio con tu cohete. Pregunta: ${ronda.pregunta}. Opciones: ${ronda.opciones.join(', ')}.`}
          {...bindArrastre()}
        >
          <defs>
            <linearGradient id={`${uid}-cielo`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0b1033" />
              <stop offset=".6" stopColor="#1e1b4b" />
              <stop offset="1" stopColor="#312e81" />
            </linearGradient>
            <radialGradient id={`${uid}-planeta`} cx=".35" cy=".35" r=".75">
              <stop offset="0" stopColor="#5eead4" />
              <stop offset="1" stopColor="#0f766e" />
            </radialGradient>
            {COLORES.map((c, n) => (
              <linearGradient key={c} id={`${uid}-estela-${n}`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor={c} stopOpacity=".75" />
                <stop offset=".45" stopColor="#fde68a" stopOpacity=".45" />
                <stop offset="1" stopColor="#fde68a" stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>

          {/* Cielo, planeta y estrellas */}
          <rect width={W} height={H} fill={`url(#${uid}-cielo)`} />
          <g opacity=".9">
            <circle cx={W - 46} cy={92} r={30} fill={`url(#${uid}-planeta)`} />
            <ellipse cx={W - 46} cy={92} rx={48} ry={10} fill="none" stroke="#fcd34d" strokeWidth="3" transform={`rotate(-18 ${W - 46} 92)`} opacity=".85" />
            <circle cx={38} cy={200} r={12} fill="#c7d2fe" opacity=".35" />
          </g>
          <g ref={cielo}>
            {[0, -H].map((dy) => (
              <g key={dy} transform={`translate(0 ${dy})`}>
                {ESTRELLAS.map((s, n) => (
                  <circle key={n} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" opacity={s.o} className={s.titila ? 'esp-titila' : undefined} />
                ))}
              </g>
            ))}
          </g>
          {/* Suelo lunar bajo el cohete */}
          <path d={`M0 ${H - 18} Q ${W * 0.25} ${H - 30} ${W / 2} ${H - 20} T ${W} ${H - 22} V ${H} H 0 Z`} fill="#1e1b4b" opacity=".85" />

          {/* Meteoros con las opciones */}
          {piezasVista.map((p) => {
            const color = COLORES[p.opcion % COLORES.length];
            const texto = ronda.opciones[p.opcion] ?? '';
            const ajuste = ajustarEtiqueta(texto, RP * 1.38, { altoMax: RP * 1.05, min: 9, max: 20 });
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
                <path d={`M${-RP * 0.72} ${-RP * 0.15} L0 ${-RP * 2.5} L${RP * 0.72} ${-RP * 0.15} Z`} fill={`url(#${uid}-estela-${p.opcion % COLORES.length})`} />
                <g className="esp-giro">
                  <polygon points={formaRoca(p.id)} fill="#57534e" stroke={color} strokeWidth="4" strokeLinejoin="round" />
                  <circle cx={-RP * 0.62} cy={RP * 0.5} r={4} fill="#3f3a36" />
                  <circle cx={RP * 0.66} cy={-RP * 0.42} r={3} fill="#3f3a36" />
                </g>
                <circle r={RP * 0.8} fill="#ffffff" stroke={color} strokeWidth="3" />
                <text
                  y={-((ajuste.lineas.length - 1) * interlinea) / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#0f172a"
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
          <g ref={naveNodo} transform={`translate(${W / 2} ${NY})`}>
            <g key={golpe} className={golpe ? 'esp-golpe' : undefined}>
              {escudo && <circle r="44" fill="#93c5fd" fillOpacity=".15" stroke="#93c5fd" strokeWidth="3" strokeDasharray="6 5" className="esp-escudo" />}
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
        </svg>

        {efectos.map((e) => (
          <Chispas key={e.id} x={`${(e.x / W) * 100}%`} y={`${(e.y / H) * 100}%`} color={e.tipo === 'ok' ? '#22c55e' : '#ef4444'} texto={e.texto} />
        ))}

        {celebrar && (
          <div className="pointer-events-none absolute inset-x-0 top-[36%] flex justify-center" aria-hidden="true">
            <span className="gol-texto text-5xl font-black tracking-tight text-[#FACC15] sm:text-6xl">¡Atrapada!</span>
          </div>
        )}

        {estado === 'preparar' && (
          <div className="pointer-events-none absolute inset-x-0 top-[30%] flex justify-center" aria-hidden="true">
            <span className="animate-pop rounded-2xl bg-[#ffffff] px-5 py-3 text-2xl font-black text-indigo-900 shadow-lg">¡Prepárate! 🚀</span>
          </div>
        )}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : aviso?.tipo === 'info' ? 'text-amber-600' : 'text-suave'}`}
      >
        {aviso?.texto || mensajeBase}
      </p>
    </div>
  );
}

const ESTILOS_INFANTIL = `
/* Estilo infantil (índigo): fondo suave, cinta de la pregunta de color fuerte, chips amarillos, escena con borde y botones que se hunden. */
.tarjeta.inf-espacio, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-espacio { background: linear-gradient(160deg, #eef2ff 0%, #e0f2fe 60%, #ede9fe 100%) !important; border: 2px solid #c7d2fe !important; }
:root.oscuro .tarjeta.inf-espacio, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-espacio { background: linear-gradient(160deg, #1b1d36 0%, #15253a 60%, #211b3a 100%) !important; border-color: #3730a3 !important; }
.inf-espacio .inf-cinta { align-items: center; background: #4f46e5; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #3730a3; padding: .45rem .7rem; }
.inf-espacio .inf-cinta h2 { color: #fff; }
.inf-espacio .inf-cinta > button { background: #fff; color: #4f46e5; }
.inf-espacio > .mb-3.space-y-2 .tabular-nums, .inf-espacio .chip:not(button) { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; font-weight: 900; }
.inf-espacio > .mb-3.space-y-2 .tabular-nums { padding: .05rem .6rem; }
.inf-espacio > .mb-3.space-y-2 > div > div:first-child { flex: 1 1 auto; white-space: normal; }
.inf-espacio > .mb-3.space-y-2 > div > div:first-child .chip { white-space: normal; }
.inf-espacio .chip:not(button) :is(span, svg) { color: inherit; }
.inf-espacio :is(button.underline, button.chip, .mb-3.space-y-2 button) { --k: #4f46e5; display: inline-flex; align-items: center; gap: .3rem; padding: .25rem .7rem; border: 2px solid var(--k); border-radius: 999px; background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--k); font-weight: 900; text-decoration: none; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); transition: transform .1s, box-shadow .1s; }
.inf-espacio .mb-3.space-y-2 button { padding: 0; justify-content: center; border-radius: .9rem; }
:root.oscuro .inf-espacio :is(button.underline, button.chip, .mb-3.space-y-2 button) { color: #a5b4fc; border-color: #a5b4fc; }
.inf-espacio :is(button.underline, button.chip, .mb-3.space-y-2 button):hover { transform: translateY(-1px); }
.inf-espacio :is(button.underline, button.chip, .mb-3.space-y-2 button):active { transform: translateY(2px); box-shadow: none; }
.inf-espacio .escenario { border: 2px solid #818cf8; border-radius: 1.6rem; box-shadow: 0 11px 24px -9px #4338ca; }
:root.oscuro .inf-espacio .escenario { border-color: #4338ca; box-shadow: 0 11px 24px -9px #3730a3; }
.inf-espacio [role="status"].text-suave, .inf-espacio [role="status"] .text-suave { color: #4338ca; }
:root.oscuro .inf-espacio [role="status"].text-suave, :root.oscuro .inf-espacio [role="status"] .text-suave { color: #a5b4fc; }
@media (max-width: 640px) {
  .tarjeta.inf-espacio, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-espacio { padding: .5rem !important; border-width: 2px !important; }
  .inf-espacio .escenario { border-width: 2px; border-radius: 1.25rem; box-shadow: 0 9px 20px -7px #4338ca; }
  .inf-espacio .inf-cinta { padding: .35rem .5rem; }
}
`;
