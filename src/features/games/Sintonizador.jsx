import { useCallback, useEffect, useRef, useState } from 'react';
import { useGesture } from '@use-gesture/react';
import { Check, ChevronLeft, ChevronRight, Radio, X } from 'lucide-react';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { Aviso, Cabecera, MarcoSensor, esTactil, iniciarBucle, mensajeAcierto, reducirMovimiento, vibrar } from './SensorUI.jsx';
import { DIAL, anguloDesde, deltaAngulo, frecuenciaDe, girarDial, posicionesEmisoras, senal, volumenRuido } from '../../dominio/juegos/dial.js';
import { limitar, mezclar } from '../../dominio/comun/utilidades.js';
import { seguidasTras } from '../../dominio/comun/animo.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Sintoniza la radio (dial, 1.º de Básica)
// Cada opción es una «emisora» escondida en el dial. El niño gira la perilla con el dedo (arrastre circular),
// con las flechas/rueda del ratón o con los botones de flecha; también puede tocar o arrastrar la aguja sobre la escala
// (con imán a las emisoras), más fácil para los más pequeños. Cerca de una emisora el ruido estático baja, la onda se
// vuelve limpia y la aguja pasa de azul (frío) a rojo (caliente); sintonizada, la pantalla muestra su texto.
// El botón «Sintonizar» confirma la respuesta.
// La radio llena toda la pantalla: en vertical se apila (pantalla, escala, perilla, botón) y en horizontal va en dos columnas.
// Todas las emisoras suenan y se ven igual de limpias: la señal no delata la respuesta correcta.
//
// { tipo: "sintonizador", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["Perro", "Gato"], correcta: 0, explicacion? }] }

const VALOR_INICIAL = 0;
const PUNTOS_ONDA = 64;
const VEL_BOTON = 14; // unidades del dial por segundo con los botones de flecha presionados
const MELODIA = [523, 659, 784, 659, 587, 698, 880, 698];
const TONO_EMISORA = [1, 1.122, 0.891, 1.26]; // cada emisora con su propia «canción» (según su lugar, no si es correcta)

/** Color de la aguja y del brillo de la pantalla según la claridad de la señal: azul = frío (lejos), rojo = caliente (cerca). */
const colorCalor = (c) => `hsl(${Math.round(215 * (1 - c))} 85% 48%)`;

/** Ruido estático real: buffer de ruido blanco en bucle → pasa banda → volumen. Debe crearse en un clic. */
function crearRadio() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try {
    const ctx = new AC();
    const maestro = ctx.createGain();
    maestro.gain.value = 1;
    maestro.connect(ctx.destination);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const datos = buffer.getChannelData(0);
    for (let k = 0; k < datos.length; k++) datos[k] = Math.random() * 2 - 1;
    const fuente = ctx.createBufferSource();
    fuente.buffer = buffer;
    fuente.loop = true;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.frequency.value = 1700;
    filtro.Q.value = 0.6;
    const ruido = ctx.createGain();
    ruido.gain.value = 0.0001;
    fuente.connect(filtro).connect(ruido).connect(maestro);
    fuente.start();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return { ctx, maestro, fuente, ruido, siguienteNota: 0, nota: 0 };
  } catch {
    return null;
  }
}

/** Nota corta de la «canción» de la emisora (tono limpio, volumen según la claridad). */
function tocarNota(radio, frecuencia, cuando, volumen) {
  const { ctx, maestro } = radio;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(frecuencia, cuando);
  g.gain.setValueAtTime(0.0001, cuando);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volumen), cuando + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + 0.24);
  osc.connect(g).connect(maestro);
  osc.start(cuando);
  osc.stop(cuando + 0.3);
}

export default function Sintonizador({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [tactil] = useState(esTactil);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('jugar'); // jugar | pausa
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [posiciones, setPosiciones] = useState([]); // posiciones[k] = lugar de la emisora k en el dial
  const [orden, setOrden] = useState([]); // orden[k] = índice de la opción que transmite la emisora k
  const [probadas, setProbadas] = useState([]);
  const [sintonia, setSintonia] = useState(-1); // emisora sintonizada o -1

  const ronda = rondas[i];

  const valor = useRef(VALOR_INICIAL);
  const iman = useRef(null); // valor hacia el que se desliza la perilla al soltarla cerca de una emisora
  const arrastre = useRef(false); // true mientras el dedo gira la perilla (lo lee el bucle de animación)
  const finRueda = useRef(null);
  const direccion = useRef(0); // -1 | 0 | 1 con los botones de flecha
  const sintoniaRef = useRef(-1);
  const estadoRef = useRef(estado);
  const posRef = useRef(posiciones);
  posRef.current = posiciones;
  const radio = useRef(null);
  const temporizadores = useRef([]);
  const seguidas = useRef(0); // aciertos seguidos (solo para la frase de ánimo; nunca se muestra)
  const escala = useRef(null);
  const arrastreEscala = useRef(false); // true mientras el dedo arrastra la aguja sobre la escala
  // Elementos que el bucle actualiza directamente
  const perilla = useRef(null);
  const slider = useRef(null);
  const aguja = useRef(null);
  const onda = useRef(null);
  const frecuencia = useRef(null);
  const brillo = useRef(null);

  const cambiarEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };
  const despues = (ms, fn) => {
    temporizadores.current.push(setTimeout(fn, ms));
  };

  // ---------- Audio ----------
  const apagarRadio = useCallback(() => {
    const r = radio.current;
    radio.current = null;
    if (!r) return;
    try {
      r.fuente.stop();
    } catch {
      /* ya detenida */
    }
    try {
      if (r.ctx.state !== 'closed') r.ctx.close();
    } catch {
      /* ya cerrado */
    }
  }, []);

  useEffect(
    () => () => {
      temporizadores.current.forEach(clearTimeout);
      apagarRadio();
    },
    [apagarRadio],
  );

  useEffect(() => {
    if (fase !== 'juego') {
      apagarRadio();
      return undefined;
    }
    // Pestaña oculta → silencio; al volver, sigue sonando.
    const visible = () => {
      const r = radio.current;
      if (!r) return;
      if (document.hidden) r.ctx.suspend?.().catch(() => {});
      else r.ctx.resume?.().catch(() => {});
    };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [fase, apagarRadio]);

  // ---------- Rondas ----------
  const prepararRonda = (k) => {
    const r = rondas[k];
    setI(k);
    setPosiciones(posicionesEmisoras(r.opciones.length));
    setOrden(mezclar(r.opciones.map((_, j) => j)));
    setProbadas([]);
    iman.current = null;
  };

  /** Si la perilla quedó cerca de una emisora, se desliza suave hasta su centro (ayuda motriz, igual para todas). */
  const imantar = () => {
    const s = senal(valor.current, posRef.current, { umbral: 0.05 });
    iman.current = s.claridad > 0.05 ? posRef.current[s.cercana] : null;
  };

  const mover = (unidades) => {
    iman.current = null;
    valor.current = girarDial(valor.current, unidades * DIAL.gradosPorUnidad);
  };

  const confirmar = useRef(() => {});
  confirmar.current = () => {
    const k = sintoniaRef.current;
    if (estadoRef.current !== 'jugar' || k < 0 || probadas.includes(k)) return;
    cambiarEstado('pausa');
    if (orden[k] === ronda.correcta) {
      vibrar([60, 40, 120]);
      sonar('victoria');
      setAciertos((a) => a + 1);
      seguidas.current = seguidasTras(seguidas.current, true);
      setAviso({ tipo: 'ok', texto: mensajeAcierto(seguidas.current, ronda.explicacion) });
      despues(ronda.explicacion ? 2800 : 2000, () => {
        setAviso(null);
        if (i + 1 >= rondas.length) return setFase('fin');
        prepararRonda(i + 1);
        cambiarEstado('jugar');
      });
    } else {
      vibrar([100, 50, 100]);
      sonar('incorrecto');
      setFallos((f) => f + 1);
      seguidas.current = 0;
      setProbadas((p) => [...p, k]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? 'Esa no era. Busca otra.' : 'Se acabaron las vidas.' });
      despues(1300, () => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        cambiarEstado('jugar');
      });
    }
  };

  // ---------- Bucle: perilla → señal → dibujo y sonido ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const quieto = reducirMovimiento();
    let ultimoRuido = 0;
    let ruidoOnda = Array.from({ length: PUNTOS_ONDA }, () => Math.random() - 0.5);
    return iniciarBucle((t, dt) => {
      if (direccion.current) valor.current = girarDial(valor.current, direccion.current * VEL_BOTON * dt * DIAL.gradosPorUnidad);
      else if (!arrastre.current && !arrastreEscala.current && iman.current != null) {
        valor.current += (iman.current - valor.current) * Math.min(1, dt * 9);
        if (Math.abs(iman.current - valor.current) < 0.02) {
          valor.current = iman.current;
          iman.current = null;
        }
      }
      const v = valor.current;
      const s = senal(v, posRef.current);
      const c = s.claridad;

      if (s.indice !== sintoniaRef.current) {
        sintoniaRef.current = s.indice;
        setSintonia(s.indice);
        if (s.indice >= 0) {
          vibrar(15);
          sonar('luz');
        }
      }

      // Dibujo directo
      const frec = frecuenciaDe(v);
      perilla.current?.setAttribute('transform', `rotate(${(v * DIAL.gradosPorUnidad).toFixed(1)})`);
      if (aguja.current) {
        aguja.current.setAttribute('transform', `translate(${(14 + (v / DIAL.max) * 272).toFixed(1)} 0)`);
        aguja.current.style.color = colorCalor(c); // azul = frío (lejos de una emisora), rojo = caliente (cerca)
      }
      if (frecuencia.current) frecuencia.current.textContent = `${frec.toFixed(1)} FM`;
      if (brillo.current) {
        brillo.current.style.opacity = (0.2 + c * 0.8).toFixed(2);
        brillo.current.style.color = colorCalor(c);
      }
      if (slider.current) {
        slider.current.setAttribute('aria-valuenow', frec.toFixed(1));
        slider.current.setAttribute('aria-valuetext', `${frec.toFixed(1)} FM${s.indice >= 0 ? ', emisora sintonizada' : c > 0.05 ? ', se escucha algo cerca' : ', solo ruido'}`);
      }
      if (onda.current) {
        if (t - ultimoRuido > (quieto ? 280 : 45)) {
          ultimoRuido = t;
          ruidoOnda = ruidoOnda.map(() => Math.random() - 0.5);
        }
        const fase2 = quieto ? 0 : t * 0.006;
        let d = '';
        for (let k = 0; k < PUNTOS_ONDA; k++) {
          const x = (k / (PUNTOS_ONDA - 1)) * 300;
          const y = 50 + c * 26 * Math.sin((x / 300) * Math.PI * 6 + fase2) + (1 - c) * ruidoOnda[k] * 78;
          d += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
        }
        onda.current.setAttribute('d', d);
      }

      // Sonido: estático según la distancia; melodía limpia al acercarse a una emisora
      const r = radio.current;
      if (r && r.ctx.state === 'running') {
        const ahora = r.ctx.currentTime;
        r.ruido.gain.setTargetAtTime(volumenRuido(c), ahora, 0.04);
        if (c > 0.45) {
          if (r.siguienteNota < ahora) r.siguienteNota = ahora + 0.02;
          if (r.siguienteNota - ahora < 0.08) {
            const base = TONO_EMISORA[s.cercana % TONO_EMISORA.length];
            tocarNota(r, MELODIA[r.nota % MELODIA.length] * base, r.siguienteNota, 0.05 * c);
            r.nota += 1;
            r.siguienteNota += 0.26;
          }
        } else r.nota = 0;
      }
    }, 0.05);
  }, [fase]);

  // En PC el dial recibe el foco al empezar: las flechas y Enter funcionan sin tocar nada.
  useEffect(() => {
    if (fase === 'juego' && !esTactil()) slider.current?.focus({ preventScroll: true });
  }, [fase]);

  // ---------- Perilla: arrastre circular (dedo / ratón) y rueda del ratón con @use-gesture ----------
  // Se enlaza en modo `target` con oyentes nativos no pasivos: así la rueda puede cancelar el desplazamiento
  // de la página. El centro y el ángulo previo del giro viajan en `memo` (sin re-render por cuadro).
  useEffect(() => () => clearTimeout(finRueda.current), [fase]);
  useGesture(
    {
      onDrag: ({ first, last, xy: [x, y], event, memo }) => {
        const el = slider.current;
        if (first) {
          if (!el) return undefined;
          event.preventDefault();
          el.focus({ preventScroll: true });
          const caja = el.getBoundingClientRect();
          const cx = caja.left + caja.width / 2;
          const cy = caja.top + caja.height / 2;
          arrastre.current = true;
          iman.current = null;
          return { cx, cy, angulo: anguloDesde(0, 0, x - cx, y - cy) };
        }
        if (!memo || !arrastre.current) return memo;
        if (last) {
          arrastre.current = false;
          imantar();
          return memo;
        }
        const dx = x - memo.cx;
        const dy = y - memo.cy;
        if (Math.hypot(dx, dy) < 14) return memo; // junto al centro el ángulo es inestable
        const angulo = anguloDesde(0, 0, dx, dy);
        // Delta corto (sin saltos al cruzar ±180°) y limitado por evento
        const d = Math.max(-60, Math.min(60, deltaAngulo(memo.angulo, angulo)));
        valor.current = girarDial(valor.current, d);
        return { ...memo, angulo };
      },
      onWheel: ({ event, last }) => {
        if (last || !event) return; // el cierre del gesto llega sin evento nuevo
        event.preventDefault();
        const paso = Math.max(-3, Math.min(3, -event.deltaY / 60));
        mover(paso);
        clearTimeout(finRueda.current);
        finRueda.current = setTimeout(imantar, 180);
      },
    },
    {
      target: slider,
      enabled: fase === 'juego',
      eventOptions: { passive: false },
      drag: { pointer: { capture: true, keys: false } }, // el teclado lo maneja `teclas`
    },
  );

  const teclas = (e) => {
    const pasos = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
    if (e.key in pasos) {
      e.preventDefault();
      mover(pasos[e.key] * (e.shiftKey ? 5 : 1)); // con teclas no hay imán: se podría quedar atrapado junto a una emisora
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      iman.current = null;
      valor.current = e.key === 'Home' ? DIAL.min : DIAL.max;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      confirmar.current();
    }
  };

  // Botones de flecha (mantener presionado = girar)
  const flechaInicio = (dir) => (e) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* puntero sin captura */
    }
    iman.current = null;
    direccion.current = dir;
  };
  const flechaFin = () => {
    if (!direccion.current) return;
    direccion.current = 0;
    imantar();
  };

  // Aguja sobre la escala: tocar o arrastrar la mueve directo y, al soltar, se imanta a la emisora más cercana.
  const valorEnEscala = (e) => {
    const caja = escala.current?.getBoundingClientRect();
    if (!caja || !caja.width) return valor.current;
    return limitar((((e.clientX - caja.left) / caja.width) * 300 - 14) / 272, 0, 1) * DIAL.max;
  };
  const escalaInicio = (e) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* puntero sin captura */
    }
    arrastreEscala.current = true;
    iman.current = null;
    valor.current = valorEnEscala(e);
  };
  const escalaMover = (e) => {
    if (arrastreEscala.current) valor.current = valorEnEscala(e);
  };
  const escalaFin = () => {
    if (!arrastreEscala.current) return;
    arrastreEscala.current = false;
    imantar();
  };

  const reiniciarPartida = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setAviso(null);
    valor.current = VALOR_INICIAL;
    seguidas.current = 0;
    iman.current = null;
    sintoniaRef.current = -1;
    setSintonia(-1);
    cambiarEstado('jugar');
    prepararRonda(0);
  };

  const empezar = () => {
    apagarRadio();
    radio.current = crearRadio(); // dentro del clic: el audio arranca desbloqueado (iOS)
    reiniciarPartida();
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        requiereGesto="ios"
        icono={Radio}
        titulo={actividad.titulo || 'Sintoniza la radio'}
        instruccion={actividad.instruccion || 'Gira la perilla o mueve la aguja para buscar las emisoras. Cuando aparezca la respuesta correcta, toca «Sintonizar».'}
        color="#0a62e0"
        reglas={[
          `${maxVidas} vidas`,
          tactil ? 'Mueve la aguja con el dedo o gira la perilla: azul es frío y rojo es caliente' : 'Arrastra la aguja o la perilla, usa las flechas del teclado o la rueda del ratón',
          tactil ? 'Cuando aparezca la respuesta, toca «Sintonizar»' : 'Cuando aparezca la respuesta, toca «Sintonizar» o pulsa Enter',
        ]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Sintonizaste ${aciertos} ${aciertos === 1 ? 'emisora correcta' : 'emisoras correctas'}!`}
        onRepetir={empezar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { fallos } })}
      />
    );

  const textoEmisora = sintonia >= 0 ? ronda.opciones[orden[sintonia]] : null;
  const yaProbada = sintonia >= 0 && probadas.includes(sintonia);
  const puedeConfirmar = estado === 'jugar' && sintonia >= 0 && !yaProbada;
  const estadoRadio = aviso || (yaProbada ? { tipo: 'info', texto: 'Esa ya la probaste.' } : null);

  return (
    <MarcoSensor clase="sin-marco">
      <style>{ESTILOS_RADIO}</style>
      <Cabecera actual={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta} />

      <div className="sx-escena sin-escena">
        <div className="sin-radio">
          {/* Pantalla: onda, frecuencia y el texto de la emisora sintonizada */}
          <div className={`sin-pantalla${aviso?.tipo === 'mal' ? ' sin-p-mal' : ''}${aviso?.tipo === 'ok' ? ' sin-p-ok' : ''}`}>
            <div ref={brillo} className="sin-brillo" aria-hidden="true" />
            {sintonia >= 0 && !yaProbada && (
              <div key={`${i}-${sintonia}`} className="sin-ondas" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
            )}
            {aviso?.tipo === 'ok' && (
              <>
                <div className="sin-flash" aria-hidden="true" />
                <div className="sin-eq" aria-hidden="true">
                  {Array.from({ length: 9 }, (_, k) => (
                    <i key={k} style={{ animationDelay: `${(k * 83) % 400}ms` }} />
                  ))}
                </div>
              </>
            )}
            {aviso?.tipo === 'mal' && <div className="sin-estatica" aria-hidden="true" />}
            <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="sin-onda" aria-hidden="true">
              <path d="M0 50 H300" stroke="#1e4a7a" strokeWidth="1" />
              <path ref={onda} d="M0 50 H300" fill="none" stroke="#5eead4" strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity=".85" />
            </svg>
            <span ref={frecuencia} className="sin-frec" aria-hidden="true">
              88.0 FM
            </span>
            <div className="sin-texto">
              {textoEmisora ? (
                <span key={`${i}-${sintonia}`} className={`sin-emisora${yaProbada ? ' sin-probada' : ''}`}>
                  {textoEmisora}
                </span>
              ) : (
                <span className="sin-puntos" aria-hidden="true">
                  …
                </span>
              )}
            </div>
            <Aviso aviso={estadoRadio} />
          </div>

          {/* Escala de frecuencias con la aguja: se toca o se arrastra */}
          <div
            className="sin-escala-caja"
            onPointerDown={escalaInicio}
            onPointerMove={escalaMover}
            onPointerUp={escalaFin}
            onPointerCancel={escalaFin}
            onLostPointerCapture={escalaFin}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg ref={escala} viewBox="0 0 300 40" className="sin-escala" aria-hidden="true">
              {Array.from({ length: 21 }, (_, k) => {
                const x = 14 + (k / 20) * 272;
                const grande = k % 4 === 0;
                return <line key={k} x1={x} x2={x} y1="4" y2={grande ? 17 : 10} stroke="#4b6a99" strokeWidth={grande ? 2 : 1} />;
              })}
              {[88, 92, 96, 100, 104, 108].map((f, k) => (
                <text key={f} x={14 + (k / 5) * 272} y="29" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#2f4a78">
                  {f}
                </text>
              ))}
              {/* Marcas de emisoras (todas iguales; las ya probadas llevan una equis) */}
              {posiciones.map((p, k) => {
                const x = 14 + (p / DIAL.max) * 272;
                return probadas.includes(k) ? (
                  <X key={k} x={x - 4} y="31" width="8" height="8" stroke="#94a3b8" strokeWidth="3.5" />
                ) : (
                  <circle key={k} cx={x} cy="35" r="2.8" fill="#1d4ed8" />
                );
              })}
              <g ref={aguja} transform="translate(14 0)" style={{ color: colorCalor(0) }}>
                <rect x="-1.5" y="1" width="3" height="34" rx="1.5" fill="currentColor" />
                <circle cy="5" r="5.5" fill="currentColor" stroke="#fff" strokeWidth="1.5" />
              </g>
            </svg>
          </div>

          {/* Perilla, ajuste fino y confirmar */}
          <div className="sin-lado">
            <div className="sin-mando">
              <button
                type="button"
                className="sin-flecha"
                aria-label="Bajar frecuencia"
                onPointerDown={flechaInicio(-1)}
                onPointerUp={flechaFin}
                onPointerCancel={flechaFin}
                onLostPointerCapture={flechaFin}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    mover(-1);
                  }
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                <ChevronLeft className="size-7" aria-hidden="true" />
              </button>

              <div
                ref={slider}
                role="slider"
                tabIndex={0}
                aria-label="Perilla del dial: gira para buscar emisoras"
                aria-valuemin={88}
                aria-valuemax={108}
                aria-valuenow={88}
                aria-valuetext="88.0 FM, solo ruido"
                aria-orientation="horizontal"
                className="sin-perilla"
                onKeyDown={teclas}
                onContextMenu={(e) => e.preventDefault()}
              >
                <svg viewBox="-100 -100 200 200" className="block h-full w-full" aria-hidden="true">
                  <defs>
                    <radialGradient id="perilla-tapa" cx="40%" cy="35%" r="70%">
                      <stop offset="0" stopColor="#f8fafc" />
                      <stop offset="1" stopColor="#94a3b8" />
                    </radialGradient>
                  </defs>
                  <g fill="none" stroke="#0a62e0" strokeWidth="5" strokeLinecap="round" opacity=".55">
                    <path d="M-70 -70 A99 99 0 0 1 70 -70" />
                    <path d="M62 -78 L72 -68 L58 -64" strokeLinejoin="round" />
                  </g>
                  <circle r="84" fill="#1e293b" />
                  <g ref={perilla}>
                    {Array.from({ length: 24 }, (_, k) => (
                      <rect key={k} x="-4" y="-84" width="8" height="14" rx="3" fill="#475569" transform={`rotate(${k * 15})`} />
                    ))}
                    <circle r="68" fill="url(#perilla-tapa)" stroke="#64748b" strokeWidth="3" />
                    <circle r="50" fill="none" stroke="#cbd5e1" strokeWidth="2" />
                    <circle cy="-50" r="9" fill="#0a62e0" stroke="#0850b8" strokeWidth="2" />
                  </g>
                  <circle r="14" fill="#64748b" opacity=".3" />
                </svg>
              </div>

              <button
                type="button"
                className="sin-flecha"
                aria-label="Subir frecuencia"
                onPointerDown={flechaInicio(1)}
                onPointerUp={flechaFin}
                onPointerCancel={flechaFin}
                onLostPointerCapture={flechaFin}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    mover(1);
                  }
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                <ChevronRight className="size-7" aria-hidden="true" />
              </button>
            </div>

            <button type="button" className="sx-cta sin-cta" disabled={!puedeConfirmar} onClick={() => confirmar.current()}>
              <Check className="size-7" strokeWidth={3} aria-hidden="true" />
              Sintonizar
            </button>
          </div>
        </div>
      </div>
    </MarcoSensor>
  );
}

const ESTILOS_RADIO = `
.sin-escena { background: #e8f0fb; }
:root.oscuro .sin-escena { background: #1d2a45; }
.sin-radio { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto auto; gap: .5rem; padding: .6rem; }
.sin-pantalla { position: relative; min-height: 0; overflow: hidden; border-radius: 1rem; background: #0b1f3a; box-shadow: inset 0 0 0 3px #1b3a66, 0 12px 24px -16px rgb(11 31 58 / .9); container-type: size; }
.sin-brillo { position: absolute; inset: 0; opacity: .2; color: hsl(215 85% 48%); pointer-events: none; background: radial-gradient(circle at 50% 45%, currentColor, transparent 75%); }
.sin-onda { position: absolute; inset: 0; width: 100%; height: 100%; }
.sin-frec { position: absolute; top: .5rem; left: .7rem; font: 800 clamp(.8rem, 3.6cqw, 1.1rem) ui-monospace, monospace; color: #99f6e4; font-variant-numeric: tabular-nums; }
.sin-texto { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 1.6rem .8rem .8rem; text-align: center; }
.sin-emisora { font-weight: 900; line-height: 1.1; font-size: clamp(1.4rem, 9cqmin, 3.2rem); color: #ecfeff; overflow-wrap: anywhere; text-shadow: 0 0 14px rgb(94 234 212 / .8), 0 2px 0 #042f2e; }
.sin-probada { text-decoration: line-through; opacity: .5; }
.sin-emisora { display: inline-block; animation: sin-aparece .4s cubic-bezier(.3,1.5,.5,1) both; }
.sin-probada { animation: none; }
.sin-p-ok .sin-emisora { animation: sin-aparece .4s cubic-bezier(.3,1.5,.5,1) both, sin-late .7s ease-in-out .4s 3; color: #bbf7d0; text-shadow: 0 0 18px rgb(74 222 128 / .95), 0 2px 0 #052e16; }
.sin-p-mal { animation: sin-sacude .5s ease-in-out both; }
.sin-ondas { position: absolute; inset: 0; pointer-events: none; display: flex; align-items: center; justify-content: center; }
.sin-ondas i { position: absolute; width: 42cqmin; height: 42cqmin; border-radius: 50%; border: 3px solid #5eead4; opacity: 0; animation: sin-onda-radio 1.8s ease-out infinite; }
.sin-ondas i:nth-child(2) { animation-delay: .6s; }
.sin-ondas i:nth-child(3) { animation-delay: 1.2s; }
.sin-flash { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 50%, rgb(74 222 128 / .75), transparent 70%); animation: sin-flash .7s ease-out both; }
.sin-eq { position: absolute; left: 0; right: 0; bottom: 0; height: 36%; display: flex; align-items: flex-end; justify-content: center; gap: 3.5%; padding: 0 12%; pointer-events: none; }
.sin-eq i { flex: 1 1 0; max-width: 8%; height: 100%; border-radius: 3px 3px 0 0; background: linear-gradient(0deg, #22c55e, #86efac); transform-origin: bottom; transform: scaleY(.15); opacity: .8; animation: sin-eq .42s ease-in-out infinite alternate; }
.sin-estatica { position: absolute; inset: 0; pointer-events: none; opacity: 0; background: repeating-linear-gradient(0deg, rgb(255 255 255 / .55) 0 2px, rgb(15 23 42 / .5) 2px 5px); animation: sin-estatica .5s steps(5) both; }
@keyframes sin-aparece { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes sin-late { 50% { transform: scale(1.12); } }
@keyframes sin-sacude { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-8px); } 40% { transform: translateX(7px); } 60% { transform: translateX(-5px); } 80% { transform: translateX(3px); } }
@keyframes sin-onda-radio { from { transform: scale(.3); opacity: .55; } to { transform: scale(1.9); opacity: 0; } }
@keyframes sin-flash { from { opacity: 1; } to { opacity: 0; } }
@keyframes sin-eq { to { transform: scaleY(1); } }
@keyframes sin-estatica { 0% { opacity: .7; } 60% { opacity: .5; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sin-emisora, .sin-p-ok .sin-emisora, .sin-p-mal, .sin-ondas i, .sin-flash, .sin-eq i, .sin-estatica { animation: none; } .sin-ondas, .sin-flash, .sin-estatica { display: none; } .sin-eq i { transform: scaleY(.6); } }
.sin-puntos { font-weight: 900; font-size: clamp(2rem, 14cqmin, 4rem); letter-spacing: .2em; color: rgb(94 234 212 / .6); }
.sin-escala-caja { padding: .35rem 0; touch-action: none; user-select: none; -webkit-user-select: none; cursor: pointer; }
.sin-escala { display: block; width: 100%; height: auto; border-radius: .8rem; background: #f4f8ff; box-shadow: inset 0 0 0 2px #cfe1ff; }
:root.oscuro .sin-escala { background: #dbe7fb; }
.sin-lado { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .5rem; min-height: 0; }
.sin-mando { display: flex; align-items: center; justify-content: center; gap: clamp(.4rem, 3cqw, 1.4rem); }
.sin-perilla { flex: none; width: clamp(6.5rem, min(34cqh, 60cqw), 17rem); aspect-ratio: 1; border-radius: 50%; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; filter: drop-shadow(0 12px 14px rgb(15 23 42 / .35)); }
.sin-perilla:active { cursor: grabbing; }
.sin-perilla:focus-visible { outline: 4px solid #FACC15; outline-offset: 4px; }
.sin-flecha { flex: none; display: flex; align-items: center; justify-content: center; width: 3.5rem; height: 3.5rem; border-radius: 50%; border: 2px solid #cbd5e1; background: #fff; color: var(--sx-azul2); touch-action: none; user-select: none; -webkit-user-select: none; }
.sin-flecha:active { background: #dbeafe; }
.sin-cta { width: min(100%, 24rem); min-height: 3.75rem; font-size: 1.25rem; }
@container (min-aspect-ratio: 13/10) and (min-width: 520px) {
  .sin-radio { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; column-gap: .8rem; }
  .sin-pantalla { grid-column: 1; grid-row: 1; }
  .sin-escala-caja { grid-column: 1; grid-row: 2; }
  .sin-lado { grid-column: 2; grid-row: 1 / 3; }
  .sin-perilla { width: clamp(6.5rem, min(58cqh, 26cqw), 17rem); }
}
`;
