import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowBigUp, ChevronLeft, ChevronRight, Keyboard } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import {
  LETRAS, VIDAS_PLATAFORMAS, cajaFicha, cajaPuerta, crearJugador, cuerpo, generarNivel, paso,
  puntosPlataformas, rondasDe, segundosDe, solapa, teclaAAccion, textoFicha,
} from '../../dominio/juegos/plataformasLogica.js';

// Salta y responde
// El niño recorre plataformas, toma la ficha con la respuesta correcta y llega a la puerta antes de que se
// acabe el tiempo. Una ficha equivocada quita una vida (y se apaga); si se acaba el tiempo se pierde una vida
// y la misma pregunta vuelve con otro nivel. Sirve para cualquier materia y grado (formato de `rondas`).
// Controles: A/D o flechas y W/↑/espacio; en pantallas táctiles, botones ◀ ▶ y «Saltar».
//
// { tipo: "salta-responde", titulo?, instruccion?, segundos?: 15..90,
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }   (alias: preguntas)

/** Celular en vertical: el juego usa un mundo alto y una distribución compacta. Se decide al empezar. */
const esCelularVertical = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches;

/** El dibujo del niño se ve un poco más grande que su caja de choque (que es más pequeña: perdona los roces). */
const ESCALA_NINO = 1.2;

const COLORES = ['#2563eb', '#db2777', '#16a34a', '#d97706'];
const PAUSA_OK_MS = 1500;
const PAUSA_FALLO_MS = 1500;

const ESTILOS = `
@keyframes pp-flota { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-.12px) } }
@keyframes pp-brilla { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
.pp-ficha { animation: pp-flota 1.6s ease-in-out infinite; }
.pp-brilla { animation: pp-brilla 1.1s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .pp-ficha, .pp-brilla { animation: none; } }
`;

// Estilo infantil (naranja) y animaciones: solo CSS, no tocan la lógica ni el mundo SVG (el niño lo mueve el bucle).
// La escena conserva su borde de 2 px (sin cambiar de tamaño) y suma el anillo de color de afuera.
const ESTILOS_TEMA = `${cssMarcoInfantil('ki-salta', PALETAS.naranja)}
.ki-salta .escenario { border-color: #fdba74; }
.ki-salta .pp-consigna { animation: ki-salta-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-salta .pp-op { --k: #2563eb; animation: ki-salta-pop .42s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-salta .pp-op:nth-child(2) { --k: #db2777; animation-delay: .06s; } .ki-salta .pp-op:nth-child(3) { --k: #16a34a; animation-delay: .12s; } .ki-salta .pp-op:nth-child(4) { --k: #d97706; animation-delay: .18s; }
.ki-salta .pp-op:not(.pp-bien):not(.pp-mal) { border-width: 2px; border-color: var(--k); background: color-mix(in srgb, var(--k) 10%, var(--color-superficie)); box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 65%, transparent); }
.ki-salta .pp-op.pp-bien { border-width: 2px; animation: ki-salta-salto .6s cubic-bezier(.34,1.56,.64,1); }
.ki-salta .pp-op.pp-mal { animation: ki-salta-tiembla .45s ease-in-out; }
.ki-salta .pp-mover { background: color-mix(in srgb, #ea580c 14%, var(--color-superficie)); color: #c2410c; border: 2px solid #ea580c; box-shadow: 0 8px 18px -6px #9a3412; transition: transform .1s, box-shadow .1s; }
:root.oscuro .ki-salta .pp-mover { color: color-mix(in srgb, #ea580c 45%, #fff); }
.ki-salta .pp-saltar { background: #c2410c; color: #ffffff; border: 2px solid #9a3412; box-shadow: 0 9px 20px -7px #9a3412; transition: transform .1s, box-shadow .1s; }
.ki-salta :is(.pp-mover, .pp-saltar):active { transform: translateY(4px); box-shadow: none; }
@keyframes ki-salta-baja { from { opacity: 0; transform: translateY(-12px) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes ki-salta-pop { from { opacity: 0; transform: scale(.8) translateY(8px); } 70% { opacity: 1; transform: scale(1.04); } to { opacity: 1; transform: none; } }
@keyframes ki-salta-salto { 0% { transform: none; } 30% { transform: translateY(-7px) scale(1.05); } 60% { transform: translateY(0) scale(.98); } 100% { transform: none; } }
@keyframes ki-salta-tiembla { 0%, 100% { transform: none; } 20% { transform: translateX(-7px) rotate(-1.5deg); } 40% { transform: translateX(6px) rotate(1.5deg); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
@media (prefers-reduced-motion: reduce) { .ki-salta :is(.pp-consigna, .pp-op) { animation: none !important; } }
`;

export default function SaltaResponde({ actividad, onComplete }) {
  const rondas = useMemo(() => rondasDe(actividad), [actividad]);
  const segundos = useMemo(() => segundosDe(actividad), [actividad]);
  const [vertical] = useState(esCelularVertical);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('juego'); // juego | ok | perdida
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_PLATAFORMAS);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [agotadas, setAgotadas] = useState(0);
  const [nivel, setNivel] = useState(null);
  const [tomadas, setTomadas] = useState([]); // opciones ya tomadas (equivocadas) en esta pregunta
  const [abierta, setAbierta] = useState(false);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [clave, setClave] = useState(0);

  const ronda = rondas[i];
  const personaje = useRef(null);
  const miembros = useRef({}); // brazos y piernas (se mueven al caminar y saltar)
  const jugador = useRef(crearJugador(1, 11));
  const entrada = useRef({ izq: false, der: false, salto: false });
  const refs = useRef({ nivel: null, abierta: false, etapa: 'juego', tomadas: new Set(), errorEnRonda: false, tiempos: [], avisoPuerta: 0, vidas: VIDAS_PLATAFORMAS, racha: 0, plantilla: null });
  const timers = useRef(new Set());
  const accion = useRef({});

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const irA = (e) => {
    refs.current.etapa = e;
    setEtapa(e);
  };

  /** Nivel nuevo para la pregunta `indice`. `repite`: la misma pregunta tras agotarse el tiempo. */
  const prepararRonda = (indice, repite = false) => {
    const r = rondas[indice];
    if (!r) return;
    const n = generarNivel(r.opciones.length, Math.random, refs.current.plantilla, vertical);
    const s = refs.current;
    s.nivel = n;
    s.plantilla = n.id;
    s.abierta = false;
    s.tomadas = new Set();
    s.avisoPuerta = 0;
    if (!repite) s.errorEnRonda = false;
    jugador.current = crearJugador(n.inicio.x, n.inicio.y);
    entrada.current = { izq: false, der: false, salto: false };
    setNivel(n);
    setTomadas([]);
    setAbierta(false);
    setAviso(null);
    setClave((c) => c + 1);
    irA('juego');
  };

  const empezar = () => {
    const s = refs.current;
    s.errorEnRonda = false;
    s.tiempos = [];
    s.vidas = VIDAS_PLATAFORMAS;
    s.racha = 0;
    s.plantilla = null;
    setI(0);
    setVidas(VIDAS_PLATAFORMAS);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setAgotadas(0);
    setFase('juego');
    prepararRonda(0);
  };

  const perderVida = (texto, despues) => {
    const s = refs.current;
    s.racha = 0;
    setRacha(0);
    s.vidas -= 1;
    setVidas(s.vidas);
    if (s.vidas <= 0) {
      irA('perdida');
      setAviso({ tipo: 'mal', texto: 'Se acabaron las vidas.' });
      esperar(() => setFase('fin'), PAUSA_FALLO_MS);
    } else {
      setAviso({ tipo: 'mal', texto });
      despues?.();
    }
  };

  const fraccion = useCuentaRegresiva(
    segundos,
    fase === 'juego' && etapa === 'juego',
    () => {
      if (refs.current.etapa !== 'juego') return;
      irA('perdida');
      refs.current.errorEnRonda = true;
      setAgotadas((a) => a + 1);
      sonar('choque');
      vibrar([90, 40, 90]);
      perderVida('¡Se acabó el tiempo! −1 vida. Vuelve la misma pregunta.', () => esperar(() => prepararRonda(i, true), PAUSA_FALLO_MS));
    },
    clave,
  );
  const fr = fraccion ?? 1;

  // Acciones que el bucle del juego llama (siempre ven el estado más reciente)
  accion.current.recoger = (ficha) => {
    const s = refs.current;
    if (s.etapa !== 'juego' || s.tomadas.has(ficha.opcion)) return;
    s.tomadas.add(ficha.opcion);
    if (ficha.opcion === ronda.correcta) {
      s.abierta = true;
      setAbierta(true);
      setTomadas([...s.tomadas]);
      sonar('moneda');
      vibrar(30);
      setAviso({ tipo: 'ok', texto: '¡Esa es! Corre a la puerta.' });
    } else {
      s.errorEnRonda = true;
      setFallos((f) => f + 1);
      setTomadas([...s.tomadas]);
      sonar('incorrecto');
      vibrar([60, 30, 60]);
      perderVida('Esa no es. −1 vida. Busca otra ficha.');
    }
  };
  accion.current.llegar = () => {
    const s = refs.current;
    if (s.etapa !== 'juego') return;
    if (!s.abierta) {
      const ahora = performance.now();
      if (ahora - s.avisoPuerta > 1800) {
        s.avisoPuerta = ahora;
        sonar('click');
        setAviso({ tipo: 'info', texto: 'La puerta está cerrada: primero toma la ficha con la respuesta correcta.' });
      }
      return;
    }
    irA('ok');
    const primerIntento = !s.errorEnRonda;
    const nuevaRacha = s.racha + 1;
    s.racha = nuevaRacha;
    const p = puntosPlataformas({ fraccion: fr, racha: nuevaRacha, primerIntento });
    s.tiempos.push(Math.round((1 - fr) * segundos * 10) / 10);
    setRacha(nuevaRacha);
    setMejorRacha((m) => Math.max(m, nuevaRacha));
    setPuntos((x) => x + p.total);
    if (primerIntento) setAciertos((a) => a + 1);
    sonar('correcto');
    vibrar([30, 30, 70]);
    setAviso({ tipo: 'ok', texto: `¡Muy bien!${nuevaRacha > 1 ? ` · racha de ${nuevaRacha}` : ''}${ronda.explicacion ? ` — ${ronda.explicacion}` : ''}` });
    esperar(() => {
      if (i + 1 >= rondas.length) setFase('fin');
      else {
        setI(i + 1);
        prepararRonda(i + 1);
      }
    }, ronda.explicacion ? PAUSA_OK_MS + 1500 : PAUSA_OK_MS);
  };

  // Teclado
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const cambiar = (e, valor) => {
      const a = teclaAAccion(e.key);
      if (!a) return;
      e.preventDefault();
      entrada.current[a] = valor;
    };
    const abajo = (e) => cambiar(e, true);
    const arriba = (e) => cambiar(e, false);
    const soltarTodo = () => (entrada.current = { izq: false, der: false, salto: false });
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    window.addEventListener('blur', soltarTodo);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
      window.removeEventListener('blur', soltarTodo);
    };
  }, [fase]);

  // Bucle del juego: la física y el dibujo del niño van directo al DOM (sin setState por cuadro)
  useEffect(() => {
    if (fase !== 'juego' || !nivel) return undefined;
    let raf;
    let antes = performance.now();
    const cuadro = (t) => {
      const dt = (t - antes) / 1000;
      antes = t;
      const e = jugador.current;
      const s = refs.current;
      const nv = s.nivel; // siempre el nivel vigente (al reiniciar, el cuadro anterior aún tendría el viejo)
      if (s.etapa === 'juego' && nv) {
        paso(e, entrada.current, dt, nv.plataformas, nv.mundo);
        const c = cuerpo(e);
        for (const f of nv.fichas) if (!s.tomadas.has(f.opcion) && solapa(c, cajaFicha(f))) accion.current.recoger(f);
        if (solapa(c, cajaPuerta(nv.puerta))) accion.current.llegar();
      }
      if (personaje.current) {
        const camina = e.suelo && e.vx !== 0;
        const rebote = camina ? Math.abs(Math.sin(t / 90)) * 0.05 : 0;
        personaje.current.setAttribute('transform', `translate(${e.x.toFixed(3)} ${(e.y - rebote).toFixed(3)}) scale(${e.dir * ESCALA_NINO} ${ESCALA_NINO})`);
        // Pasos al caminar; en el aire abre piernas y levanta los brazos
        const m = miembros.current;
        const paso = camina ? Math.sin(t / 90) * 28 : 0;
        const aire = !e.suelo;
        m.piernaA?.setAttribute('transform', `rotate(${aire ? -24 : -paso} 0.06 -0.26)`);
        m.piernaB?.setAttribute('transform', `rotate(${aire ? 20 : paso} -0.06 -0.26)`);
        m.brazoA?.setAttribute('transform', `rotate(${aire ? -150 : -paso * 0.9} 0.2 -0.58)`);
        m.brazoB?.setAttribute('transform', `rotate(${aire ? -120 : paso * 0.9} -0.2 -0.58)`);
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase, nivel]);

  const sostener = (accionNombre) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      entrada.current[accionNombre] = true;
    },
    onPointerUp: () => (entrada.current[accionNombre] = false),
    onPointerCancel: () => (entrada.current[accionNombre] = false),
    onLostPointerCapture: () => (entrada.current[accionNombre] = false),
    onContextMenu: (e) => e.preventDefault(),
  });

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ArrowBigUp}
        titulo={actividad.titulo || 'Salta y responde'}
        instruccion={actividad.instruccion || 'Lee la pregunta, salta por las plataformas, toma la ficha con la respuesta correcta y llega a la puerta antes de que se acabe el tiempo.'}
        color="#0e7490"
        reglas={[`${VIDAS_PLATAFORMAS} vidas`, `${segundos} s por pregunta`, 'Una ficha mala quita una vida']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas! Inténtalo otra vez.' : `¡Llegaste a la última puerta!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha}.` : ''}`}
        onRepetir={empezar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { puntos, mejorRacha, fallos, agotadas, tiempoMedio: refs.current.tiempos.length ? Math.round((refs.current.tiempos.reduce((a, b) => a + b, 0) / refs.current.tiempos.length) * 10) / 10 : 0 },
          })
        }
      />
    );

  if (!ronda || !nivel) return null;

  const { ancho: AN, alto: AL } = nivel.mundo;
  const VB = `0 0 ${AN} ${AL}`;
  const hayLargas = ronda.opciones.some((o) => String(o).trim().length > 4);
  const colorAviso = aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave';

  return (
    <div className="tarjeta ki-salta">
      <style>{ESTILOS}</style>
      <style>{ESTILOS_TEMA}</style>
      <Marcador puntos={puntos} vidas={vidas} maxVidas={VIDAS_PLATAFORMAS} combo={racha} tiempo={fr} progreso={`${i + 1}/${rondas.length}`} />

      <div key={`c${i}`} className={`ki-consigna pp-consigna flex items-start gap-2 ${vertical ? 'mb-2' : 'mb-3'}`}>
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
        <h2 className={`leading-snug font-black ${vertical ? 'text-base' : 'text-lg sm:text-xl'}`}>{ronda.pregunta}</h2>
      </div>

      <div className={`escenario escenario-lleno ${vertical ? '[--ratio:0.75]' : '[--ratio:1.3333]'} relative overflow-hidden rounded-3xl border-2 border-borde select-none`} style={{ aspectRatio: vertical ? '3 / 4' : '4 / 3', containerType: 'size', background: 'linear-gradient(#7dd3fc, #e0f2fe)' }}>
        <svg viewBox={VB} className="absolute inset-0 size-full" role="img" aria-label="Escenario con plataformas, fichas de respuesta y una puerta">
          {/* nubes */}
          <g fill="#ffffff" opacity=".85">
            <ellipse cx={AN * 0.2} cy="2.2" rx="1.5" ry=".5" />
            <ellipse cx={AN * 0.2 + 0.9} cy="1.9" rx=".9" ry=".5" />
            <ellipse cx={AN * 0.78} cy={vertical ? 5.5 : 1.4} rx="1.6" ry=".5" />
            <ellipse cx={AN * 0.78 + 0.9} cy={vertical ? 5.2 : 1.1} rx=".9" ry=".45" />
          </g>
          {/* plataformas (la primera es el suelo) */}
          {nivel.plataformas.map((p, k) => (
            <g key={k}>
              <rect x={p.x} y={p.y} width={p.w} height={k === 0 ? AL - p.y : 0.55} rx={k === 0 ? 0 : 0.18} fill="#92400e" />
              <rect x={p.x} y={p.y} width={p.w} height="0.28" rx="0.14" fill="#22c55e" />
            </g>
          ))}
          {/* puerta */}
          {(() => {
            const c = cajaPuerta(nivel.puerta);
            return (
              <g>
                {abierta && <rect x={c.x - 0.2} y={c.y - 0.2} width={c.w + 0.4} height={c.h + 0.2} rx="0.5" fill="#fde047" className="pp-brilla" />}
                <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="0.45" fill={abierta ? '#fef3c7' : '#7c2d12'} stroke="#431407" strokeWidth="0.1" />
                <text x={c.x + c.w / 2} y={c.y + c.h * 0.66} textAnchor="middle" fontSize="0.8">{abierta ? '🚪' : '🔒'}</text>
              </g>
            );
          })()}
          {/* fichas de respuesta */}
          {nivel.fichas.map((f) => {
            const c = cajaFicha(f);
            const tomada = tomadas.includes(f.opcion);
            const correcta = tomada && f.opcion === ronda.correcta;
            if (correcta) return null;
            const texto = textoFicha(ronda.opciones[f.opcion], f.opcion);
            return (
              <g key={f.opcion} className={tomada ? '' : 'pp-ficha'} opacity={tomada ? 0.45 : 1}>
                <circle cx={c.x + c.w / 2} cy={c.y + c.h / 2} r={c.w / 2} fill={tomada ? '#94a3b8' : COLORES[f.opcion]} stroke="#ffffff" strokeWidth="0.1" />
                <text x={c.x + c.w / 2} y={c.y + c.h / 2 + 0.26} textAnchor="middle" fontSize={texto.length > 3 ? 0.42 : texto.length > 2 ? 0.52 : 0.78} fontWeight="900" fill="#ffffff">{tomada ? '✕' : texto}</text>
              </g>
            );
          })}
          {/* el niño (dibujo propio, tema neutro): mochila, camisa, short y zapatos */}
          <g ref={personaje} transform={`translate(${nivel.inicio.x} ${nivel.inicio.y})`}>
            <ellipse cx="0" cy="0" rx="0.3" ry="0.05" fill="#0f172a" opacity=".18" />
            <rect x="-0.4" y="-0.66" width="0.2" height="0.3" rx="0.07" fill="#16a34a" />
            <g ref={(el) => (miembros.current.piernaB = el)}>
              <rect x="-0.17" y="-0.28" width="0.12" height="0.22" rx="0.05" fill="#e8b48a" />
              <rect x="-0.2" y="-0.08" width="0.2" height="0.08" rx="0.04" fill="#dc2626" />
            </g>
            <g ref={(el) => (miembros.current.brazoB = el)}>
              <rect x="-0.26" y="-0.6" width="0.1" height="0.26" rx="0.05" fill="#e8b48a" />
            </g>
            <rect x="-0.25" y="-0.44" width="0.5" height="0.2" rx="0.07" fill="#1d4ed8" />
            <rect x="-0.23" y="-0.66" width="0.46" height="0.28" rx="0.1" fill="#f97316" />
            <g ref={(el) => (miembros.current.piernaA = el)}>
              <rect x="0.04" y="-0.28" width="0.12" height="0.22" rx="0.05" fill="#e8b48a" />
              <rect x="0.01" y="-0.08" width="0.22" height="0.08" rx="0.04" fill="#dc2626" />
            </g>
            <circle cx="0" cy="-0.8" r="0.2" fill="#f1c9a5" />
            <path d="M-0.22 -0.82 Q-0.2 -1.02 0.02 -1.01 Q0.22 -1 0.21 -0.82 Q0.12 -0.9 0.02 -0.9 Q-0.1 -0.9 -0.22 -0.82 Z" fill="#4a2c17" />
            <circle cx="0.07" cy="-0.79" r="0.03" fill="#1e293b" />
            <circle cx="0.16" cy="-0.79" r="0.03" fill="#1e293b" />
            <path d="M0.07 -0.7 Q0.12 -0.66 0.17 -0.7" fill="none" stroke="#9a3412" strokeWidth="0.03" strokeLinecap="round" />
            <g ref={(el) => (miembros.current.brazoA = el)}>
              <rect x="0.16" y="-0.6" width="0.1" height="0.26" rx="0.05" fill="#e8b48a" />
            </g>
          </g>
        </svg>
      </div>

      <ul key={`r${i}`} className={`${vertical ? (hayLargas ? 'mt-2 grid grid-cols-2 gap-1.5' : 'sr-only') : 'mt-3 grid gap-2 sm:grid-cols-2'}`} aria-label="Respuestas">
        {ronda.opciones.map((o, k) => {
          const tomada = tomadas.includes(k);
          const buena = tomada && k === ronda.correcta;
          return (
            <li key={k} className={`pp-op ${buena ? 'pp-bien' : tomada ? 'pp-mal' : ''} flex items-center gap-2 rounded-xl border-2 px-2 ${vertical ? 'py-1 text-xs' : 'py-1.5 text-sm'} font-bold ${buena ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : tomada ? 'border-borde text-suave line-through opacity-60' : 'border-borde'}`}>
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-black text-[#ffffff]" style={{ background: COLORES[k] }}>{LETRAS[k]}</span>
              <span className="min-w-0">{o}</span>
              {buena && <span aria-hidden="true">✓</span>}
            </li>
          );
        })}
      </ul>

      <p className={`mt-1 text-center font-extrabold ${vertical ? 'min-h-5 text-xs' : 'mt-2 min-h-7 text-sm'} ${colorAviso}`} role="status" aria-live="polite">{aviso?.texto || ''}</p>

      {/* Izquierda a la izquierda, derecha a la derecha y saltar al centro: los tres llenan el ancho */}
      <div className="mt-1 grid grid-cols-[1fr_1.5fr_1fr] gap-2 select-none">
        <button type="button" aria-label="Mover a la izquierda" className={`pp-mover flex w-full touch-none items-center justify-center rounded-2xl bg-slate-200 text-tinta active:bg-slate-300 ${vertical ? 'h-[4.5rem]' : 'h-16'}`} {...sostener('izq')}><ChevronLeft className="size-9" aria-hidden="true" /></button>
        <button type="button" aria-label="Saltar" className={`pp-saltar flex w-full touch-none items-center justify-center gap-1 rounded-2xl bg-marca-600 px-2 text-base font-black text-[#ffffff] active:bg-marca-700 ${vertical ? 'h-[4.5rem]' : 'h-16'}`} {...sostener('salto')}><ArrowBigUp className="size-7" aria-hidden="true" /> Saltar</button>
        <button type="button" aria-label="Mover a la derecha" className={`pp-mover flex w-full touch-none items-center justify-center rounded-2xl bg-slate-200 text-tinta active:bg-slate-300 ${vertical ? 'h-[4.5rem]' : 'h-16'}`} {...sostener('der')}><ChevronRight className="size-9" aria-hidden="true" /></button>
      </div>
      <p className="mt-2 hidden items-center justify-center gap-1.5 text-xs font-bold text-suave sm:flex">
        <Keyboard className="size-4" aria-hidden="true" /> A / D o flechas para moverte · W, ↑ o espacio para saltar
      </p>
    </div>
  );
}
