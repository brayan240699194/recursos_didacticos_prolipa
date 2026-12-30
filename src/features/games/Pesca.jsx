import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Fish } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { CSS_ESTANDAR, ProgresoSeg, VidasCorazones } from './Estandar.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import useAreaJuego, { iniciarBucle, pxPorUnidad } from './useAreaJuego.js';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { acercarAnzuelo, anzueloInicial, crearPeces, limitarAnzuelo, mundoPesca, pezEnAnzuelo, posicionPez, radiosToque, suave } from '../../dominio/juegos/pesca.js';
import TextoSvg from './TextoSvg.jsx';
import { limitar, mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Pesca submarina (1.º de Básica)
// El estudiante mueve el anzuelo con el dedo o el mouse (o con las flechas); los peces nadan de lado a lado con una respuesta cada uno.
// Toca el pez (o Espacio/Enter) cuando el anzuelo lo toca: lo engancha y lo sube. Pez correcto → su cartel se muestra un
// instante grande en el centro y luego va al balde; incorrecto → el pez se aleja y se atenúa, el borde se tiñe de rojo y se pierde una vida.
// Diseño «full page»: franja delgada arriba (avance con marcas, pregunta, vidas) y el mar ocupa todo el resto. El mundo se adapta a la
// proporción del área libre (`mundoPesca`: más ancho en pantallas anchas, más profundo en celular vertical) y el decorado se
// dibuja más allá de él, sin bandas vacías. La instrucción vive en la franja de ayuda de la plataforma (`InicioJuego`).
//
// { tipo: "pesca", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["Pez", "Cangrejo"], correcta: 0, explicacion? }] }

const ARRIBA_FUERA = 44; // hasta dónde sube el anzuelo al sacar un pez
const LARGO_PEZ = 62; // de la boca al centro del pez
const ANCHO_CARTEL = 84;
const ALTO_CARTEL = 48;
const LETRA_MIN_PX = 14; // letra mínima efectiva en pantalla del cartel de cada pez
const DUR_SUBIR = 600;
const DUR_ESCAPAR = 800;
const DUR_AL_BOTE = 450;
const DUR_MOSTRAR = 700; // el cartel de la respuesta correcta se ve grande este tiempo (≤ 1 s) antes de ir al balde
const ENFRIAMIENTO = 350; // ms tras un tirón en vacío
const PASO_TECLA = 34; // lo que se mueve el anzuelo con cada flecha
const EXTRA = 1400; // lo que se extiende el decorado más allá de la escena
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

const ESTILOS = `
@keyframes pz-grande { 0% { transform: scale(.55); opacity: 0 } 22% { transform: scale(1.06); opacity: 1 } 80% { transform: scale(1); opacity: 1 } 100% { transform: scale(.92); opacity: 0 } }
@keyframes pz-borde { 0% { opacity: 1 } 100% { opacity: 0 } }
@keyframes pz-aviso { from { opacity: 0; transform: translateY(-6px) scale(.96) } }
.pz-aviso { animation: pz-aviso .25s ease-out }
.pz-grande-caja { position: absolute; inset: 0; z-index: 9; display: grid; place-items: center; pointer-events: none; padding: .5rem }
.pz-grande { max-width: min(88%, 28rem); padding: .45rem 1.2rem; border-radius: 1.2rem; border: 5px solid var(--c); background: #fff; color: #0f172a; font-weight: 900; font-size: clamp(1.5rem, 8vmin, 3.2rem); line-height: 1.1; text-align: center; overflow-wrap: anywhere; box-shadow: 0 16px 36px -14px #0f172a; animation: pz-grande ${DUR_MOSTRAR}ms ease-out forwards }
.pz-borde { position: absolute; inset: 0; z-index: 8; border-radius: inherit; pointer-events: none; box-shadow: inset 0 0 0 7px var(--c); animation: pz-borde .7s ease-out forwards }
/* Tarjeta a pantalla completa: columna (franja delgada + mar), poco relleno, en cualquier tamaño. */
.modo-juego > .tarjeta.ki-pesca:has(> .esc-camara) { display: flex !important; flex-direction: column; padding: .4rem !important; gap: .4rem }
.modo-juego > .tarjeta.ki-pesca > .esc-camara { grid-column: auto; grid-row: auto }
.pz-barra { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .5rem }
.pz-barra .pz-consigna { order: 3; flex: 1 1 100%; min-width: 0; margin: 0 }
.modo-juego .tarjeta.ki-pesca .pz-barra .pz-consigna h2 { font-size: clamp(.95rem, 4.2vw, 1.3rem) !important; line-height: 1.15 }
.pz-prog { order: 1; display: flex }
.pz-vidas { order: 2; margin-left: auto; display: flex }
@media (min-width: 640px) {
  .pz-barra .pz-consigna { order: 2; flex: 1 1 0 }
  .pz-vidas { order: 3; margin-left: 0 }
  .modo-juego .tarjeta.ki-pesca .pz-barra .pz-consigna h2 { font-size: clamp(1rem, 2.6vh + .3rem, 1.5rem) !important }
}
.pz-mar { background: #0c4a6e }
.pz-aviso-caja { position: absolute; z-index: 10; left: 0; right: 0; top: .6rem; display: flex; justify-content: center; pointer-events: none; padding-inline: .6rem }
.pz-aviso-caja > span { max-width: 36rem; border-radius: 999px; padding: .35rem .9rem; font-weight: 900; font-size: clamp(.95rem, 3.6vw, 1.15rem); line-height: 1.2; text-align: center; color: #fff; background: #047857; box-shadow: 0 8px 20px -10px #0f172a }
@keyframes pz-onda { from { transform: scale(.2, .2); opacity: .9 } to { transform: scale(1, 1); opacity: 0 } }
.pz-onda { transform-box: fill-box; transform-origin: center; animation: pz-onda .9s ease-out both }
@keyframes pz-gota { 0% { transform: translate(0, 0); opacity: 1 } 45% { transform: translate(calc(var(--dx) * .6), var(--dy)); opacity: 1 } 100% { transform: translate(var(--dx), 18px); opacity: 0 } }
.pz-gota { transform-box: fill-box; transform-origin: center; animation: pz-gota .8s cubic-bezier(.3,.6,.5,1) both }
@keyframes pz-burbuja { 0% { transform: translate(0, 0) scale(.6); opacity: .9 } 50% { transform: translate(6px, -34px) scale(1); opacity: .9 } 100% { transform: translate(-4px, -70px) scale(1.1); opacity: 0 } }
.pz-burbuja { transform-box: fill-box; transform-origin: center; animation: pz-burbuja 1s ease-out both }
@keyframes pz-sube { from { transform: translateY(0); opacity: 0 } 15% { opacity: .5 } 85% { opacity: .5 } to { transform: translateY(var(--sube)); opacity: 0 } }
.pz-burb { animation: pz-sube var(--dur, 8s) linear infinite; animation-delay: var(--ret, 0s) }
@media (prefers-reduced-motion: reduce) { .pz-aviso, .pz-grande, .pz-borde, .pz-onda, .pz-gota, .pz-burbuja, .pz-burb { animation: none } .pz-borde { opacity: .6 } .pz-onda, .pz-gota, .pz-burbuja, .pz-burb { opacity: 0 } }
`;

/** Línea ondulada larga (más allá de los bordes de la escena). */
function ondas(y, desde, hasta, paso = 28, alto = 7) {
  return `M${desde} ${y} ${Array.from({ length: Math.ceil((hasta - desde) / paso) }, () => `q ${paso / 2} ${-alto} ${paso} 0`).join(' ')}`;
}

/** Duna de arena larga. */
function duna(base, amp, per, fase, desde, hasta) {
  let d = `M${desde} ${base + 400} L${desde} ${base}`;
  for (let x = desde, k = 0; x < hasta; x += per, k += 1) d += ` Q${x + per / 2} ${base - amp * (0.5 + 0.5 * Math.abs(Math.sin(k * 2.1 + fase)))} ${x + per} ${base}`;
  return `${d} L${hasta + per} ${base + 400} Z`;
}

export default function Pesca({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const uid = useId().replace(/:/g, '');
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const { ref: areaRef, tam, inicial } = useAreaJuego(fase === 'juego');
  const mundo = useMemo(() => mundoPesca(inicial ? inicial.w / inicial.h : undefined), [inicial]);
  const { ancho: W, alto: H, anzueloX: HX, escalaPez, superficie: SUP } = mundo;
  const PUNTA_CANA = { x: HX, y: 26 };
  const BX = HX - 122; // el bote queda a la izquierda del punto de pesca
  const CUBETA = { x: BX + 97, y: SUP - 44 };
  const ppu = pxPorUnidad(tam, W, H);
  const radios = useMemo(() => radiosToque(escalaPez, ppu), [escalaPez, ppu]); // zona de toque: nunca menor a ~42×30 px de pantalla
  const kCartel = limitar(LETRA_MIN_PX / (17 * escalaPez * ppu), 1, 1.6); // en pantallas bajas el cartel crece para que se lea
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [intentos, setIntentos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }: solo el de acierto se ve; el otro es para el lector de pantalla
  const [fuera, setFuera] = useState([]); // peces que escaparon en esta ronda (índice de pez)
  const [grande, setGrande] = useState(null); // { id, texto, color }: cartel de la respuesta correcta, grande en el centro
  const [destello, setDestello] = useState(null); // { id, color }: borde de color al resolver
  const [salpicas, setSalpicas] = useState([]); // { k, x, y, tipo: 'agua' | 'balde' | 'mal' | 'burbujas' } salpicaduras en curso
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const n = Math.min(4, Math.max(2, ronda?.opciones?.length || 2));

  // Peces de la ronda: parámetros de nado + qué opción lleva cada uno (orden mezclado).
  const { peces, orden } = useMemo(
    () => ({ peces: crearPeces(n, Math.random, mundo), orden: mezclar(Array.from({ length: n }, (_, k) => k)) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i, n, partida, mundo],
  );

  // Estado de la animación en refs (60 veces por segundo sin re-renderizar React)
  const juego = useRef({ estado: 'buscar', pos: anzueloInicial(), meta: anzueloInicial(), tPeces: 0, contacto: -1, anim: null, tiron: 0, enfriar: 0, fuera: new Set() });
  const seguidas = useRef(0); // aciertos seguidos (interno: solo decide la frase de ánimo)
  const svgRef = useRef(null);
  const refsPez = useRef([]);
  const refsCuerpo = useRef([]);
  const refsResalte = useRef([]);
  const anzuelo = useRef(null);
  const sedal = useRef(null);
  const brillo = useRef(null);
  const temporizadores = useRef([]);
  const despues = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  /** Salpicadura (ondas, gotas o burbujas) en un punto; se retira sola. */
  const salpicar = (x, y, tipo) => {
    const k = Math.random();
    setSalpicas((l) => [...l.slice(-3), { k, x, y, tipo }]);
    despues(() => setSalpicas((l) => l.filter((s) => s.k !== k)), 1300);
  };
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  // Al conocerse el mundo (medida del área), el anzuelo parte del centro de ese mundo.
  useEffect(() => {
    const j = juego.current;
    const ini = anzueloInicial(mundo);
    j.pos = ini;
    j.meta = ini;
  }, [mundo]);

  // Cada ronda nueva: el anzuelo vuelve arriba y todos los peces nadan.
  useEffect(() => {
    const j = juego.current;
    j.estado = 'buscar';
    j.pos = { x: j.pos.x, y: mundo.anzueloArriba }; // el anzuelo baja suave hasta donde esté el dedo
    j.anim = null;
    j.contacto = -1;
    j.fuera = new Set();
  }, [peces, mundo]);

  /** El pez enganchado llegó arriba: comprueba la respuesta. */
  const resolver = useRef(() => {});
  resolver.current = (k, pos) => {
    const j = juego.current;
    const opcion = orden[k];
    if (opcion === ronda.correcta) {
      const color = COLORES[k % COLORES.length][1];
      j.estado = 'resultado';
      j.anim = { tipo: 'bote', pez: k, t0: performance.now() + DUR_MOSTRAR, desde: pos };
      sonar('agua'); sonar('correcto');
      salpicar(pos.x, SUP, 'agua');
      despues(() => salpicar(CUBETA.x, CUBETA.y, 'balde'), DUR_MOSTRAR + DUR_AL_BOTE * 0.8);
      vibrar(VIBRA_OK);
      seguidas.current = seguidasTras(seguidas.current, true);
      setAciertos((a) => a + 1);
      setGrande({ id: Date.now(), texto: ronda.opciones[opcion], color });
      setDestello({ id: Date.now(), color: '#10b981' });
      const explicacion = ronda.explicacion ? ` · ${ronda.explicacion}` : '';
      setAviso({ tipo: 'ok', texto: `${animoPorSeguidas(seguidas.current) || '¡Correcto!'}${explicacion}` });
      despues(() => setGrande(null), DUR_MOSTRAR);
      despues(
        () => {
          setAviso(null);
          setFuera([]);
          setGrande(null);
          setDestello(null);
          if (i + 1 >= rondas.length) setFase('fin');
          else setI(i + 1);
        },
        ronda.explicacion ? 2400 : DUR_MOSTRAR + DUR_AL_BOTE + 150,
      );
    } else {
      j.estado = 'resultado';
      j.anim = { tipo: 'escapar', pez: k, t0: performance.now(), desde: pos, lado: pos.x < W / 2 ? -1 : 1 };
      j.fuera.add(k);
      sonar('incorrecto');
      salpicar(pos.x, SUP, 'mal');
      vibrar(VIBRA_FALLO);
      seguidas.current = 0;
      setFuera((f) => [...f, k]);
      setDestello({ id: Date.now(), color: '#e11d48' });
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? 'Ese pez no era la respuesta.' : 'Se acabaron las vidas.' });
      despues(() => {
        if (v <= 0) return setFase('fin');
        j.anim = null;
        j.pos = { x: j.pos.x, y: mundo.anzueloArriba }; // el anzuelo vuelve al agua desde arriba y sigue al dedo
        j.estado = 'buscar';
        setAviso(null);
        setDestello(null);
      }, 900);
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
      // Tirón en vacío: sin castigo, solo un pequeño tirón del anzuelo y una pausa corta para que no se toque sin parar.
      j.enfriar = ahora + ENFRIAMIENTO;
      j.tiron = ahora;
      sonar('paso');
      return;
    }
    j.estado = 'subiendo';
    j.anim = { tipo: 'subir', pez: k, t0: ahora, desde: j.pos.y, hx: j.pos.x };
    j.contacto = -1;
    salpicar(j.pos.x, j.pos.y, 'burbujas');
    sonar('moneda');
    vibrar(VIBRA_ENGANCHE);
  }, []);

  // ---------- Teclado: Espacio / Enter para pescar; flechas mueven el anzuelo ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.target.closest?.('button, a, input, textarea, select, [role="button"]')) return; // ya tienen su propia acción
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) pescar();
        return;
      }
      // Flechas: mueven el anzuelo (se pueden mantener pulsadas)
      const paso = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (paso && juego.current.estado === 'buscar') {
        e.preventDefault();
        const m = juego.current.meta;
        juego.current.meta = limitarAnzuelo({ x: m.x + paso[0] * PASO_TECLA, y: m.y + paso[1] * PASO_TECLA }, mundo);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  }, [fase, pescar, mundo]);

  // ---------- Bucle de animación ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let anterior = performance.now();
    const largoPez = LARGO_PEZ * escalaPez;
    const quieto = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return iniciarBucle(
      (t) => {
        const dt = Math.min(0.05, (t - anterior) / 1000);
        anterior = t;
        const j = juego.current;
        j.tPeces += dt;
        let hy;
        if (j.estado === 'buscar') {
          j.pos = acercarAnzuelo(j.pos, j.meta, dt);
          // pequeño tirón hacia arriba al pescar en vacío
          const tir = t - j.tiron < 300 ? Math.sin(((t - j.tiron) / 300) * Math.PI) * 22 : 0;
          hy = j.pos.y - tir;
        } else if (j.anim?.tipo === 'subir') {
          const p = (t - j.anim.t0) / DUR_SUBIR;
          hy = j.anim.desde + (ARRIBA_FUERA - j.anim.desde) * suave(p);
          if (p >= 1 && !j.anim.listo) {
            j.anim.listo = true;
            resolver.current(j.anim.pez, { x: j.anim.hx, y: hy + largoPez });
          }
        } else {
          hy = ARRIBA_FUERA;
        }

        const posiciones = peces.map((p, k) => (j.fuera.has(k) || j.anim?.pez === k ? null : posicionPez(p, j.tPeces)));
        const hx = j.estado === 'buscar' ? j.pos.x : j.anim?.hx ?? j.pos.x;
        const contacto = j.estado === 'buscar' ? pezEnAnzuelo({ x: hx, y: hy }, posiciones, radios) : -1;
        j.contacto = contacto;

        peces.forEach((_, k) => {
          const g = refsPez.current[k];
          const cuerpo = refsCuerpo.current[k];
          const resalte = refsResalte.current[k];
          if (!g || !cuerpo) return;
          let x;
          let y;
          let escala = escalaPez;
          let opacidad = 1;
          let rot = 0;
          let sx = 1;
          const a = j.anim?.pez === k ? j.anim : null;
          if (a?.tipo === 'subir') {
            // colgado del anzuelo, con la cabeza hacia arriba, coleteando
            x = a.hx;
            y = hy + largoPez;
            rot = -90 + Math.sin(t / 70) * 14;
            sx = 1;
          } else if (a?.tipo === 'bote') {
            // espera colgado mientras se ve su cartel grande y luego salta en arco hasta el balde, haciéndose pequeño
            const p = Math.min(1, Math.max(0, (t - a.t0) / DUR_AL_BOTE));
            const q = suave(p);
            x = a.desde.x + (CUBETA.x + 12 - a.desde.x) * q;
            y = a.desde.y + (CUBETA.y + 14 - a.desde.y) * q - 90 * 4 * q * (1 - q);
            rot = -90 + 360 * q;
            escala = escalaPez * (1 - 0.75 * q);
            opacidad = p < 0.85 ? 1 : 1 - (p - 0.85) / 0.15;
          } else if (a?.tipo === 'escapar' || j.fuera.has(k)) {
            // se suelta, cae al agua y se aleja nadando hacia un costado, atenuándose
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
            if (!quieto) rot = Math.sin(t / 230 + k * 1.9) * 3.5; // coletea al nadar
            if (contacto === k) escala = escalaPez * 1.06;
          }
          g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${escala.toFixed(3)})`);
          g.setAttribute('opacity', opacidad.toFixed(2));
          cuerpo.setAttribute('transform', `rotate(${rot.toFixed(1)}) scale(${(Math.abs(sx) < 0.15 ? 0.15 * Math.sign(sx || 1) : sx).toFixed(2)} 1)`);
          if (resalte) resalte.setAttribute('opacity', contacto === k ? '1' : '0');
        });

        if (anzuelo.current) anzuelo.current.setAttribute('transform', `translate(${hx.toFixed(1)} ${hy.toFixed(1)})`);
        if (sedal.current) {
          sedal.current.setAttribute('x2', hx.toFixed(1));
          sedal.current.setAttribute('y2', (hy - 16).toFixed(1));
        }
        if (brillo.current) brillo.current.setAttribute('opacity', contacto >= 0 ? '1' : '0');
        return true;
      },
      () => {
        anterior = performance.now();
      },
    );
  }, [fase, peces, escalaPez, radios, CUBETA.x, CUBETA.y]);

  /** Dedo o mouse sobre el agua → posición en la escena (con la matriz del SVG, sirve con cualquier recorte). */
  const puntoEnEscena = (e) => {
    const s = svgRef.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(m.inverse());
    return limitarAnzuelo({ x: p.x, y: p.y }, mundo);
  };
  const alMover = (e) => {
    const p = puntoEnEscena(e);
    if (p && juego.current.estado === 'buscar') juego.current.meta = p;
  };
  /** Toque: el anzuelo salta a donde tocaste y, si hay un pez ahí, lo pesca al instante. */
  const alTocar = (e) => {
    e.preventDefault();
    const j = juego.current;
    const p = puntoEnEscena(e);
    if (p && j.estado === 'buscar') {
      j.meta = p;
      j.pos = p;
      const posiciones = peces.map((pz, k) => (j.fuera.has(k) || j.anim?.pez === k ? null : posicionPez(pz, j.tPeces)));
      j.contacto = pezEnAnzuelo(p, posiciones, radios);
    }
    pescar();
  };

  const empezar = () => {
    juego.current.tPeces = 0;
    setFase('juego');
  };

  const reiniciar = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
    seguidas.current = 0;
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setIntentos(0);
    setAviso(null);
    setFuera([]);
    setGrande(null);
    setDestello(null);
    setPartida((p) => p + 1);
    setFase('juego');
  };

  // Decorado fijo (cielo, agua, arena, bote): no cambia durante la partida → se memoriza. Sin animaciones: nada distrae de responder.
  const decorado = useMemo(
    () => (
      <>
        {/* Cielo (se extiende arriba y a los lados) y agua (a los lados y abajo) */}
        <rect x={-EXTRA} y={-EXTRA} width={W + EXTRA * 2} height={SUP + EXTRA + 4} fill={`url(#${uid}-cielo)`} />
        <rect x={-EXTRA} y={SUP} width={W + EXTRA * 2} height={H - SUP + EXTRA} fill={`url(#${uid}-agua)`} />
        {/* Ola de la superficie */}
        <path d={`${ondas(SUP, -EXTRA, W + EXTRA)} V ${SUP + 9} H ${-EXTRA} Z`} fill="#7dd3fc" opacity=".9" />

        {/* Arena de lado a lado y rocas */}
        <path d={duna(H - 30, 16, 150, 0.3, -EXTRA, W + EXTRA)} fill="#fcd34d" />
        <path d={duna(H - 14, 10, 120, 1.7, -EXTRA, W + EXTRA)} fill="#fbbf24" />
        {/* Burbujas que suben despacio por el fondo */}
        {[0.12, 0.3, 0.47, 0.66, 0.85].map((f, q) => (
          <circle key={q} className="pz-burb" cx={W * f} cy={H - 40} r={3 + (q % 3)} fill="none" stroke="#e0f2fe" strokeWidth="1.6" style={{ '--sube': `${-(H - SUP - 50)}px`, '--dur': `${7 + q * 1.3}s`, '--ret': `${-q * 1.7}s` }} />
        ))}
        <ellipse cx={W * 0.82} cy={H - 30} rx="26" ry="14" fill="#64748b" />
        <ellipse cx={W * 0.82 + 18} cy={H - 26} rx="14" ry="9" fill="#94a3b8" />

        {/* Bote con la caña (la caña termina justo sobre el anzuelo) */}
        <g>
          <path d={`M${BX} ${SUP - 22} H ${BX + 110} L ${BX + 94} ${SUP + 4} H ${BX + 16} Z`} fill="#b45309" stroke="#78350f" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x={BX} y={SUP - 26} width="110" height="6" rx="3" fill="#92400e" />
          <path d={`M${BX + 16} ${SUP - 12} H ${BX + 94}`} stroke="#fcd34d" strokeWidth="3" />
          {/* balde donde caen los peces */}
          <path d={`M${CUBETA.x - 13} ${CUBETA.y} h 26 l -3 20 h -20 Z`} fill="#0ea5e9" stroke="#075985" strokeWidth="2" />
          <ellipse cx={CUBETA.x} cy={CUBETA.y} rx="13" ry="3.5" fill="#7dd3fc" stroke="#075985" strokeWidth="1.5" />
          {/* caña */}
          <path d={`M${BX + 70} ${SUP - 24} L ${PUNTA_CANA.x} ${PUNTA_CANA.y}`} stroke="#57534e" strokeWidth="4" strokeLinecap="round" />
          <circle cx={BX + 78} cy={SUP - 34} r="5" fill="#334155" />
        </g>
      </>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, W, H, HX, SUP],
  );

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Fish}
        titulo={actividad.titulo || 'Pesca submarina'}
        instruccion="Mueve el anzuelo hasta el pez con la respuesta correcta y tócalo para pescarlo."
        color="#0284c7"
        reglas={[`${maxVidas} vidas`, 'Tú mueves el anzuelo', 'Toca o haz clic sobre el pez · o flechas y Espacio']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? 'Se acabaron las vidas.' : `Pescaste ${aciertos} ${aciertos === 1 ? 'pez' : 'peces'}.`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { intentos, vidas } })}
      />
    );

  const visibles = peces.map((_, k) => k).filter((k) => !fuera.includes(k));

  return (
    <div className="tarjeta overflow-hidden ki-pesca" key={partida}>
      <style>{CSS_ESTANDAR}</style>
      <style>{cssMarcoInfantil('ki-pesca', PALETAS.turquesa)}</style>
      <style>{ESTILOS}</style>

      <div className="pz-barra" style={{ '--std-color': '#0f766e' }}>
        <span className="pz-prog">
          <ProgresoSeg hechas={i} total={rondas.length} etiqueta={`Pregunta ${i + 1} de ${rondas.length}`} />
        </span>
        <div className="std-pregunta pz-consigna">
          <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" className="std-oir" />
          <h2>{ronda.pregunta}</h2>
        </div>
        <span className="pz-vidas">
          <VidasCorazones vidas={vidas} maxVidas={maxVidas} />
        </span>
      </div>

      <div className="esc-camara">
        <div className="esc-area" ref={areaRef}>
          <div className="escenario pz-mar relative touch-none overflow-hidden rounded-3xl select-none" style={{ width: '100cqw', height: '100cqh', aspectRatio: 'auto' }}>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMid meet"
              className="block size-full cursor-crosshair touch-none select-none"
              role="img"
              aria-label={`Fondo del mar con un anzuelo que tú mueves. Peces: ${visibles.map((k) => ronda.opciones[orden[k]]).join(', ')}.`}
              onPointerMove={alMover}
              onPointerDown={alTocar}
            >
              <defs>
                <linearGradient id={`${uid}-agua`} gradientUnits="userSpaceOnUse" x1="0" y1={SUP} x2="0" y2={H}>
                  <stop offset="0" stopColor="#38bdf8" />
                  <stop offset=".55" stopColor="#0ea5e9" />
                  <stop offset="1" stopColor="#0c4a6e" />
                </linearGradient>
                <linearGradient id={`${uid}-cielo`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#bfe6ff" />
                  <stop offset="1" stopColor="#e6f6ff" />
                </linearGradient>
                <radialGradient id={`${uid}-brillo`}>
                  <stop offset="0" stopColor="#fef08a" stopOpacity=".95" />
                  <stop offset="1" stopColor="#fef08a" stopOpacity="0" />
                </radialGradient>
              </defs>

              {decorado}

              {/* Peces */}
              {peces.map((_, k) => {
                const texto = ronda.opciones[orden[k]] ?? '';
                const [c1, c2, c3] = COLORES[k % COLORES.length];
                const anchoC = ANCHO_CARTEL * kCartel;
                const ajuste = ajustarEtiqueta(texto, anchoC - 12, { altoMax: 40 * kCartel, max: 17 * kCartel, min: 9 });
                const alto = Math.min(ALTO_CARTEL * kCartel, Math.max(30 * kCartel, ajuste.alto + 10));
                const inter = ajuste.tam * 1.12;
                return (
                  <g key={k} ref={(el) => (refsPez.current[k] = el)} transform="translate(-200 -200)">
                    <ellipse ref={(el) => (refsResalte.current[k] = el)} rx="76" ry="40" fill="#fef08a" fillOpacity=".25" stroke="#fde047" strokeWidth="4" strokeDasharray="10 6" opacity="0" />
                    <g ref={(el) => (refsCuerpo.current[k] = el)}>
                      {/* cola */}
                      <path d="M-54 0 L-90 -28 Q-80 0 -90 28 Z" fill={c2} stroke={c2} strokeWidth="2" strokeLinejoin="round" />
                      {/* aletas */}
                      <path d="M-16 -26 Q4 -48 28 -24 Z" fill={c2} />
                      <path d="M-6 24 Q8 42 24 22 Z" fill={c2} />
                      {/* cuerpo */}
                      <ellipse rx="62" ry="30" fill={c1} stroke={c2} strokeWidth="2.5" />
                      <ellipse cx="4" cy="12" rx="48" ry="15" fill="#ffffff" opacity=".28" />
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
                    <rect x={-anchoC / 2} y={-alto / 2} width={anchoC} height={alto} rx="10" fill="#ffffff" stroke={c2} strokeWidth="2.5" />
                    <TextoSvg lineas={ajuste.lineas} tam={ajuste.tam} inter={inter} cy={0} fill="#0f172a" />
                  </g>
                );
              })}

              {/* Sedal y anzuelo */}
              <line ref={sedal} x1={PUNTA_CANA.x} y1={PUNTA_CANA.y} x2={HX} y2={mundo.anzueloArriba - 16} stroke="#f8fafc" strokeWidth="1.6" strokeOpacity=".9" />
              <g ref={anzuelo} transform={`translate(${HX} ${mundo.anzueloArriba})`}>
                <circle ref={brillo} r="22" fill={`url(#${uid}-brillo)`} opacity="0" />
                <circle cy="-17" r="4.5" fill="#ef4444" stroke="#991b1b" strokeWidth="1.2" />
                <path d="M0 -13 V4 Q0 13 -8 11 Q-13 9 -12 2 L-15 6" fill="none" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M0 -13 V4 Q0 13 -8 11 Q-13 9 -12 2" fill="none" stroke="#475569" strokeWidth="1" strokeLinecap="round" />
              </g>

              {/* Salpicaduras: ondas y gotas en la superficie, burbujas bajo el agua, gotitas en el balde */}
              {salpicas.map((s) => (
                <g key={s.k} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`} aria-hidden="true" style={{ pointerEvents: 'none' }}>
                  {s.tipo !== 'burbujas' &&
                    [0, 1, 2].slice(0, s.tipo === 'balde' ? 2 : 3).map((q) => (
                      <ellipse key={q} className="pz-onda" rx={s.tipo === 'balde' ? 26 : 58} ry={s.tipo === 'balde' ? 7 : 13} fill="none" stroke={s.tipo === 'mal' ? '#fda4af' : '#ffffff'} strokeWidth="3" style={{ animationDelay: `${q * 150}ms` }} />
                    ))}
                  {s.tipo !== 'burbujas' &&
                    Array.from({ length: s.tipo === 'balde' ? 6 : 10 }, (_, q) => {
                      const lado = q % 2 ? 1 : -1;
                      return (
                        <circle
                          key={q}
                          className="pz-gota"
                          r={3 + (q % 3)}
                          cy="-4"
                          fill={s.tipo === 'mal' ? '#fecdd3' : '#e0f2fe'}
                          style={{ '--dx': `${lado * (10 + q * 6)}px`, '--dy': `${-(26 + (q % 4) * 14)}px`, animationDelay: `${(q % 3) * 40}ms` }}
                        />
                      );
                    })}
                  {s.tipo === 'agua' && <circle className="pz-onda" r="24" fill="#ffffff" fillOpacity=".35" />}
                  {s.tipo === 'burbujas' &&
                    Array.from({ length: 6 }, (_, q) => (
                      <circle key={q} className="pz-burbuja" cx={(q - 2.5) * 7} cy={q % 2 ? 6 : 0} r={2.5 + (q % 3)} fill="none" stroke="#e0f2fe" strokeWidth="1.8" style={{ animationDelay: `${q * 70}ms` }} />
                    ))}
                </g>
              ))}
            </svg>

            {grande && (
              <div className="pz-grande-caja" aria-hidden="true">
                <span key={grande.id} className="pz-grande" style={{ '--c': grande.color }}>
                  {grande.texto}
                </span>
              </div>
            )}
            {destello && <span key={destello.id} className="pz-borde" style={{ '--c': destello.color }} aria-hidden="true" />}

            <div className="pz-aviso-caja" role="status" aria-live="polite">
              {aviso && (
                <span key={aviso.texto} className={aviso.tipo === 'ok' ? 'pz-aviso' : 'sr-only'}>
                  {aviso.texto}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
