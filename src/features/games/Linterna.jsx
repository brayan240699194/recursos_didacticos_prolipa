import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useGesture } from '@use-gesture/react';
import { Flame, Flashlight, Hand, Keyboard } from 'lucide-react';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import Confetti from '../../components/ui/Confetti.jsx';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from './etiquetas.js';
import {
  ESCENA_LINTERNA,
  RADIO_LUZ,
  avanzarRevelado,
  caminoTutorial,
  duracionBateria,
  factorLuzAmbiente,
  gastarBateria,
  limitarLuz,
  moverLuz,
  objetoBajoLuz,
  posicionesObjetos,
  puntosLinterna,
} from './linterna.js';

// Linterna en la oscuridad (1.º de Básica)
// Una habitación a oscuras esconde un objeto por cada respuesta. El niño mueve el haz de la linterna
// con el dedo / ratón (o las flechas) y deja la luz quieta ~1,2 s sobre la respuesta correcta para
// revelarla (Enter/Espacio también elige lo iluminado). La pila se gasta: si se acaba, se pierde una vida.
// Mejora progresiva: con AmbientLightSensor, en una habitación oscura el haz alumbra más.
//
// { tipo: "linterna", titulo?, instruccion?, segundosBateria?,
//   rondas: [{ pregunta, opciones: ["⬆️ Avanzar", "🔄 Girar"], correcta: 0, explicacion? }] }

const { ancho: W, alto: H } = ESCENA_LINTERNA;
const CENTRO = { x: W / 2, y: H / 2 };
const ANILLO_R = 46;
const ANILLO_C = 2 * Math.PI * ANILLO_R;
const DEDO_Y = 34; // en táctil el haz va un poco por encima del dedo, para que el dedo no tape la etiqueta
const DURACION_TUTORIAL = 4.5; // s que la mano enseña a mover la luz (o hasta que el niño toque)
const PARPADEO = 1200; // ms de parpadeo cuando se acaba la pila (3 parpadeos: menos de 3 destellos por segundo)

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

/**
 * Sensor de luz ambiente (Generic Sensor API). Casi ningún navegador lo trae: todo va en try/catch
 * y, si algo falla, simplemente no se usa. Devuelve una función para detenerlo.
 */
function iniciarSensorLuz(alLeer, alFallar) {
  let sensor = null;
  let parado = false;
  const parar = () => {
    parado = true;
    try {
      sensor?.stop();
    } catch {
      /* nada */
    }
  };
  try {
    const S = typeof window !== 'undefined' ? window.AmbientLightSensor : null;
    if (typeof S !== 'function') return parar;
    const arrancar = () => {
      if (parado) return;
      try {
        sensor = new S({ frequency: 2 });
        sensor.addEventListener('reading', () => {
          const lux = Number(sensor.illuminance);
          if (Number.isFinite(lux)) alLeer(lux);
        });
        sensor.addEventListener('error', () => {
          alFallar();
          parar();
        });
        sensor.start();
      } catch {
        alFallar();
      }
    };
    const permisos = navigator.permissions?.query?.({ name: 'ambient-light-sensor' });
    if (permisos && typeof permisos.then === 'function') {
      permisos.then(
        (r) => (r.state === 'denied' ? alFallar() : arrancar()),
        () => arrancar(),
      );
    } else arrancar();
  } catch {
    alFallar();
  }
  return parar;
}

export default function Linterna({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const segundosPila = duracionBateria(actividad);
  const uid = useId().replace(/:/g, '');
  const tactil = useMemo(esTactil, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('buscar'); // buscar | encendida | apagada | pausa
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [pilasAgotadas, setPilasAgotadas] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'pila', texto }
  const [confeti, setConfeti] = useState(0);
  const [objetos, setObjetos] = useState([]);
  const [descartados, setDescartados] = useState([]);
  const [elegido, setElegido] = useState(null); // índice del objeto correcto revelado
  const [iluminado, setIluminado] = useState(-1);
  const [pocaPila, setPocaPila] = useState(false);
  const [parpadeo, setParpadeo] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const [sensorActivo, setSensorActivo] = useState(false);
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];

  // Simulación en refs: el bucle de animación las lee/escribe 60 veces por segundo sin re-renderizar.
  const luz = useRef({ ...CENTRO });
  const objetivo = useRef({ ...CENTRO });
  const movida = useRef(false); // el revelado solo cuenta cuando el estudiante ya movió la luz
  const teclas = useRef(new Set());
  const bateria = useRef(1);
  const progresos = useRef([]);
  const tercios = useRef([]);
  const ilumRef = useRef(-1);
  const estadoRef = useRef(estado);
  const descartadosRef = useRef([]);
  const vidasRef = useRef(3);
  const tutorialRef = useRef({ activo: false, t: 0 });
  const factor = useRef(1);
  const factorSensor = useRef(1);
  const apagada = useRef(false);
  const pocaPilaRef = useRef(false);
  const svg = useRef(null);
  const hazMascara = useRef(null);
  const hazLuz = useRef(null);
  const mano = useRef(null);
  const anillos = useRef([]);
  const pilaBarra = useRef(null);
  const pilaMedidor = useRef(null);
  const timers = useRef(new Set());
  const objetosRef = useRef(objetos);
  objetosRef.current = objetos;

  const cambiarEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** Pila llena, luz en el centro y revelados a cero (nueva ronda o ronda repetida). */
  const recargar = () => {
    bateria.current = 1;
    luz.current = { ...CENTRO };
    objetivo.current = { ...CENTRO };
    movida.current = false;
    progresos.current = progresos.current.map(() => 0);
    tercios.current = tercios.current.map(() => 0);
    ilumRef.current = -1;
    apagada.current = false;
    pocaPilaRef.current = false;
    setPocaPila(false);
    setIluminado(-1);
    setParpadeo(false);
  };

  const prepararRonda = (indice, conTutorial = false) => {
    const r = rondas[indice];
    if (!r) return;
    const objs = posicionesObjetos(r.opciones.length);
    setObjetos(objs);
    objetosRef.current = objs;
    progresos.current = objs.map(() => 0);
    tercios.current = objs.map(() => 0);
    descartadosRef.current = [];
    setDescartados([]);
    setElegido(null);
    recargar();
    tutorialRef.current = { activo: conTutorial, t: 0 };
    setTutorial(conTutorial);
    cambiarEstado('buscar');
  };

  const terminarTutorial = () => {
    if (!tutorialRef.current.activo) return;
    tutorialRef.current = { activo: false, t: 0 };
    setTutorial(false);
  };

  const siguiente = () => {
    setAviso(null);
    if (i + 1 >= rondas.length) setFase('fin');
    else {
      setI(i + 1);
      prepararRonda(i + 1);
    }
  };

  /** La luz reveló un objeto (o se pulsó Enter/Espacio sobre él). */
  const elegir = useRef(() => {});
  elegir.current = (k) => {
    if (estadoRef.current !== 'buscar' || k < 0 || descartadosRef.current.includes(k)) return;
    terminarTutorial();
    if (k === ronda.correcta) {
      cambiarEstado('encendida');
      const nuevaRacha = racha + 1;
      const ganados = puntosLinterna({ bateria: bateria.current, racha: nuevaRacha });
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setElegido(k);
      setConfeti((c) => c + 1);
      sonar('luz');
      esperar(() => sonar('correcto'), 140);
      vibrar([40, 30, 90]);
      const extra = [bateria.current > 0.6 && '¡con pila de sobra!', nuevaRacha > 1 && `${nuevaRacha} seguidos`].filter(Boolean);
      setAviso({ tipo: 'ok', texto: `¡Lo encontraste! +${ganados}${extra.length ? ` · ${extra.join(' · ')}` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      esperar(siguiente, ronda.explicacion ? 2600 : 2000);
    } else {
      const v = vidasRef.current - 1;
      vidasRef.current = v;
      setVidas(v);
      setRacha(0);
      setFallos((f) => f + 1);
      descartadosRef.current = [...descartadosRef.current, k];
      setDescartados(descartadosRef.current);
      progresos.current[k] = 0;
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setAviso({ tipo: 'mal', texto: v > 0 ? `«${ronda.opciones[k]}» no es. ¡Sigue buscando!` : '¡Se acabaron las vidas!' });
      if (v <= 0) {
        cambiarEstado('pausa');
        esperar(() => setFase('fin'), 1300);
      } else esperar(() => setAviso((a) => (a?.tipo === 'mal' ? null : a)), 1800);
    }
  };

  /** Se acabó la pila: parpadea, se apaga, vida menos y se repite la ronda con pila llena. */
  const agotar = useRef(() => {});
  agotar.current = () => {
    if (estadoRef.current !== 'buscar') return;
    cambiarEstado('apagada');
    setParpadeo(true);
    sonar('choque');
    vibrar([60, 40, 60, 40, 200]);
    setAviso({ tipo: 'pila', texto: '¡Oh, no! Se acabó la pila.' });
    esperar(() => {
      setParpadeo(false);
      apagada.current = true;
      const v = vidasRef.current - 1;
      vidasRef.current = v;
      setVidas(v);
      setRacha(0);
      setPilasAgotadas((n) => n + 1);
      if (v <= 0) {
        setAviso({ tipo: 'mal', texto: '¡Se acabaron las vidas!' });
        esperar(() => setFase('fin'), 1200);
        return;
      }
      esperar(() => {
        recargar();
        sonar('luz');
        setAviso({ tipo: 'pila', texto: '¡Pila nueva! Inténtalo otra vez.' });
        cambiarEstado('buscar');
        esperar(() => setAviso((a) => (a?.tipo === 'pila' ? null : a)), 1800);
      }, 900);
    }, PARPADEO);
  };

  // ---------- Sensor de luz ambiente (opcional) ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const parar = iniciarSensorLuz(
      (lux) => {
        factorSensor.current = factorLuzAmbiente(lux);
        setSensorActivo(true);
      },
      () => {
        factorSensor.current = 1;
        setSensorActivo(false);
      },
    );
    return () => {
      parar();
      factorSensor.current = 1;
    };
  }, [fase]);

  // ---------- Teclado: flechas / WASD mueven la luz, Enter / Espacio eligen lo iluminado ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const MAPA = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select, button, a')) return;
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') {
        e.preventDefault();
        if (!e.repeat) elegir.current(ilumRef.current);
        return;
      }
      const t = MAPA[e.code];
      if (t) {
        e.preventDefault();
        terminarTutorial();
        teclas.current.add(t);
      }
    };
    const arriba = (e) => {
      const t = MAPA[e.code];
      if (t) teclas.current.delete(t);
    };
    const soltar = () => teclas.current.clear();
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

  // ---------- Bucle de animación ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const quieto = reduceMovimiento();
    let raf;
    let anterior = performance.now();
    let ultimoMedidor = -1;
    const cuadro = (t) => {
      const dt = Math.min(0.05, (t - anterior) / 1000); // si la pestaña estuvo oculta no se gasta la pila de golpe
      anterior = t;
      const est = estadoRef.current;
      const tut = tutorialRef.current;

      // 1) Mover la luz
      if (tut.activo) {
        tut.t += dt;
        if (!quieto) objetivo.current = limitarLuz(caminoTutorial(tut.t));
        if (tut.t >= DURACION_TUTORIAL) {
          tutorialRef.current = { activo: false, t: 0 };
          setTutorial(false);
          objetivo.current = { ...CENTRO }; // la luz vuelve al centro (ahí no hay objetos)
        }
      } else if (est === 'buscar') {
        const k = teclas.current;
        const dir = { x: (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), y: (k.has('d') ? 1 : 0) - (k.has('u') ? 1 : 0) };
        if (dir.x || dir.y) {
          objetivo.current = moverLuz(objetivo.current, dir, dt);
          movida.current = true;
        }
      }
      const seguir = Math.min(1, dt * (tut.activo ? 6 : 16));
      luz.current = {
        x: luz.current.x + (objetivo.current.x - luz.current.x) * seguir,
        y: luz.current.y + (objetivo.current.y - luz.current.y) * seguir,
      };
      factor.current += (factorSensor.current - factor.current) * Math.min(1, dt * 2);
      const escala = apagada.current ? 0 : factor.current;
      const tr = `translate(${luz.current.x.toFixed(1)} ${luz.current.y.toFixed(1)}) scale(${escala.toFixed(3)})`;
      hazMascara.current?.setAttribute('transform', tr);
      hazLuz.current?.setAttribute('transform', tr);
      if (mano.current) mano.current.setAttribute('transform', `translate(${luz.current.x.toFixed(1)} ${(luz.current.y + DEDO_Y).toFixed(1)})`);

      // 2) Pila, detección y revelado (no corren durante el tutorial ni en pausas)
      if (est === 'buscar' && !tut.activo) {
        bateria.current = gastarBateria(bateria.current, dt, segundosPila);
        if (!pocaPilaRef.current && bateria.current < 0.25) {
          pocaPilaRef.current = true;
          setPocaPila(true);
          sonar('paso');
        }
        const ilum = movida.current ? objetoBajoLuz(luz.current, objetosRef.current, descartadosRef.current) : -1;
        if (ilum !== ilumRef.current) {
          ilumRef.current = ilum;
          setIluminado(ilum);
        }
        const r = avanzarRevelado(progresos.current, ilum, dt);
        progresos.current = r.progresos;
        if (ilum >= 0) {
          const tercio = Math.floor(r.progresos[ilum] * 3);
          if (tercio > (tercios.current[ilum] || 0) && tercio < 3) sonar('paso');
          tercios.current[ilum] = tercio;
        }
        tercios.current = tercios.current.map((v, k) => (k === ilum ? v : Math.min(v, Math.floor(progresos.current[k] * 3))));
        if (r.completo >= 0) elegir.current(r.completo);
        else if (bateria.current <= 0) agotar.current();
      }

      // 3) Pintar anillos de revelado y la pila
      progresos.current.forEach((p, k) => {
        const a = anillos.current[k];
        if (!a) return;
        a.setAttribute('stroke-dashoffset', (ANILLO_C * (1 - p)).toFixed(1));
        a.parentNode?.setAttribute('opacity', p > 0.01 && estadoRef.current !== 'encendida' ? '1' : '0');
      });
      if (pilaBarra.current) {
        const b = bateria.current;
        pilaBarra.current.style.width = `${(b * 100).toFixed(1)}%`;
        pilaBarra.current.style.background = b > 0.5 ? '#10b981' : b > 0.25 ? '#f59e0b' : '#e11d48';
      }
      const medida = Math.round(bateria.current * 10) * 10;
      if (medida !== ultimoMedidor && pilaMedidor.current) {
        ultimoMedidor = medida;
        pilaMedidor.current.setAttribute('aria-valuenow', String(medida));
        pilaMedidor.current.setAttribute('aria-valuetext', `Pila al ${medida} %`);
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, segundosPila]);

  // ---------- Puntero (dedo o ratón) ----------
  const puntoSvg = (e) => {
    const s = svg.current;
    if (!s) return null;
    const m = s.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const apuntar = (e) => {
    const p = puntoSvg(e);
    if (!p) return;
    const enDedo = e.pointerType === 'touch' || e.pointerType === 'pen';
    objetivo.current = limitarLuz({ x: p.x, y: enDedo ? p.y - DEDO_Y : p.y });
    movida.current = true;
  };
  // useGesture: onDrag (dedo, lápiz o ratón pulsado; umbral 0 → se apunta ya al tocar) y onMove
  // (solo ratón, sin pulsar: mouseOnly por defecto). El haz se mueve en el bucle rAF con refs.
  const bindLuz = useGesture(
    {
      onDrag: ({ event, first, last }) => {
        if (last) return;
        if (first) terminarTutorial();
        apuntar(event);
      },
      onMove: ({ event, last }) => {
        if (last) return; // fin por pausa del ratón o al salir: la luz se queda donde estaba
        terminarTutorial();
        apuntar(event);
      },
    },
    { drag: { pointer: { capture: true, keys: false } } },
  );

  const empezar = () => {
    setFase('juego');
    prepararRonda(0, true);
  };

  const reiniciar = () => {
    setI(0);
    setVidas(3);
    vidasRef.current = 3;
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setPilasAgotadas(0);
    setAviso(null);
    setPartida((n) => n + 1);
    prepararRonda(0, false);
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Flashlight}
        titulo={actividad.titulo || 'Linterna en la oscuridad'}
        instruccion={actividad.instruccion || 'Mueve la linterna para buscar en la habitación oscura. Deja la luz quieta sobre la respuesta correcta.'}
        color="#b45309"
        reglas={['3 vidas', '🔋 ¡Cuida la pila!', 'Racha = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Encontraste ${aciertos} ${aciertos === 1 ? 'respuesta' : 'respuestas'} en la oscuridad!`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { puntos, mejorRacha, fallos, pilasAgotadas, sensorLuz: sensorActivo, segundosPila },
          })
        }
      />
    );

  const encendida = estado === 'encendida';
  const textoIluminado = iluminado >= 0 && ronda.opciones[iluminado];
  const mensaje =
    aviso?.texto ||
    (tutorial
      ? tactil
        ? 'Mira: arrastra el dedo para mover la luz.'
        : 'Mira: mueve el ratón o usa las flechas para mover la luz.'
      : textoIluminado
        ? `Revelando «${textoIluminado}»… ¡quieto!`
        : 'Mueve la luz para buscar…');
  const colorMensaje =
    aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : aviso?.tipo === 'pila' ? 'text-amber-700' : textoIluminado ? 'text-amber-700' : 'text-suave';

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        {/* Pila de la linterna */}
        <span className={`flex items-center gap-1.5 ${pocaPila && estado === 'buscar' ? 'lin-alerta' : ''}`}>
          <span aria-hidden="true">🔋</span>
          <span
            ref={pilaMedidor}
            role="meter"
            aria-label="Pila de la linterna"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={100}
            className="relative block h-6 w-20 rounded-lg border-[3px] border-tinta p-0.5"
          >
            <span ref={pilaBarra} className="block h-full rounded-[3px]" style={{ width: '100%', background: '#10b981' }} />
            <span className="absolute top-1/2 -right-[7px] h-2.5 w-1 -translate-y-1/2 rounded-r bg-tinta" aria-hidden="true" />
          </span>
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        {tactil ? (
          <span className="chip bg-violet-100 text-violet-800">
            <Hand className="size-4" aria-hidden="true" /> Mueve la luz con el dedo
          </span>
        ) : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> Ratón o flechas · Enter elige
          </span>
        )}
        {sensorActivo && <span className="chip bg-sky-100 text-sky-800">🌙 Sensor de luz activo</span>}
      </div>

      <div className="escenario relative [--ratio:0.818] [--reservado:18rem]">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full cursor-none touch-none rounded-3xl bg-[#060814] shadow-inner ring-4 ring-amber-900/30 select-none [&_*]:pointer-events-none"
          role="img"
          aria-label={`Habitación oscura con ${objetos.length} objetos escondidos. ${
            textoIluminado ? `La luz alumbra «${textoIluminado}».` : 'La luz no alumbra ningún objeto.'
          }`}
          {...bindLuz()}
        >
          <defs>
            <radialGradient id={`${uid}-hueco`}>
              <stop offset="0" stopColor="#000" />
              <stop offset=".55" stopColor="#000" />
              <stop offset=".8" stopColor="#555" />
              <stop offset="1" stopColor="#fff" />
            </radialGradient>
            <radialGradient id={`${uid}-calido`}>
              <stop offset="0" stopColor="#fff3c4" stopOpacity=".38" />
              <stop offset=".6" stopColor="#ffd166" stopOpacity=".16" />
              <stop offset="1" stopColor="#ffb703" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-foco`} cx=".5" cy=".1" r=".9">
              <stop offset="0" stopColor="#fff7d6" stopOpacity=".5" />
              <stop offset="1" stopColor="#fff7d6" stopOpacity="0" />
            </radialGradient>
            <mask id={`${uid}-mascara`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
              <rect width={W} height={H} fill="#fff" />
              <g ref={hazMascara} transform={`translate(${CENTRO.x} ${CENTRO.y})`}>
                <g className={parpadeo ? 'lin-parpadeo' : undefined}>
                  <circle r={RADIO_LUZ} fill={`url(#${uid}-hueco)`} />
                </g>
              </g>
            </mask>
            <clipPath id={`${uid}-haz`}>
              <circle r={RADIO_LUZ * 0.92} />
            </clipPath>
          </defs>

          <Habitacion encendida={encendida} uid={uid} />

          {/* Objetos escondidos */}
          {objetos.map((o, k) => {
            const descartado = descartados.includes(k);
            const ajuste = ajustarEtiqueta(ronda.opciones[k], 112, { altoMax: 38, max: 20, min: 10 });
            const interlinea = ajuste.tam * 1.12;
            return (
              <g key={`${i}-${k}`} transform={`translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})`} opacity={descartado ? 0.35 : 1}>
                <g className={elegido === k ? 'lin-salta' : iluminado === k ? 'lin-tiembla' : undefined}>
                  <ObjetoDibujo tipo={o.tipo} />
                </g>
                <rect x="-66" y="8" width="132" height="46" rx="11" fill="#fef3c7" stroke="#92400e" strokeWidth="2.5" />
                <text
                  x="0"
                  y={31 - ((ajuste.lineas.length - 1) * interlinea) / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#3b2508"
                  fontWeight="900"
                  fontSize={ajuste.tam}
                  style={{ pointerEvents: 'none' }}
                >
                  {ajuste.lineas.map((l, n) => (
                    <tspan key={n} x="0" dy={n ? interlinea : 0}>
                      {l}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}

          {/* Oscuridad con el hueco del haz (se desvanece cuando se «enciende la luz») */}
          <rect
            width={W}
            height={H}
            fill="#060814"
            mask={`url(#${uid}-mascara)`}
            style={{ opacity: encendida ? 0 : 0.985, transition: 'opacity .35s ease-out' }}
            pointerEvents="none"
          />

          {/* Sobre la oscuridad: descartados (siempre visibles) y anillos de revelado */}
          {objetos.map((o, k) => (
            <g key={`m-${i}-${k}`} transform={`translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})`} pointerEvents="none">
              {descartados.includes(k) && (
                <g className="lin-pop">
                  <circle cy="-22" r="22" fill="#e11d48" stroke="#ffffff" strokeWidth="3" />
                  <path d="M-9 -31 L9 -13 M9 -31 L-9 -13" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
                </g>
              )}
              <g opacity="0" style={{ transition: 'opacity .15s' }}>
                <circle cy="-22" r={ANILLO_R} fill="none" stroke="#fde68a" strokeOpacity=".25" strokeWidth="7" />
                <circle
                  ref={(el) => {
                    anillos.current[k] = el;
                  }}
                  cy="-22"
                  r={ANILLO_R}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ANILLO_C.toFixed(1)}
                  strokeDashoffset={ANILLO_C.toFixed(1)}
                  transform="rotate(-90 0 -22)"
                />
              </g>
              {elegido === k && (
                <g className="lin-pop">
                  <circle cx="44" cy="-56" r="18" fill="#16a34a" stroke="#ffffff" strokeWidth="3" />
                  <path d="M36 -56 L42 -50 L53 -62" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              )}
            </g>
          ))}

          {/* Haz: brillo cálido y polvo flotando */}
          <g ref={hazLuz} transform={`translate(${CENTRO.x} ${CENTRO.y})`} pointerEvents="none" style={{ opacity: encendida ? 0 : 1, transition: 'opacity .3s' }}>
            <g className={parpadeo ? 'lin-parpadeo' : undefined}>
              <circle r={RADIO_LUZ} fill={`url(#${uid}-calido)`} />
              <circle r={RADIO_LUZ} fill="none" stroke="#ffe08a" strokeOpacity=".18" strokeWidth="2" />
              <g clipPath={`url(#${uid}-haz)`}>
                {POLVO.map((p, n) => (
                  <circle
                    key={n}
                    className="lin-polvo"
                    cx={p.x}
                    cy={p.y}
                    r={p.r}
                    fill="#fff7d6"
                    opacity=".7"
                    style={{ animationDelay: `${p.d}s`, animationDuration: `${p.t}s` }}
                  />
                ))}
              </g>
            </g>
          </g>

          {/* Mano del tutorial */}
          {tutorial && (
            <g ref={mano} transform={`translate(${CENTRO.x} ${CENTRO.y + DEDO_Y})`} pointerEvents="none">
              <ManoDibujo />
            </g>
          )}
        </svg>

        {encendida && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center" aria-hidden="true">
            <span className="lin-titulo rounded-2xl bg-[#FACC15] px-4 py-1.5 text-2xl font-black text-[#0F172A] shadow-lg ring-2 ring-[#0F172A]">💡 ¡Luz encendida!</span>
          </div>
        )}
        {estado === 'apagada' && !parpadeo && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <span className="lin-pop rounded-2xl bg-[#ffffff] px-4 py-2 text-xl font-black text-[#0F172A] shadow-lg">🪫 Sin pila…</span>
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" className={`mt-3 min-h-14 text-center text-lg leading-snug font-black ${colorMensaje}`}>
        {mensaje}
      </p>

      <style>{`
        @keyframes lin-parpadeo { 0%,40%,72% { opacity: 1 } 25%,60%,86%,100% { opacity: 0 } }
        @keyframes lin-desvanece { from { opacity: 1 } to { opacity: 0 } }
        .lin-parpadeo { animation: lin-parpadeo ${PARPADEO}ms steps(1, end) forwards }
        @keyframes lin-polvo { 0% { transform: translate(0, 0); opacity: 0 } 25% { opacity: .8 } 100% { transform: translate(14px, -26px); opacity: 0 } }
        .lin-polvo { animation: lin-polvo 4s ease-in-out infinite; transform-box: fill-box }
        @keyframes lin-tiembla { 0%,100% { transform: rotate(0) } 25% { transform: rotate(-3deg) } 75% { transform: rotate(3deg) } }
        .lin-tiembla { animation: lin-tiembla .45s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 100% }
        @keyframes lin-salta { 0% { transform: translateY(0) scale(1) } 35% { transform: translateY(-14px) scale(1.15) } 70% { transform: translateY(0) scale(.96) } 100% { transform: translateY(0) scale(1) } }
        .lin-salta { animation: lin-salta .6s ease-out 2; transform-box: fill-box; transform-origin: 50% 100% }
        @keyframes lin-pop { 0% { transform: scale(0) } 70% { transform: scale(1.2) } 100% { transform: scale(1) } }
        .lin-pop { animation: lin-pop .35s ease-out both; transform-box: fill-box; transform-origin: center }
        @keyframes lin-titulo { 0% { transform: translateY(-12px) scale(.8); opacity: 0 } 100% { transform: none; opacity: 1 } }
        .lin-titulo { animation: lin-titulo .35s ease-out both }
        @keyframes lin-alerta { 0%,100% { transform: none } 50% { transform: scale(1.12) } }
        .lin-alerta { animation: lin-alerta .7s ease-in-out infinite }
        @keyframes lin-bombilla { 0% { opacity: 0 } 30% { opacity: 1 } 100% { opacity: .85 } }
        .lin-bombilla { animation: lin-bombilla .4s ease-out both }
        @media (prefers-reduced-motion: reduce) {
          .lin-polvo, .lin-tiembla, .lin-salta, .lin-pop, .lin-titulo, .lin-alerta, .lin-bombilla { animation: none }
          .lin-parpadeo { animation: lin-desvanece ${PARPADEO}ms ease-in forwards }
        }
      `}</style>
    </div>
  );
}

/** Motas de polvo dentro del haz (coordenadas relativas al centro de la luz). */
const POLVO = [
  { x: -30, y: 20, r: 1.6, d: 0, t: 4.2 },
  { x: 12, y: 30, r: 1.2, d: 0.8, t: 3.6 },
  { x: 34, y: -6, r: 1.8, d: 1.6, t: 4.8 },
  { x: -10, y: -22, r: 1.1, d: 2.2, t: 3.9 },
  { x: -44, y: -12, r: 1.4, d: 0.4, t: 5.1 },
  { x: 24, y: 42, r: 1, d: 2.8, t: 4.4 },
  { x: 2, y: 4, r: 1.5, d: 1.2, t: 3.4 },
  { x: -22, y: 46, r: 1.2, d: 3.1, t: 4.6 },
  { x: 46, y: 18, r: 1.1, d: 2, t: 5.4 },
];

/** Ático con vigas, tablones, ventana con luna, telarañas y una bombilla que se enciende al acertar. */
function Habitacion({ encendida, uid }) {
  return (
    <g pointerEvents="none">
      {/* Pared de tablones */}
      <rect width={W} height={H} fill="#7a5a3f" />
      {Array.from({ length: 9 }, (_, n) => (
        <rect key={n} x={n * 40} y="0" width="40" height={H - 54} fill={n % 2 ? '#836246' : '#77573c'} stroke="#5b412b" strokeWidth="1" />
      ))}
      {[60, 150, 250, 330].map((y, n) => (
        <circle key={n} cx={n % 2 ? 122 : 242} cy={y} r="2" fill="#4a3322" />
      ))}
      {/* Vigas del techo */}
      <rect width={W} height="20" fill="#4a3322" />
      <path d="M0 20 L60 0 L74 0 L14 20 Z M360 20 L300 0 L286 0 L346 20 Z" fill="#3b281a" />
      {/* Ventanita redonda con luna, entre las columnas de objetos */}
      <g transform={`translate(${W / 2} 150)`}>
        <circle r="17" fill="#1e3a8a" stroke="#4a3322" strokeWidth="4" />
        <circle cx="5" cy="-4" r="7" fill="#fef9c3" />
        <circle cx="9" cy="-6" r="6" fill="#1e3a8a" />
        <path d="M-17 0 H17 M0 -17 V17" stroke="#4a3322" strokeWidth="2.5" />
      </g>
      {/* Telarañas */}
      <g stroke="#e2e8f0" strokeOpacity=".55" strokeWidth="1" fill="none">
        <path d="M0 20 L46 20 M0 20 L0 66 M0 20 L38 52 M14 20 Q12 32 0 34 M28 20 Q24 44 0 48 M42 20 Q36 54 0 60" />
        <path d="M360 20 L314 20 M360 20 L360 66 M360 20 L322 52 M346 20 Q348 32 360 34 M332 20 Q336 44 360 48 M318 20 Q324 54 360 60" />
      </g>
      {/* Suelo de madera y alfombra */}
      <rect y={H - 54} width={W} height="54" fill="#523825" />
      {[H - 40, H - 22].map((y) => (
        <line key={y} x1="0" x2={W} y1={y} y2={y} stroke="#3d2919" strokeWidth="1.5" />
      ))}
      <ellipse cx={W / 2} cy={H - 24} rx="120" ry="16" fill="#9f1239" opacity=".85" />
      <ellipse cx={W / 2} cy={H - 24} rx="104" ry="11" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="6 5" />
      {/* Ratoncito en su agujero */}
      <path d="M318 386 Q330 364 342 386 Z" fill="#1c1209" />
      <circle cx="330" cy="381" r="2" fill="#fde68a" />
      {/* Bombilla del techo */}
      <line x1={W / 2} y1="20" x2={W / 2} y2="56" stroke="#1f2937" strokeWidth="2" />
      <rect x={W / 2 - 6} y="54" width="12" height="9" rx="2" fill="#6b7280" />
      <circle cx={W / 2} cy="74" r="12" fill={encendida ? '#fde047' : '#cbd5e1'} stroke="#78716c" strokeWidth="1.5" />
      {encendida && (
        <g className="lin-bombilla">
          <rect width={W} height={H} fill={`url(#${uid}-foco)`} />
          <circle cx={W / 2} cy="74" r="26" fill="#fde047" opacity=".35" />
        </g>
      )}
    </g>
  );
}

/** Dibujo de cada objeto escondido (centrado en x = 0, apoyado sobre y ≈ 4, encima de la etiqueta). */
function ObjetoDibujo({ tipo }) {
  if (tipo === 'cofre')
    return (
      <g>
        <ellipse cy="5" rx="42" ry="5" fill="#000" opacity=".25" />
        <path d="M-38 -34 Q0 -64 38 -34 Z" fill="#a0522d" stroke="#3f2410" strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="-38" y="-34" width="76" height="38" rx="4" fill="#8b4513" stroke="#3f2410" strokeWidth="2.5" />
        <path d="M-26 -48 V4 M26 -48 V4" stroke="#eab308" strokeWidth="6" />
        <line x1="-38" y1="-34" x2="38" y2="-34" stroke="#3f2410" strokeWidth="3" />
        <rect x="-8" y="-38" width="16" height="16" rx="3" fill="#facc15" stroke="#3f2410" strokeWidth="2" />
        <circle cy="-32" r="2.5" fill="#3f2410" />
        <rect x="-1.2" y="-31" width="2.4" height="5" fill="#3f2410" />
      </g>
    );
  if (tipo === 'caja')
    return (
      <g>
        <ellipse cy="5" rx="40" ry="5" fill="#000" opacity=".25" />
        <rect x="-36" y="-42" width="72" height="46" rx="3" fill="#c8955a" stroke="#6b4423" strokeWidth="2.5" />
        <path d="M-36 -42 L-46 -54 L-4 -54 L0 -42 Z" fill="#dcae74" stroke="#6b4423" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M36 -42 L46 -54 L4 -54 L0 -42 Z" fill="#d6a46a" stroke="#6b4423" strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="-6" y="-42" width="12" height="46" fill="#e9c993" />
        <path d="M-24 -10 V-24 M-29 -19 L-24 -25 L-19 -19 M18 -22 h12 M18 -16 h12 M18 -10 h8" stroke="#6b4423" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </g>
    );
  if (tipo === 'libro')
    return (
      <g>
        <ellipse cy="5" rx="44" ry="5" fill="#000" opacity=".25" />
        <rect x="-40" y="-14" width="80" height="17" rx="3" fill="#2563eb" stroke="#1e293b" strokeWidth="2" />
        <rect x="30" y="-11" width="7" height="11" fill="#f8fafc" />
        <rect x="-36" y="-31" width="72" height="17" rx="3" fill="#dc2626" stroke="#1e293b" strokeWidth="2" />
        <rect x="-33" y="-28" width="7" height="11" fill="#f8fafc" />
        <rect x="-28" y="-48" width="60" height="17" rx="3" fill="#16a34a" stroke="#1e293b" strokeWidth="2" />
        <rect x="23" y="-45" width="6" height="11" fill="#f8fafc" />
        <path d="M-14 -40 h20 M-20 -22 h24 M-26 -5 h30" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
        <path d="M12 -48 v10 l4 -3 l4 3 v-10" fill="#facc15" />
      </g>
    );
  return (
    <g>
      <ellipse cy="5" rx="34" ry="5" fill="#000" opacity=".25" />
      <ellipse cx="-17" cy="-2" rx="10" ry="7" fill="#a86b32" stroke="#5c3a17" strokeWidth="2" />
      <ellipse cx="17" cy="-2" rx="10" ry="7" fill="#a86b32" stroke="#5c3a17" strokeWidth="2" />
      <ellipse cy="-12" rx="21" ry="16" fill="#b7793f" stroke="#5c3a17" strokeWidth="2" />
      <ellipse cy="-10" rx="12" ry="10" fill="#e8c9a0" />
      <circle cx="-17" cy="-54" r="8" fill="#b7793f" stroke="#5c3a17" strokeWidth="2" />
      <circle cx="17" cy="-54" r="8" fill="#b7793f" stroke="#5c3a17" strokeWidth="2" />
      <circle cx="-17" cy="-54" r="3.5" fill="#e8c9a0" />
      <circle cx="17" cy="-54" r="3.5" fill="#e8c9a0" />
      <circle cy="-40" r="18" fill="#b7793f" stroke="#5c3a17" strokeWidth="2" />
      <ellipse cy="-34" rx="8" ry="6" fill="#e8c9a0" />
      <circle cx="-7" cy="-44" r="2.4" fill="#1c1917" />
      <circle cx="7" cy="-44" r="2.4" fill="#1c1917" />
      <ellipse cy="-36" rx="3" ry="2.2" fill="#1c1917" />
      <path d="M-3 -31 Q0 -28 3 -31" stroke="#1c1917" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M-7 -24 L0 -20 L7 -24 L7 -16 L0 -20 L-7 -16 Z" fill="#e11d48" />
    </g>
  );
}

/** Mano que señala hacia arriba (la punta del índice queda en y = -DEDO_Y, justo en el centro del haz). */
function ManoDibujo() {
  return (
    <g transform={`translate(0 ${-DEDO_Y})`}>
      <g transform="translate(0 4)">
        <rect x="-5.5" y="0" width="11" height="30" rx="5.5" fill="#fcd9b6" stroke="#7c4a1e" strokeWidth="2.2" />
        <rect x="-16" y="20" width="32" height="28" rx="10" fill="#fcd9b6" stroke="#7c4a1e" strokeWidth="2.2" />
        <path d="M-5 24 v6 M3 24 v6 M10 25 v5" stroke="#7c4a1e" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="-24" y="26" width="12" height="9" rx="4.5" fill="#fcd9b6" stroke="#7c4a1e" strokeWidth="2.2" transform="rotate(-28 -18 30)" />
        <rect x="-3.5" y="2" width="7" height="5" rx="2" fill="#ffffff" opacity=".7" />
      </g>
      <circle r="9" fill="none" stroke="#fde68a" strokeWidth="2.5" className="lin-pop" />
    </g>
  );
}
