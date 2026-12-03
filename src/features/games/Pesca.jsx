import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Fish, Flame, Hand, Keyboard } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import Confetti from '../../components/ui/Confetti.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from './etiquetas.js';
import { ESCENA, anzueloY, crearPeces, pezEnAnzuelo, posicionPez, puntosPesca, suave } from './pesca.js';

// Pesca submarina (1.º de Básica)
// El anzuelo baja y sube solo; los peces nadan de lado a lado con una respuesta cada uno.
// El niño toca la pantalla (o «¡Pescar!», o Espacio/Enter) cuando el anzuelo toca un pez:
// lo engancha y lo sube. Pez correcto → celebración; incorrecto → vida menos y el pez escapa.
//
// { tipo: "pesca", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["🐟 Pez", "🦀 Cangrejo"], correcta: 0, explicacion? }] }

const { ancho: W, alto: H, superficie: SUP, anzueloX: HX } = ESCENA;
const PUNTA_CANA = { x: HX, y: 26 };
const ARRIBA_FUERA = 44; // hasta dónde sube el anzuelo al sacar un pez
const LARGO_PEZ = 62; // de la boca al centro del pez
const ANCHO_CARTEL = 84;
const DUR_SUBIR = 950;
const DUR_ESCAPAR = 1100;
const DUR_AL_BOTE = 750;
const ENFRIAMIENTO = 800; // ms tras un tirón en vacío
// Colores de los peces: [cuerpo, borde/aleta, detalle]
const COLORES = [
  ['#fb923c', '#c2410c', '#fed7aa'],
  ['#f472b6', '#be185d', '#fbcfe8'],
  ['#4ade80', '#15803d', '#bbf7d0'],
  ['#a78bfa', '#6d28d9', '#ddd6fe'],
];
const VIBRA_ENGANCHE = 40;
const VIBRA_OK = [60, 40, 120];
const VIBRA_FALLO = [100, 50, 100];

/** Feedback háptico: solo si el navegador lo soporta. */
function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

// Animaciones decorativas (burbujas, algas, olas). Se apagan con «reducir movimiento».
const ESTILOS = `
@keyframes pz-sube { 0% { transform: translateY(0); opacity: 0 } 10% { opacity: .8 } 100% { transform: translateY(-380px); opacity: 0 } }
@keyframes pz-alga { 0%,100% { transform: rotate(-5deg) } 50% { transform: rotate(5deg) } }
@keyframes pz-ola { 0%,100% { transform: translateX(0) } 50% { transform: translateX(-14px) } }
@keyframes pz-bote { 0%,100% { transform: translateY(0) rotate(-1.5deg) } 50% { transform: translateY(2px) rotate(1.5deg) } }
@keyframes pz-texto { 0% { transform: scale(.4); opacity: 0 } 25% { transform: scale(1.15); opacity: 1 } 80% { transform: scale(1); opacity: 1 } 100% { transform: scale(1); opacity: 0 } }
.pz-burbuja { animation: pz-sube var(--d, 6s) linear infinite; animation-delay: var(--r, 0s) }
.pz-alga { transform-box: fill-box; transform-origin: 50% 100%; animation: pz-alga 3.4s ease-in-out infinite; animation-delay: var(--r, 0s) }
.pz-ola { animation: pz-ola 4s ease-in-out infinite }
.pz-bote { transform-box: fill-box; transform-origin: 50% 100%; animation: pz-bote 3s ease-in-out infinite }
.pz-texto { animation: pz-texto 1.6s ease-out forwards }
@media (prefers-reduced-motion: reduce) { .pz-burbuja, .pz-alga, .pz-ola, .pz-bote { animation: none } .pz-burbuja { opacity: .5 } .pz-texto { animation: none } }
`;

const BURBUJAS = [
  { x: 34, y: 470, r: 5, d: 7, retraso: 0 },
  { x: 58, y: 480, r: 3, d: 5.5, retraso: 2 },
  { x: 300, y: 475, r: 4, d: 6.5, retraso: 1 },
  { x: 326, y: 485, r: 6, d: 8, retraso: 3.5 },
  { x: 250, y: 488, r: 3, d: 6, retraso: 4.2 },
  { x: 110, y: 488, r: 4, d: 7.5, retraso: 5 },
];

export default function Pesca({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const uid = useId().replace(/:/g, '');
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [intentos, setIntentos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'nada', texto }
  const [fuera, setFuera] = useState([]); // peces que escaparon en esta ronda (índice de pez)
  const [confeti, setConfeti] = useState(0);
  const [celebra, setCelebra] = useState(0); // texto grande «¡Lo pescaste!»
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const n = Math.min(4, Math.max(2, ronda?.opciones?.length || 2));

  // Peces de la ronda: parámetros de nado + qué opción lleva cada uno (orden mezclado).
  const { peces, orden } = useMemo(
    () => ({ peces: crearPeces(n), orden: mezclar(Array.from({ length: n }, (_, k) => k)) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i, n, partida],
  );

  // Estado de la animación en refs (60 veces por segundo sin re-renderizar React)
  const juego = useRef({ estado: 'buscar', tAnz: 0, tPeces: 0, contacto: -1, anim: null, tiron: 0, enfriar: 0, fuera: new Set() });
  const refsPez = useRef([]);
  const refsCuerpo = useRef([]);
  const refsResalte = useRef([]);
  const anzuelo = useRef(null);
  const sedal = useRef(null);
  const brillo = useRef(null);
  const temporizadores = useRef([]);
  const despues = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  // Cada ronda nueva: el anzuelo vuelve arriba y todos los peces nadan.
  useEffect(() => {
    const j = juego.current;
    j.estado = 'buscar';
    j.tAnz = 0;
    j.anim = null;
    j.contacto = -1;
    j.fuera = new Set();
  }, [peces]);

  /** El pez enganchado llegó arriba: comprueba la respuesta. */
  const resolver = useRef(() => {});
  resolver.current = (k, pos) => {
    const j = juego.current;
    const opcion = orden[k];
    if (opcion === ronda.correcta) {
      j.estado = 'resultado';
      j.anim = { tipo: 'bote', pez: k, t0: performance.now(), desde: pos };
      sonar('correcto');
      vibrar(VIBRA_OK);
      const nuevaRacha = racha + 1;
      const ganados = puntosPesca(nuevaRacha);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setConfeti((c) => c + 1);
      setCelebra((c) => c + 1);
      setAviso({ tipo: 'ok', texto: `¡Lo pescaste! +${ganados}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      despues(() => {
        setAviso(null);
        setCelebra(0);
        setFuera([]);
        if (i + 1 >= rondas.length) setFase('fin');
        else setI(i + 1);
      }, ronda.explicacion ? 2600 : 1900);
    } else {
      j.estado = 'resultado';
      j.anim = { tipo: 'escapar', pez: k, t0: performance.now(), desde: pos, lado: pos.x < W / 2 ? -1 : 1 };
      j.fuera.add(k);
      sonar('incorrecto');
      vibrar(VIBRA_FALLO);
      setRacha(0);
      setFuera((f) => [...f, k]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? '¡Uy! Ese pez no era. ¡Se escapó! Prueba con otro.' : '¡Se acabaron las vidas!' });
      despues(() => {
        if (v <= 0) return setFase('fin');
        j.anim = null;
        j.tAnz = 0; // el anzuelo vuelve a bajar desde arriba
        j.estado = 'buscar';
        setAviso(null);
      }, 1500);
    }
  };

  /** Intento de pesca: toque, botón o teclado. */
  const pescar = useCallback(() => {
    const j = juego.current;
    if (j.estado !== 'buscar') return;
    const ahora = performance.now();
    if (ahora < j.enfriar) return;
    setIntentos((x) => x + 1);
    const k = j.contacto;
    if (k < 0) {
      // Tirón en vacío: sin castigo, pero con una pausa corta para que no se toque sin parar.
      j.enfriar = ahora + ENFRIAMIENTO;
      j.tiron = ahora;
      sonar('paso');
      setAviso({ tipo: 'nada', texto: '¡Nada por aquí! Espera a que pase un pez.' });
      despues(() => setAviso((a) => (a?.tipo === 'nada' ? null : a)), 1300);
      return;
    }
    j.estado = 'subiendo';
    j.anim = { tipo: 'subir', pez: k, t0: ahora, desde: anzueloY(j.tAnz) };
    j.contacto = -1;
    sonar('moneda');
    vibrar(VIBRA_ENGANCHE);
    setAviso({ tipo: 'nada', texto: '¡Picó! Subiendo…' });
  }, []);

  // ---------- Teclado: Espacio / Enter para pescar ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.target.closest?.('button, a, input, textarea, select, [role="button"]')) return; // ya tienen su propia acción
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) pescar();
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  }, [fase, pescar]);

  // ---------- Bucle de animación ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.05, (t - anterior) / 1000);
      anterior = t;
      const j = juego.current;
      j.tPeces += dt;
      let hy;
      if (j.estado === 'buscar') {
        j.tAnz += dt;
        // pequeño tirón hacia arriba al pescar en vacío
        const tir = t - j.tiron < 300 ? Math.sin(((t - j.tiron) / 300) * Math.PI) * 22 : 0;
        hy = anzueloY(j.tAnz) - tir;
      } else if (j.anim?.tipo === 'subir') {
        const p = (t - j.anim.t0) / DUR_SUBIR;
        hy = j.anim.desde + (ARRIBA_FUERA - j.anim.desde) * suave(p);
        if (p >= 1 && !j.anim.listo) {
          j.anim.listo = true;
          resolver.current(j.anim.pez, { x: HX, y: hy + LARGO_PEZ });
        }
      } else {
        hy = ARRIBA_FUERA;
      }

      const posiciones = peces.map((p, k) => (j.fuera.has(k) || j.anim?.pez === k ? null : posicionPez(p, j.tPeces)));
      const contacto = j.estado === 'buscar' ? pezEnAnzuelo({ x: HX, y: hy }, posiciones) : -1;
      j.contacto = contacto;

      peces.forEach((_, k) => {
        const g = refsPez.current[k];
        const cuerpo = refsCuerpo.current[k];
        const resalte = refsResalte.current[k];
        if (!g || !cuerpo) return;
        let x;
        let y;
        let escala = 1;
        let opacidad = 1;
        let rot = 0;
        let sx = 1;
        const a = j.anim?.pez === k ? j.anim : null;
        if (a?.tipo === 'subir') {
          // colgado del anzuelo, con la cabeza hacia arriba, coleteando
          x = HX;
          y = hy + LARGO_PEZ;
          rot = -90 + Math.sin(t / 70) * 14;
          sx = 1;
        } else if (a?.tipo === 'bote') {
          // salta en arco hasta el bote y se hace pequeño
          const p = Math.min(1, (t - a.t0) / DUR_AL_BOTE);
          const q = suave(p);
          x = a.desde.x + (96 - a.desde.x) * q;
          y = a.desde.y + (58 - a.desde.y) * q - 90 * 4 * q * (1 - q);
          rot = -90 + 360 * q;
          escala = 1 - 0.75 * q;
          opacidad = p < 0.85 ? 1 : 1 - (p - 0.85) / 0.15;
        } else if (a?.tipo === 'escapar' || j.fuera.has(k)) {
          // se suelta, cae al agua y huye nadando rápido hacia un costado
          const e = a?.tipo === 'escapar' ? a : null;
          if (!e) {
            g.setAttribute('opacity', '0');
            return;
          }
          const p = Math.min(1, (t - e.t0) / DUR_ESCAPAR);
          x = e.desde.x + e.lado * 260 * p * p;
          y = e.desde.y + 110 * Math.sin(Math.min(1, p * 1.6) * (Math.PI / 2));
          rot = (1 - Math.min(1, p * 2.2)) * -90 + Math.sin(t / 50) * 10;
          sx = e.lado;
          opacidad = 1 - p * p;
          if (p >= 1) j.anim = j.estado === 'resultado' ? { ...e, tipo: 'hecho' } : j.anim;
        } else {
          const pos = posiciones[k];
          if (!pos) return;
          x = pos.x;
          y = pos.y;
          sx = pos.giro;
          if (contacto === k) escala = 1.06;
        }
        g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${escala.toFixed(3)})`);
        g.setAttribute('opacity', opacidad.toFixed(2));
        cuerpo.setAttribute('transform', `rotate(${rot.toFixed(1)}) scale(${(Math.abs(sx) < 0.15 ? 0.15 * Math.sign(sx || 1) : sx).toFixed(2)} 1)`);
        if (resalte) resalte.setAttribute('opacity', contacto === k ? '1' : '0');
      });

      if (anzuelo.current) anzuelo.current.setAttribute('transform', `translate(${HX} ${hy.toFixed(1)})`);
      if (sedal.current) sedal.current.setAttribute('y2', (hy - 16).toFixed(1));
      if (brillo.current) brillo.current.setAttribute('opacity', contacto >= 0 ? '1' : '0');
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase, peces]);

  const empezar = () => {
    juego.current.tPeces = 0;
    setFase('juego');
  };

  const reiniciar = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setIntentos(0);
    setAviso(null);
    setFuera([]);
    setCelebra(0);
    setPartida((p) => p + 1);
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Fish}
        titulo={actividad.titulo || 'Pesca submarina'}
        instruccion={actividad.instruccion || 'Toca cuando el anzuelo toque al pez de la respuesta correcta. ¡Súbelo al bote!'}
        color="#0284c7"
        reglas={['3 vidas', 'Toca en el momento justo', 'Racha = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={
          vidas <= 0
            ? '¡Se acabaron las vidas!'
            : `¡Pescaste ${aciertos} ${aciertos === 1 ? 'pez' : 'peces'}!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidos.` : ''}`
        }
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, intentos, mejorRacha, vidas } })}
      />
    );

  const visibles = peces.map((_, k) => k).filter((k) => !fuera.includes(k));
  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <style>{ESTILOS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-sky-100 text-sky-800 tabular-nums" aria-label={`${aciertos} peces pescados`}>
          🐟 {aciertos} {aciertos === 1 ? 'pez' : 'peces'}
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        {tactil ? (
          <span className="chip bg-violet-100 text-violet-800">
            <Hand className="size-4" aria-hidden="true" /> Toca el agua para pescar
          </span>
        ) : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> Espacio o Enter para pescar · o haz clic
          </span>
        )}
      </div>

      <div className="relative mx-auto w-full max-w-sm" style={{ maxWidth: `min(24rem, max(18rem, calc((100dvh - 23rem) * 0.72)))` }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block w-full cursor-pointer touch-none rounded-3xl shadow-inner ring-4 ring-sky-900/20 select-none"
          role="img"
          aria-label={`Fondo del mar con un anzuelo que sube y baja. Peces: ${visibles.map((k) => ronda.opciones[orden[k]]).join(', ')}.`}
          onPointerDown={(e) => {
            e.preventDefault();
            pescar();
          }}
        >
          <defs>
            <linearGradient id={`${uid}-agua`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#38bdf8" />
              <stop offset=".55" stopColor="#0284c7" />
              <stop offset="1" stopColor="#0c4a6e" />
            </linearGradient>
            <linearGradient id={`${uid}-cielo`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#bae6fd" />
              <stop offset="1" stopColor="#e0f2fe" />
            </linearGradient>
            <linearGradient id={`${uid}-luz`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity=".35" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`${uid}-brillo`}>
              <stop offset="0" stopColor="#fef08a" stopOpacity=".95" />
              <stop offset="1" stopColor="#fef08a" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Cielo y sol */}
          <rect x="0" y="0" width={W} height={SUP + 4} fill={`url(#${uid}-cielo)`} />
          <circle cx="318" cy="30" r="17" fill="#fde047" />
          <circle cx="318" cy="30" r="24" fill="#fde047" opacity=".3" />
          {/* Agua con rayos de luz */}
          <rect x="0" y={SUP} width={W} height={H - SUP} fill={`url(#${uid}-agua)`} />
          <polygon points={`40,${SUP} 90,${SUP} 40,${H - 60} -20,${H - 60}`} fill={`url(#${uid}-luz)`} />
          <polygon points={`230,${SUP} 270,${SUP} 300,${H - 80} 240,${H - 80}`} fill={`url(#${uid}-luz)`} />
          {/* Olas en la superficie */}
          <g className="pz-ola">
            <path
              d={`M-20 ${SUP} ${Array.from({ length: 15 }, () => 'q 14 -7 28 0').join(' ')} V ${SUP + 8} H -20 Z`}
              fill="#7dd3fc"
              opacity=".85"
            />
          </g>

          {/* Arena, rocas y algas */}
          <path d={`M0 ${H - 34} Q 60 ${H - 48} 120 ${H - 38} T 240 ${H - 36} T 360 ${H - 42} V ${H} H 0 Z`} fill="#fcd34d" />
          <path d={`M0 ${H - 20} Q 90 ${H - 30} 180 ${H - 22} T 360 ${H - 24} V ${H} H 0 Z`} fill="#fbbf24" />
          <ellipse cx="300" cy={H - 34} rx="26" ry="14" fill="#64748b" />
          <ellipse cx="318" cy={H - 30} rx="14" ry="9" fill="#94a3b8" />
          {[
            { x: 22, h: 90, c: '#16a34a', r: 0 },
            { x: 40, h: 60, c: '#22c55e', r: 0.8 },
            { x: 262, h: 74, c: '#15803d', r: 1.5 },
            { x: 344, h: 96, c: '#22c55e', r: 0.4 },
          ].map((a) => (
            <path
              key={a.x}
              className="pz-alga"
              style={{ '--r': `${a.r}s` }}
              d={`M${a.x} ${H - 30} q -12 ${-a.h * 0.25} 0 ${-a.h * 0.5} t 0 ${-a.h * 0.5}`}
              fill="none"
              stroke={a.c}
              strokeWidth="9"
              strokeLinecap="round"
            />
          ))}
          {/* Estrella de mar y concha */}
          <path
            d={`M150 ${H - 34} l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1 Z`}
            fill="#f87171"
            stroke="#b91c1c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d={`M206 ${H - 22} a 11 11 0 0 1 22 0 Z`} fill="#fda4af" stroke="#e11d48" strokeWidth="1.2" />

          {/* Burbujas */}
          {BURBUJAS.map((b, k) => (
            <circle
              key={k}
              className="pz-burbuja"
              style={{ '--d': `${b.d}s`, '--r': `${b.retraso}s` }}
              cx={b.x}
              cy={b.y}
              r={b.r}
              fill="#e0f2fe"
              fillOpacity=".35"
              stroke="#ffffff"
              strokeOpacity=".8"
              strokeWidth="1.2"
            />
          ))}

          {/* Bote con la caña */}
          <g className="pz-bote">
            <path d={`M58 ${SUP - 22} H 168 L 152 ${SUP + 4} H 74 Z`} fill="#b45309" stroke="#78350f" strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="58" y={SUP - 26} width="110" height="6" rx="3" fill="#92400e" />
            <path d={`M74 ${SUP - 12} H 152`} stroke="#fcd34d" strokeWidth="3" />
            {/* cubeta donde caen los peces */}
            <path d={`M84 ${SUP - 44} h 26 l -3 20 h -20 Z`} fill="#0ea5e9" stroke="#075985" strokeWidth="2" />
            <ellipse cx="97" cy={SUP - 44} rx="13" ry="3.5" fill="#7dd3fc" stroke="#075985" strokeWidth="1.5" />
            {/* caña */}
            <path d={`M128 ${SUP - 24} L ${PUNTA_CANA.x} ${PUNTA_CANA.y}`} stroke="#57534e" strokeWidth="4" strokeLinecap="round" />
            <circle cx="136" cy={SUP - 34} r="5" fill="#334155" />
          </g>

          {/* Peces */}
          {peces.map((_, k) => {
            const texto = ronda.opciones[orden[k]] ?? '';
            const [c1, c2, c3] = COLORES[k % COLORES.length];
            const ajuste = ajustarEtiqueta(texto, ANCHO_CARTEL - 12, { altoMax: 40, max: 17, min: 9 });
            const alto = Math.min(48, Math.max(30, ajuste.alto + 10));
            const inter = ajuste.tam * 1.12;
            return (
              <g key={k} ref={(el) => (refsPez.current[k] = el)} transform="translate(-200 -200)">
                <ellipse ref={(el) => (refsResalte.current[k] = el)} rx="76" ry="40" fill="#fef08a" fillOpacity=".25" stroke="#fde047" strokeWidth="4" strokeDasharray="10 6" opacity="0" />
                <g ref={(el) => (refsCuerpo.current[k] = el)}>
                  {/* cola */}
                  <path d="M-54 0 L-88 -26 Q-80 0 -88 26 Z" fill={c2} stroke={c2} strokeWidth="2" strokeLinejoin="round" />
                  {/* aletas */}
                  <path d="M-16 -26 Q4 -46 26 -24 Z" fill={c2} />
                  <path d="M-6 24 Q8 40 22 22 Z" fill={c2} />
                  {/* cuerpo */}
                  <ellipse rx="62" ry="30" fill={c1} stroke={c2} strokeWidth="2.5" />
                  {k % 2 === 0 ? (
                    <path d="M-36 -24 Q-30 0 -36 24 M-46 -18 Q-42 0 -46 18" stroke={c3} strokeWidth="4" fill="none" />
                  ) : (
                    <g fill={c3}>
                      <circle cx="-44" cy="-10" r="4" />
                      <circle cx="-48" cy="8" r="3" />
                      <circle cx="-38" cy="16" r="3.5" />
                    </g>
                  )}
                  {/* ojo y boca */}
                  <circle cx="48" cy="-9" r="9" fill="#ffffff" stroke={c2} strokeWidth="1.5" />
                  <circle cx="51" cy="-9" r="5" fill="#0f172a" />
                  <circle cx="53" cy="-11" r="1.8" fill="#ffffff" />
                  <path d="M56 8 Q61 11 59 15" stroke={c2} strokeWidth="2.5" fill="none" strokeLinecap="round" />
                </g>
                {/* cartel con la respuesta (no se voltea: siempre legible) */}
                <rect x={-ANCHO_CARTEL / 2} y={-alto / 2} width={ANCHO_CARTEL} height={alto} rx="10" fill="#ffffff" stroke={c2} strokeWidth="2.5" />
                <text
                  x="0"
                  y={-((ajuste.lineas.length - 1) * inter) / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#0f172a"
                  fontWeight="900"
                  fontSize={ajuste.tam}
                  style={{ pointerEvents: 'none' }}
                >
                  {ajuste.lineas.map((l, m) => (
                    <tspan key={m} x="0" dy={m ? inter : 0}>
                      {l}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}

          {/* Sedal y anzuelo */}
          <line ref={sedal} x1={PUNTA_CANA.x} y1={PUNTA_CANA.y} x2={HX} y2={ESCENA.anzueloArriba - 16} stroke="#f8fafc" strokeWidth="1.6" strokeOpacity=".9" />
          <g ref={anzuelo} transform={`translate(${HX} ${ESCENA.anzueloArriba})`}>
            <circle ref={brillo} r="22" fill={`url(#${uid}-brillo)`} opacity="0" />
            <circle cy="-17" r="4.5" fill="#ef4444" stroke="#991b1b" strokeWidth="1.2" />
            <path d="M0 -13 V4 Q0 13 -8 11 Q-13 9 -12 2 L-15 6" fill="none" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M0 -13 V4 Q0 13 -8 11 Q-13 9 -12 2" fill="none" stroke="#475569" strokeWidth="1" strokeLinecap="round" />
          </g>
        </svg>

        {celebra > 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-[36%] flex justify-center" aria-hidden="true">
            <span
              key={celebra}
              className="pz-texto text-4xl font-black tracking-tight text-[#FACC15] sm:text-5xl"
              style={{ WebkitTextStroke: '2px #0f172a', paintOrder: 'stroke fill' }}
            >
              ¡Lo pescaste!
            </span>
          </div>
        )}
      </div>

      <div className="mx-auto mt-4 w-full max-w-sm">
        <Boton variante="cta" tamano="xl" className="w-full" onClick={pescar} sonido={false} aria-label="Pescar ahora">
          🎣 ¡Pescar!
        </Boton>
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || 'Toca cuando el anzuelo toque al pez de la respuesta correcta.'}
      </p>
    </div>
  );
}
