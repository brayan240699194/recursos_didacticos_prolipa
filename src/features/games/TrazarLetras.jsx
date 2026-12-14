import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Eraser, Keyboard, Pencil, Play, SkipForward, Star } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego, Marcador, msAvance } from './comun.jsx';
import {
  INTENTOS_LETRA,
  LADO,
  MALLA,
  estadoDemo,
  estrellasTrazo,
  evaluarTrazo,
  formaDe,
  letrasDe,
  mallaVacia,
  parametrosDeTrazos,
  planDemo,
  puntosTrazo,
  sellar,
  sellarSegmento,
} from '../../dominio/juegos/trazoLogica.js';

// Trazar letras
// Para niños pequeños: primero una manita 👆 dibuja la letra paso a paso (con el orden y el sentido de
// cada trazo, marcados con números); después el estudiante la repasa con el dedo (o el mouse) sobre la
// guía. Cada letra está definida como trazos en orden (dominio/juegos/trazoGlifos.js), letra de imprenta.
// - «Ver cómo se escribe» repite la demostración cuando se quiera.
// - Hasta 3 intentos por letra («Comprobar»): si falla, una pista dice qué parte faltó.
// - Pasar da 1 a 3 estrellas y puntos; tras el último intento se sigue con la siguiente letra.
// - Sin ratón ni dedo: Enter comprueba, Esc borra y «Saltar» pasa a la siguiente.
// - Diseño: el área de trazo toma la proporción de lo que se escribe (una palabra es ancha y baja) y
//   llena el espacio sin pasar del alto de la pantalla (`.escenario`). En pantallas anchas los botones
//   van en una columna a la derecha; en celulares, debajo.
//
// { tipo: "trazar-letras", titulo?, instruccion?, letras: ["a", "e", "ma"] }
//   (cada una de 1 a 3 caracteres: a-z, A-Z, ñ, vocales con tilde y 0-9)

const PX = 640; // píxeles internos del lienzo de tinta por lado ancho (se ve más chico o más grande por CSS)
const COLOR_TINTA = '#e11d48';
const COLOR_GUIA = '#2563eb';
const COLOR_DEMO = '#059669';

const PISTAS = {
  arriba: 'te faltó la parte de arriba',
  abajo: 'te faltó la parte de abajo',
  izquierda: 'te faltó la parte de la izquierda',
  derecha: 'te faltó la parte de la derecha',
  centro: 'te faltó recorrer toda la letra',
};

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
const prefiereReducido = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const lista = (pts) => pts.map((p) => p.join(',')).join(' ');

/** Guía de la letra: franja ancha clara, línea punteada al centro y un número verde donde empieza cada trazo. */
function Guia({ forma }) {
  return (
    <svg viewBox={`0 0 ${LADO} ${forma.alto}`} className="absolute inset-0 size-full" aria-hidden="true">
      {forma.trazos.map((t, k) => (
        <polyline key={`f${k}`} points={lista(t)} fill="none" stroke={`${COLOR_GUIA}33`} strokeWidth={forma.grosor} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {forma.trazos.map((t, k) => (
        <polyline key={`l${k}`} points={lista(t)} fill="none" stroke={COLOR_GUIA} strokeWidth="0.9" strokeDasharray="2 2.4" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {forma.trazos.map((t, k) => (
        <g key={`n${k}`}>
          <circle cx={t[0][0]} cy={t[0][1]} r="3.8" fill={COLOR_DEMO} stroke="#ffffff" strokeWidth="0.8" />
          <text x={t[0][0]} y={t[0][1]} textAnchor="middle" dominantBaseline="central" fontSize="4.8" fontWeight="900" fill="#ffffff">
            {k + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** La manita que dibuja la letra trazo por trazo. Avisa con `onFin` cuando termina. */
function Demostracion({ forma, reducido, onFin }) {
  const { trazos, alto } = forma;
  const plan = useMemo(() => planDemo(trazos), [trazos]);
  const [t, setT] = useState(reducido ? plan.total : 0);
  const fin = useRef(onFin);
  fin.current = onFin;

  useEffect(() => {
    if (reducido) {
      const id = setTimeout(() => fin.current?.(), 2500);
      return () => clearTimeout(id);
    }
    let raf;
    let inicio;
    const paso = (ts) => {
      inicio ??= ts;
      const s = (ts - inicio) / 1000;
      setT(s);
      if (s < plan.total) raf = requestAnimationFrame(paso);
      else fin.current?.();
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [plan, reducido]);

  const e = estadoDemo(plan, trazos, t);
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <svg viewBox={`0 0 ${LADO} ${alto}`} className="absolute inset-0 size-full">
        {e.trazos.map((p, k) => (p.length > 1 ? <polyline key={k} points={lista(p)} fill="none" stroke={COLOR_DEMO} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" /> : null))}
      </svg>
      {e.punta && !e.terminado && !reducido && (
        <span className="tz-mano absolute leading-none" style={{ left: `${(e.punta[0] / LADO) * 100}%`, top: `${(e.punta[1] / alto) * 100}%` }}>
          👆
        </span>
      )}
    </div>
  );
}

export default function TrazarLetras({ actividad, onComplete }) {
  const letras = useMemo(() => letrasDe(actividad), [actividad]);
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('trazar'); // trazar | resultado
  const [i, setI] = useState(0);
  const [intento, setIntento] = useState(1);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [estrellas, setEstrellas] = useState(0); // total ganado
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [intentos, setIntentos] = useState(0); // comprobaciones en toda la partida
  const [hayTinta, setHayTinta] = useState(false);
  const [demo, setDemo] = useState(0); // 0 = apagada; si no, la clave de la demostración en curso
  const [resultado, setResultado] = useState(null); // { ok, estrellas, puntos, texto }
  const [aviso, setAviso] = useState(null); // { tipo: 'mal', texto }
  const [confeti, setConfeti] = useState(0);
  const [partida, setPartida] = useState(0);

  const letra = letras[i];
  const forma = useMemo(() => {
    if (!letra) return null;
    const f = formaDe(letra);
    return { ...f, params: parametrosDeTrazos(f.trazos, f.grosor, MALLA) };
  }, [letra]);

  const tinta = useRef(null);
  const trazo = useRef(mallaVacia());
  const dibujando = useRef(false);
  const ultimo = useRef(null);
  const botonSeguir = useRef(null);
  const claveDemo = useRef(0);

  const verDemo = () => {
    claveDemo.current += 1;
    setDemo(claveDemo.current);
  };

  const limpiar = () => {
    tinta.current?.getContext('2d').clearRect(0, 0, tinta.current.width, tinta.current.height);
    trazo.current = mallaVacia();
    dibujando.current = false;
    ultimo.current = null;
    setHayTinta(false);
  };

  // Cada letra nueva: tablero limpio y la manita enseña cómo se escribe
  useEffect(() => {
    if (fase !== 'juego' || !letra) return;
    setEtapa('trazar');
    setIntento(1);
    setResultado(null);
    setAviso(null);
    limpiar();
    verDemo();
  }, [fase, i, partida, letra]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al terminar la letra, el foco va a «Siguiente» (Enter avanza)
  useEffect(() => {
    if (etapa !== 'resultado') return undefined;
    const t = setTimeout(() => botonSeguir.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(t);
  }, [etapa]);

  const punto = (e) => {
    const r = tinta.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * PX) / r.width, y: ((e.clientY - r.top) * PX) / r.width }; // misma escala en x e y
  };

  const pintar = (a, b) => {
    const radio = forma.params.radioPluma;
    const ctx = tinta.current.getContext('2d');
    const aCelda = (v) => (v * MALLA) / PX;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLOR_TINTA;
    ctx.fillStyle = COLOR_TINTA;
    ctx.lineWidth = (2 * radio * PX) / MALLA;
    if (a) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      sellarSegmento(trazo.current, aCelda(a.x), aCelda(a.y), aCelda(b.x), aCelda(b.y), radio, MALLA);
    } else {
      ctx.beginPath();
      ctx.arc(b.x, b.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      sellar(trazo.current, aCelda(b.x), aCelda(b.y), radio, MALLA);
    }
  };

  const alBajar = (e) => {
    if (etapa !== 'trazar' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDemo(0); // al empezar a trazar, la demostración se quita
    dibujando.current = true;
    const p = punto(e);
    ultimo.current = p;
    pintar(null, p);
    setHayTinta(true);
    setAviso(null);
  };
  const alMover = (e) => {
    if (!dibujando.current) return;
    e.preventDefault();
    const p = punto(e);
    pintar(ultimo.current, p);
    ultimo.current = p;
  };
  const alSoltar = () => {
    dibujando.current = false;
    ultimo.current = null;
  };

  const borrar = () => {
    if (etapa !== 'trazar') return;
    limpiar();
    setAviso(null);
    sonar('click');
  };

  const terminarLetra = (res) => {
    setDemo(0);
    setResultado(res);
    setEtapa('resultado');
  };

  const comprobar = () => {
    if (etapa !== 'trazar' || !hayTinta) return;
    const r = evaluarTrazo(forma.params, trazo.current, MALLA);
    const est = estrellasTrazo(r);
    setIntentos((n) => n + 1);
    if (r.ok) {
      const nuevaRacha = racha + 1;
      const p = puntosTrazo({ estrellas: est, intento, racha: nuevaRacha });
      setPuntos((x) => x + p.total);
      setAciertos((a) => a + 1);
      setEstrellas((s) => s + est);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      if (est === 3) setConfeti((c) => c + 1);
      sonar(est === 3 ? 'victoria' : 'correcto');
      vibrar([30, 30, 60]);
      terminarLetra({ ok: true, estrellas: est, puntos: p.total, texto: `¡Muy bien!${nuevaRacha > 1 ? ` · ${nuevaRacha} seguidas` : ''}` });
      return;
    }
    sonar('incorrecto');
    vibrar([80, 40, 80]);
    const pista = r.exceso > 0.35 ? 'te saliste del contorno' : PISTAS[r.falta] || 'sigue la línea punteada';
    if (intento >= INTENTOS_LETRA) {
      setRacha(0);
      terminarLetra({ ok: false, estrellas: 0, puntos: 0, texto: `No pasó esta vez (${pista}). ¡Sigue practicando!` });
    } else {
      const quedan = INTENTOS_LETRA - intento;
      setIntento((n) => n + 1);
      setAviso({ tipo: 'mal', texto: `Casi: ${pista}. Borra y prueba otra vez (${quedan} ${quedan === 1 ? 'intento' : 'intentos'}).` });
    }
  };

  const saltar = () => {
    if (etapa !== 'trazar') return;
    setRacha(0);
    sonar('click');
    terminarLetra({ ok: false, estrellas: 0, puntos: 0, texto: 'Pasaste esta letra. ¡Inténtala la próxima vez!' });
  };

  const siguiente = () => {
    if (etapa !== 'resultado') return;
    if (i + 1 >= letras.length) return setFase('fin');
    setI(i + 1);
  };

  // Teclado: Enter comprueba (o avanza) · Esc / Supr borra
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, a')) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (etapa === 'trazar') comprobar();
        else siguiente();
      } else if ((e.key === 'Escape' || e.key === 'Delete') && etapa === 'trazar') {
        e.preventDefault();
        borrar();
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const reiniciar = () => {
    setI(0);
    setPuntos(0);
    setAciertos(0);
    setEstrellas(0);
    setRacha(0);
    setMejorRacha(0);
    setIntentos(0);
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (!letras.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene letras configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Pencil}
        titulo={actividad.titulo || 'Trazar letras'}
        instruccion={actividad.instruccion || 'Mira cómo se escribe la letra y luego repásala con el dedo, siguiendo los números, sin salirte del contorno.'}
        color="#be185d"
        reglas={[`${letras.length} ${letras.length === 1 ? 'letra' : 'letras'}`, 'Mira y luego traza', `${INTENTOS_LETRA} intentos por letra`, 'Hasta 3 estrellas']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={letras.length}
        puntos={puntos}
        mensaje={aciertos === letras.length ? `¡Todas las letras! ${estrellas} ⭐${mejorRacha > 1 ? ` · mejor racha: ${mejorRacha}` : ''}` : `Ganaste ${estrellas} ⭐. ¡Sigue practicando!`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: letras.length, detalle: { puntos, estrellas, mejorRacha, intentos } })}
      />
    );

  const ultima = i + 1 >= letras.length;
  const enResultado = etapa === 'resultado' && resultado;
  const mirando = demo > 0 && etapa === 'trazar';
  const mensaje = enResultado
    ? resultado.texto
    : aviso?.texto || (mirando ? `Mira cómo se escribe «${letra}»…` : !hayTinta ? 'Ahora tú: empieza en el 1 y sigue la línea con el dedo.' : '¿Listo? Pulsa «Comprobar».');
  const colorMensaje = enResultado ? (resultado.ok ? 'tz-verde' : 'tz-rojo') : aviso?.tipo === 'mal' ? 'tz-rojo' : 'text-suave';

  return (
    <div className="tarjeta tz" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <div className="tz-escena">
        <div className="tz-lado">
          {/* Área de trazo: toma la proporción de lo que se escribe y llena todo el espacio libre */}
          <div className="escenario" style={{ '--ratio': (LADO / forma.alto).toFixed(3) }}>
            <div className="tz-lienzo relative overflow-hidden">
              <Guia forma={forma} />
              {mirando && <Demostracion key={demo} forma={forma} reducido={reducido} onFin={() => setDemo(0)} />}
              <canvas
                ref={tinta}
                width={PX}
                height={Math.round((PX * forma.alto) / LADO)}
                className="absolute inset-0 size-full cursor-crosshair touch-none"
                role="img"
                aria-label={`Zona para trazar «${letra}» con el dedo o el mouse`}
                onPointerDown={alBajar}
                onPointerMove={alMover}
                onPointerUp={alSoltar}
                onPointerCancel={alSoltar}
              />
            </div>
          </div>
        </div>

        {/* Marcador, consigna, mensaje y botones: debajo del dibujo en celular (vertical), a la derecha en pantallas anchas */}
        <div className="tz-panel">
          <div className="tz-marcador">
            <Marcador puntos={puntos} combo={racha} progreso={`${i + 1}/${letras.length}`} />
          </div>

          <div className="tz-pregunta flex items-center gap-2 px-2.5 py-1.5">
            <BotonEscuchar texto={letra} etiqueta="Escuchar la letra" />
            <p className="flex-1 text-lg font-black sm:text-xl">
              Traza «<span className="text-2xl">{letra}</span>»
            </p>
            <span className="tz-intento text-sm font-extrabold tabular-nums" aria-label={`Intento ${intento} de ${INTENTOS_LETRA}`}>
              {Math.min(intento, INTENTOS_LETRA)}/{INTENTOS_LETRA}
            </span>
          </div>

          <p role="status" aria-live="assertive" className={`tz-estado font-black ${colorMensaje}`}>
            {mensaje}
          </p>

          {enResultado ? (
            <div className="tz-entra flex flex-col items-center gap-1">
              <div className="flex gap-1" aria-label={`${resultado.estrellas} de 3 estrellas`}>
                {[1, 2, 3].map((n) => (
                  <Star key={n} className={`tz-star size-10 ${n <= resultado.estrellas ? 'tz-estrella fill-amber-400 text-amber-500' : 'fill-slate-200 text-slate-300'}`} style={{ animationDelay: `${n * 120}ms` }} aria-hidden="true" />
                ))}
              </div>
              <AvanceAuto ref={botonSeguir} ultima={ultima} ms={2800} onAvanzar={siguiente} />
            </div>
          ) : (
            <div className="tz-botones">
              <Boton tamano="lg" variante="exito" onClick={comprobar} disabled={!hayTinta} className="tz-comprobar w-full">
                ✓ Comprobar
              </Boton>
              <Boton tamano="sm" variante="secundario" onClick={verDemo} className="min-h-12! px-2!">
                <Play className="size-5 shrink-0" aria-hidden="true" />
                <span className="tz-corto">Ver cómo</span>
                <span className="tz-largo">Ver cómo se escribe</span>
              </Boton>
              <Boton tamano="sm" variante="secundario" onClick={borrar} disabled={!hayTinta} className="min-h-12! px-2!">
                <Eraser className="size-5 shrink-0" aria-hidden="true" /> Borrar
              </Boton>
              <Boton tamano="sm" variante="secundario" onClick={saltar} className="min-h-12! px-2!">
                <SkipForward className="size-5 shrink-0" aria-hidden="true" /> Saltar
              </Boton>
            </div>
          )}

          {!tactil && !enResultado && (
            <p className="tz-pista items-center justify-center gap-1.5 text-xs font-bold text-suave">
              <Keyboard className="size-4" aria-hidden="true" /> Enter comprueba · Esc borra
            </p>
          )}
        </div>
      </div>

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Tema infantil: cuaderno de caligrafía. Azul rey (cinta y guía) + amarillo lápiz (marco del papel) + tinta roja. */
.tz { --tz-borde: #facc15; --tz-verde: #047857; --tz-rojo: #b91c1c; }
:root.oscuro .tz { --tz-verde: #6ee7b7; --tz-rojo: #fca5a5; }
.tarjeta.tz { background: linear-gradient(160deg, #eff6ff 0%, #f0f9ff 50%, #fefce8 100%); border: 2px solid #bfdbfe; }
:root.oscuro .tarjeta.tz { background: linear-gradient(160deg, #14213d 0%, #172036 55%, #2a2610 100%); border-color: #1d4ed8; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.tz { background: linear-gradient(160deg, #eff6ff 0%, #f0f9ff 50%, #fefce8 100%) !important; border: 2px solid #bfdbfe !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.tz { background: linear-gradient(160deg, #14213d 0%, #172036 55%, #2a2610 100%) !important; border-color: #1d4ed8 !important; }
/* El papel siempre es claro (también en tema oscuro) para que la guía y la tinta se vean bien. */
.tz-lienzo { background: #ffffff; border: 2px solid var(--tz-borde); border-radius: 1.5rem; box-shadow: 0 11px 24px -9px #eab308; width: min(100cqw, calc(100cqh * var(--ratio, 1))); aspect-ratio: var(--ratio, 1); max-height: 100%; }
.tz .escenario { container-type: size; display: flex; align-items: center; justify-content: center; }
.tz-marcador { margin-bottom: -.25rem; } .tz-marcador > div { margin-bottom: 0 !important; }
.tz-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.tz-pregunta { background: #2563eb; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #1d4ed8; }
.tz-pregunta button { background: #fff; color: #2563eb; }
.tz-intento { background: #fde047; color: #713f12; border-radius: 9999px; padding: .1rem .6rem; }
.tz-panel { display: flex; flex-direction: column; gap: .5rem; background: #fff; border: 2px solid #93c5fd; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #3b82f6; padding: .75rem; }
:root.oscuro .tz-panel { background: #202329; border-color: #1d4ed8; box-shadow: 0 9px 20px -7px #1e3a8a; }
.vista-completa .ajuste-caja > .modo-juego .tz-panel { background: #fff; border: 2px solid #93c5fd; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #3b82f6; padding: .75rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego .tz-panel { background: #202329; border-color: #1d4ed8; box-shadow: 0 9px 20px -7px #1e3a8a; }
.tz-estado { display: flex; align-items: center; justify-content: center; min-height: 2.5rem; text-align: center; font-size: 1rem; line-height: 1.2; }
.tz-estado:not(.tz-verde):not(.tz-rojo) { color: #1d4ed8; } :root.oscuro .tz-estado:not(.tz-verde):not(.tz-rojo) { color: #93c5fd; }
.tz-botones { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; }
.tz-botones > :first-child { grid-column: 1 / -1; }
.tz-botones button { border-radius: 1.1rem; }
.tz-botones button:not(.tz-comprobar) { --k: #2563eb; border: 2px solid var(--k); background: color-mix(in srgb, var(--k) 10%, #fff); color: #1e3a8a; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); }
:root.oscuro .tz-botones button:not(.tz-comprobar) { background: color-mix(in srgb, var(--k) 22%, #1c1f26); color: #dbeafe; }
.tz-botones button:not(.tz-comprobar):nth-child(3) { --k: #f59e0b; } .tz-botones button:not(.tz-comprobar):nth-child(4) { --k: #8b5cf6; }
.tz-botones button:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.tz-botones button:disabled { opacity: .5; }
.tz-pista { display: none; }
.tz-largo { display: none; }
.tz-verde { color: var(--tz-verde); }
.tz-rojo { color: var(--tz-rojo); }
.tz button:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
/* Celular en vertical: primero marcador y consigna, luego el papel (todo el alto libre) y abajo el mensaje y los botones. */
.tz-escena { display: flex; flex-direction: column; gap: .4rem; }
.tz-panel { display: contents; }
.tz-panel > * { order: 1; }
.tz-lado { order: 0; flex: 1; min-width: 0; min-height: 7rem; }
.tz-panel > .tz-marcador { order: -3; } .tz-panel > .tz-pregunta { order: -2; }
.tz-panel > .tz-estado, .tz-panel > .tz-botones, .tz-panel > .tz-entra { background: #fff; border-inline: 3px solid #93c5fd; }
@media (max-width: 640px) {
  .tarjeta.tz { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .tarjeta.tz { border-radius: 0; border-width: 0 !important; }
  .tz-lienzo { border-width: 2px; box-shadow: 0 9px 20px -7px #eab308; border-radius: 1.1rem; }
  .tz-pregunta { padding-block: .25rem; } .tz-pregunta p { font-size: 1.05rem; line-height: 1.15; }
  .tz-estado { min-height: 0; font-size: .9rem; }
  .tz-botones button { min-height: 2.9rem !important; }
}
/* Pantallas anchas o celular en horizontal: papel a la izquierda y panel a la derecha (marcador, consigna, mensaje y botones). */
@media (min-width: 768px) and (min-height: 521px), (min-width: 640px) and (orientation: landscape) {
  .tz-escena { flex-direction: row; align-items: stretch; justify-content: center; gap: clamp(1rem, 3vw, 3rem); }
  .tz-lado { flex: 0 1 auto; order: 0; }
  .tz-panel { display: flex; width: clamp(15rem, 34vw, 26rem); flex-shrink: 0; justify-content: center; align-self: center; max-height: 100%; }
  .tz-panel > * { order: 0; }
  .tz-panel > .tz-estado, .tz-panel > .tz-botones, .tz-panel > .tz-entra { background: transparent; border-inline: 0; }
  .tz-botones { grid-template-columns: 1fr; }
  .tz-pista { display: flex; }
  .tz-corto { display: none; } .tz-largo { display: inline; }
}
@media (min-width: 768px) and (min-height: 521px) { .tz-estado { min-height: 4rem; font-size: 1.125rem; } }
/* Celular en horizontal (poco alto): todo compacto. */
@media (max-height: 520px) and (orientation: landscape) {
  .tz-panel { padding: .4rem; gap: .3rem; width: clamp(13rem, 36vw, 20rem); }
  .tz-estado { min-height: 0; font-size: .85rem; }
  .tz-botones { grid-template-columns: 1fr 1fr 1fr; } .tz-botones button { min-height: 2.4rem !important; font-size: .8rem; }
  .tz-corto { display: inline; } .tz-largo { display: none; }
  .tz-pregunta p { font-size: 1rem; } .tz-star { width: 2rem; height: 2rem; }
  .tz-pista { display: none; }
}
.tz-mano { font-size: clamp(2rem, 7%, 3.4rem); transform: translate(-32%, -6%); filter: drop-shadow(0 3px 4px rgb(0 0 0 / .3)); animation: tz-mano .5s ease-in-out infinite alternate }
@keyframes tz-mano { from { translate: 0 0 } to { translate: 2px 3px } }
@keyframes tz-estrella { 0% { transform: scale(0) rotate(-40deg); opacity: 0 } 70% { transform: scale(1.25) rotate(8deg); opacity: 1 } 100% { transform: scale(1) rotate(0) } }
.tz-estrella { animation: tz-estrella .5s cubic-bezier(.34, 1.56, .64, 1) backwards }
@keyframes tz-entra { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
.tz-entra { animation: tz-entra .25s ease-out }
@media (prefers-reduced-motion: reduce) { .tz-mano, .tz-estrella, .tz-entra { animation: none } }
`;
