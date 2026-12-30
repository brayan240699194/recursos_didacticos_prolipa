import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Target } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { CSS_ESTANDAR, CintaPregunta, FilaEstandar } from '../games/Estandar.jsx';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import { aciertosNetos } from '../../dominio/camara/puntuacion.js';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { enModoEvaluacion, revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import { rondasGlobos } from '../../dominio/juegos/globosPreguntasLogica.js';

// Revienta los globos
// Los globos suben por el cielo con una palabra. Revienta solo los que cumplen la consigna:
// con cámara, apunta con el índice un instante (o junta pulgar e índice); sin cámara, tócalos o pulsa su número (1, 2, 3…).
//
// { tipo: "camara-globos", titulo, rondas: [{ consigna, correctos: [...], incorrectos: [...] }] }
//
// Vidas: 3. Cada globo equivocado quita una vida (antes solo restaba aciertos y se podía reventar
// todo al azar sin consecuencia). Con 0 vidas termina la partida.
// aciertos = globos correctos reventados − globos equivocados (si se completa todo, es lo mismo que
// antes: total de correctos − errores); total = número de globos correctos de todas las rondas.
//
// Diseño (pantalla completa): la escena llena todo el espacio libre, de cualquier proporción. El marcador (ronda, vidas),
// la consigna y el aviso van DENTRO del cielo (liso, sin decoración). Los globos, grandes y separados, suben por una franja bajo la
// consigna y se desvanecen al pasar por detrás de ella. El globo bajo el dedo o el cursor se resalta con un borde. Un error
// desinfla el globo y resalta con borde verde el correcto (sin texto largo). Al acertar 3 seguidas, el aviso dice una frase corta
// de ánimo (el contador es interno). Todo se mide en píxeles reales de la escena (no asume 4:3).

// Colores con contraste ≥ 4,5:1 contra el texto blanco
const COLORES = ['#dc2626', '#c2410c', '#15803d', '#2563eb', '#7e22ce', '#be185d', '#0e7490'];
const DWELL_MS = 800; // apuntar un instante con el dedo = reventar (solo con cámara)
const COLOR = '#be185d'; // rosa vivo (-700: texto blanco con contraste ≥ 4,5:1)
const AVISO_MS = 1900;
const RESALTA_MS = 1400; // tras un error, el globo correcto queda resaltado
const SALE_BIEN_MS = 560; // deja ver los pedacitos del globo al estallar
const SALE_MAL_MS = 900;

// Pedacitos del globo al estallar: dirección (en diámetros del globo) y giro de cada trozo.
const TROZOS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
  const a = (k / 10) * Math.PI * 2 + (k % 2 ? 0.2 : -0.1);
  const r = 0.5 + (k % 3) * 0.16;
  return { tx: Math.cos(a) * r, ty: Math.sin(a) * r + 0.12, rot: (k % 2 ? 1 : -1) * (120 + k * 37) };
});

const esTactil = () => typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

/** Los globos se reparten en carriles; los vecinos suben desfasados para que no se tapen entre sí. */
const crearGlobos = (ronda) =>
  mezclar([...ronda.correctos.map((t) => ({ t, ok: true })), ...ronda.incorrectos.map((t) => ({ t, ok: false }))]).map((g, k, arr) => ({
    ...g,
    id: k,
    x: 0.1 + (0.8 * (k + 0.5)) / arr.length,
    y: (k % 2 ? 0.5 : 0.84) + Math.random() * 0.04,
    v: 0.05 + (k % 3) * 0.004,
    color: COLORES[k % COLORES.length],
    vivo: true,
  }));

/** Diámetro del globo según el ancho del carril y el alto libre de la escena (px): grandes, y los vecinos van en alturas distintas. */
const diametro = ({ w, h, zt }, n) => Math.max(64, Math.min((w * 0.84 * 1.6) / Math.max(1, n), (h - zt) * 0.44, 190));

/** Tamaño de letra para que la palabra entre en el globo (hasta 2 líneas si tiene espacios). */
function letraDe(texto, d) {
  const palabras = String(texto).split(/\s+/);
  const masLarga = Math.max(...palabras.map((p) => p.length));
  const efectivo = palabras.length > 1 && texto.length > 8 ? Math.max(masLarga, Math.ceil(texto.length / 2)) : texto.length;
  return Math.max(10, Math.min(d * 0.26, (d * 0.8) / (0.72 * Math.max(3, efectivo))));
}

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const maxVidas = vidasJuego(actividad, 3);
  const rondas = rondasGlobos(actividad); // acepta rondas con consigna o preguntas con opciones (Banco)
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('juego'); // juego | fin
  const [r, setR] = useState(0);
  const [globos, setGlobos] = useState(() => (rondas[0] ? crearGlobos(rondas[0]) : []));
  const [vidas, setVidas] = useState(maxVidas);
  const [errores, setErrores] = useState(0);
  const [buenos, setBuenos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto, fijo? }
  const [pista, setPista] = useState(!enModoEvaluacion()); // fuera de una evaluación: una pista breve que se apaga sola
  const [dims, setDims] = useState({ w: 360, h: 480, zt: 90 });
  const cursorRef = useRef(null);
  const timers = useRef([]);
  const capaRef = useRef(null);
  const hudRef = useRef(null);
  // Fluidez: la posición de cada globo vive aquí y se escribe directo en su nodo (transform) en cada cuadro.
  // React solo vuelve a dibujar cuando un globo revienta o cambia la ronda.
  const estado = useRef({ globos, dwell: {}, pausa: false, vidas: maxVidas, cola: [], dims: { w: 360, h: 480, zt: 90 }, d: 80, foco: null, seguidas: 0 });
  const nodos = useRef({});

  const totalCorrectos = rondas.reduce((n, x) => n + x.correctos.length, 0);
  const quedan = globos.filter((g) => g.vivo && g.ok).length;
  const variosCorrectos = (rondas[r]?.correctos.length || 0) > 1;
  const d = diametro(dims, globos.length);
  estado.current.d = d;

  // Mide la escena y la franja de arriba (consigna + marcador): los globos solo viven debajo de ella.
  useLayoutEffect(() => {
    const capa = capaRef.current;
    const hud = hudRef.current;
    if (!capa) return undefined;
    const medir = () => {
      const w = capa.clientWidth;
      const h = capa.clientHeight;
      const zt = hud ? hud.offsetTop + hud.offsetHeight + 4 : 0;
      const prev = estado.current.dims;
      if (prev.w === w && prev.h === h && prev.zt === zt) return;
      estado.current.dims = { w, h, zt };
      setDims({ w, h, zt });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(capa);
    if (hud) ro.observe(hud);
    return () => ro.disconnect();
  }, [fase]);

  // Todos los temporizadores se cancelan al salir
  const agendar = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // El aviso se apaga solo (menos el de fin de ronda, que lo quita el cambio de ronda)
  useEffect(() => {
    if (!aviso || aviso.fijo) return undefined;
    const id = setTimeout(() => setAviso(null), AVISO_MS);
    return () => clearTimeout(id);
  }, [aviso]);
  useEffect(() => {
    if (!pista) return undefined;
    const id = setTimeout(() => setPista(false), 6000);
    return () => clearTimeout(id);
  }, [pista]);

  /** El globo bajo el dedo o el cursor se resalta con un borde (directo en el DOM, sin volver a dibujar). */
  const marcarFoco = (id) => {
    const st = estado.current;
    if (st.foco === id) return;
    if (st.foco != null) nodos.current[st.foco]?.classList.remove('gc-foco');
    st.foco = id;
    if (id != null) nodos.current[id]?.classList.add('gc-foco');
  };

  /** Posición del puntero en píxeles de la escena, o null si cae sobre la franja de la consigna. */
  const enEscena = (e) => {
    const rect = capaRef.current?.getBoundingClientRect();
    if (!rect?.width) return null;
    const { w, h, zt } = estado.current.dims;
    const px = ((e.clientX - rect.left) / rect.width) * w;
    const py = ((e.clientY - rect.top) / rect.height) * h;
    return py < zt ? null : [px, py];
  };
  const globoBajo = ([px, py]) => {
    const { w, h } = estado.current.dims;
    let mejor = null;
    let mejorD = Infinity;
    for (const g of estado.current.globos) {
      if (!g.vivo) continue;
      const dist = Math.hypot(px - g.x * w, py - g.y * h);
      if (dist < estado.current.d * 0.62 + 8 && dist < mejorD) {
        mejor = g;
        mejorD = dist;
      }
    }
    return mejor;
  };

  /** Sin cámara: tocar un globo (en el momento de presionar, sin esperar al siguiente cuadro). */
  const tocar = (e) => {
    if (camara || estado.current.pausa || fase !== 'juego') return;
    const p = enEscena(e);
    const mejor = p && globoBajo(p);
    marcarFoco(mejor ? mejor.id : null);
    if (mejor) estado.current.cola.push(mejor);
  };
  const apuntar = (e) => {
    if (camara || estado.current.pausa || fase !== 'juego') return;
    const p = enEscena(e);
    marcarFoco(p ? (globoBajo(p)?.id ?? null) : null);
  };

  // Teclado: el número del globo (1, 2, 3…) lo revienta
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      if (!/^[1-9]$/.test(e.key)) return;
      const g = estado.current.globos.find((x) => x.id === Number(e.key) - 1 && x.vivo);
      if (!g || estado.current.pausa) return;
      e.preventDefault();
      estado.current.cola.push(g);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fase]);

  useEffect(() => {
    if (fase !== 'juego' || !rondas[r]) return undefined;
    let id;
    let t0 = performance.now();
    const st = estado.current;
    st.cola = [];
    const quitarDespues = (lista, ms) =>
      agendar(() => {
        st.globos = st.globos.filter((g) => !lista.includes(g));
        setGlobos(st.globos);
      }, ms);
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      if (document.hidden) {
        st.dwell = {};
        return;
      }
      const c = cursorRef.current?.current;
      if (st.pausa) return;
      const { w, h, zt } = st.dims;
      const reventados = [];
      for (const g of st.cola.splice(0)) {
        if (g.vivo) {
          g.vivo = false;
          reventados.push(g);
        }
      }
      let mayor = 0;
      let cercano = null;
      let cercanoD = Infinity;
      for (const g of st.globos) {
        if (!g.vivo) continue;
        g.y -= g.v * dt;
        if (g.y * h + st.d * 1.15 < zt) g.y = (h + st.d * 0.7) / h; // sale por detrás de la consigna y vuelve a subir
        const nodo = nodos.current[g.id];
        if (nodo) nodo.style.transform = `translate3d(${g.x * w}px,${g.y * h}px,0)`;
        if (!camara || !c?.visible || g.y * h < zt + st.d * 0.2) continue;
        const dx = ((c.sx ?? c.x) - g.x) * w;
        const dy = ((c.sy ?? c.y) - g.y) * h;
        const dist = Math.hypot(dx, dy);
        if (dist < st.d * 0.62 + 6) {
          if (dist < cercanoD) {
            cercano = g;
            cercanoD = dist;
          }
          st.dwell[g.id] = st.dwell[g.id] || t;
          mayor = Math.max(mayor, Math.min(1, (t - st.dwell[g.id]) / DWELL_MS));
          if (c.pinch || t - st.dwell[g.id] > DWELL_MS) {
            g.vivo = false;
            reventados.push(g);
          }
        } else delete st.dwell[g.id];
      }
      if (camara) {
        marcarFoco(cercano && cercano.vivo ? cercano.id : null);
        if (c) c.dwell = c.pinch ? 0 : mayor;
      }
      if (!reventados.length) return;
      marcarFoco(null);
      for (const g of reventados) {
        delete st.dwell[g.id];
        nodos.current[g.id]?.classList.add(g.ok ? 'gc-fin-bien' : 'gc-fin-mal');
        if (g.ok) {
          st.seguidas = seguidasTras(st.seguidas, true);
          sonar('pop'); sonar('correcto');
          vibrar(40);
          setBuenos((b) => b + 1);
          setPista(false);
          setAviso({ tipo: 'ok', texto: animoPorSeguidas(st.seguidas) || `¡${g.t}!` });
        } else {
          st.seguidas = 0;
          st.vidas -= 1;
          const v = st.vidas;
          sonar('incorrecto');
          vibrar([90, 50, 90]);
          setErrores((e) => e + 1);
          setVidas(v);
          setPista(false);
          setAviso({ tipo: 'mal', texto: v > 0 ? 'No era' : '¡Se acabaron las vidas!' });
          // El globo se desinfla y los correctos que quedan se resaltan con borde
          const correctos = (revelarCorrecta() ? st.globos : []).filter((o) => o.vivo && o.ok).map((o) => nodos.current[o.id]).filter(Boolean);
          correctos.forEach((n) => n.classList.add('gc-resalta'));
          agendar(() => correctos.forEach((n) => n.classList.remove('gc-resalta')), RESALTA_MS);
        }
      }
      quitarDespues(reventados.filter((g) => g.ok), SALE_BIEN_MS);
      quitarDespues(reventados.filter((g) => !g.ok), SALE_MAL_MS);
      if (st.vidas <= 0) {
        st.pausa = true;
        agendar(() => setFase('fin'), 1100);
        return;
      }
      if (!st.globos.some((g) => g.vivo && g.ok)) {
        st.pausa = true;
        const ultima = r + 1 >= rondas.length;
        setAviso({ tipo: 'ok', texto: ultima ? '¡Todos los globos correctos!' : `¡Ronda ${r + 1} lista!`, fijo: true });
        agendar(() => {
          if (!ultima) {
            const n = crearGlobos(rondas[r + 1]);
            st.globos = n;
            nodos.current = {};
            st.dwell = {};
            st.foco = null;
            st.pausa = false;
            setR(r + 1);
            setGlobos(n);
            setAviso(null);
          } else setFase('fin');
        }, 1300);
      }
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, fase]);

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'fin') {
    const aciertos = aciertosNetos(buenos, errores);
    return (
      <FinJuego
        aciertos={aciertos}
        total={totalCorrectos}
        mensaje={
          vidas <= 0
            ? '¡Se acabaron las vidas!'
            : errores === 0
              ? '¡Todos los globos correctos y sin errores!'
              : `¡Todos los globos correctos! ${errores === 1 ? '1 globo equivocado' : `${errores} globos equivocados`}.`
        }
        onRepetir={onRepetir}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: totalCorrectos,
            detalle: { errores, reventados: buenos, vidas, rondas: vidas > 0 ? rondas.length : r, modo: camara ? 'camara' : 'toque' },
          })
        }
      />
    );
  }

  const textoPista = camara ? 'Apunta con el dedo índice para reventar' : tactil ? 'Toca el globo correcto' : 'Haz clic en el globo correcto o pulsa su número';

  return (
    <div className="tarjeta ki-globos" style={{ '--std-color': COLOR }}>
      <h2 className="sr-only">{actividad.titulo || 'Revienta los globos'}</h2>
      <Escenario camara={camara} onSinCamara={pasarATocar} claseEscena="escenario gc-escena">
        {(c) => {
          cursorRef.current = c;
          return (
            <div ref={capaRef} className="gc-capa" onPointerDown={tocar} onPointerMove={apuntar} onPointerLeave={() => marcarFoco(null)}>
              <div className="gc-globos" style={{ '--zt': `${dims.zt}px` }}>
                {globos.map((g) => (
                  <div
                    key={`${r}-${g.id}`}
                    ref={(n) => {
                      if (n) nodos.current[g.id] = n;
                      else delete nodos.current[g.id];
                    }}
                    className="gc-g"
                    style={{ transform: `translate3d(${g.x * dims.w}px,${g.y * dims.h}px,0)`, '--d': `${d}px`, '--c': g.color }}
                  >
                    <div className="gc-fig" style={{ animationDelay: `${-(g.id % 5) * 0.55}s` }}>
                      <span className="gc-trozos" aria-hidden="true">
                        <i className="gc-onda" />
                        {TROZOS.map((t, k) => (
                          <i key={k} className="gc-trozo" style={{ '--tx': t.tx, '--ty': t.ty, '--rot': `${t.rot}deg` }} />
                        ))}
                      </span>
                      <div className="gc-cuerpo">
                        <span className="gc-txt" style={{ fontSize: `${letraDe(g.t, d)}px` }}>
                          {g.t}
                        </span>
                        {!tactil && !camara && (
                          <i className="gc-num" aria-hidden="true">
                            {g.id + 1}
                          </i>
                        )}
                      </div>
                      <svg className="gc-hilo" viewBox="0 0 20 64" aria-hidden="true">
                        <path d="M10 0 L16 7 L4 7 Z" fill="var(--c)" />
                        <path d="M10 7 C4 18 16 28 10 40 S4 56 10 64" stroke="rgb(255 255 255 / .85)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                      </svg>
                    </div>
                  </div>
                ))}
              </div>

              <div ref={hudRef} className="gc-hud">
                <FilaEstandar hechas={r} total={rondas.length} vidas={vidas} maxVidas={maxVidas} etiqueta={`Ronda ${r + 1} de ${rondas.length}`} sobreVideo={camara}>
                  <span className="gc-modo" onPointerDown={(e) => e.stopPropagation()}>
                    <BotonCambiarModo compacto onConfirmar={volver} />
                  </span>
                  {variosCorrectos && (
                    <span className="gc-pill tabular-nums" aria-label={`Quedan ${quedan} globos correctos`}>
                      Faltan {quedan}
                    </span>
                  )}
                </FilaEstandar>
                <CintaPregunta key={`c${r}`} texto={rondas[r].consigna} etiqueta="Escuchar la consigna" className="gc-cinta" />
              </div>

              <p role="status" aria-live="polite" className={`gc-aviso ${aviso ? (aviso.tipo === 'ok' ? 'gc-aviso-ok' : 'gc-aviso-mal') : pista ? 'gc-aviso-pista' : 'gc-aviso-vacio'}`}>
                {aviso?.texto || (pista ? textoPista : '')}
              </p>
            </div>
          );
        }}
      </Escenario>
      <p className="sr-only">Globos en pantalla: {globos.filter((g) => g.vivo).map((g) => `${g.id + 1}: ${g.t}`).join(', ')}.</p>
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
    </div>
  );
}

export default function GlobosCamara({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Revienta los globos"
      instruccion="Revienta solo los globos que cumplen la consigna. Con la cámara, apunta con el dedo índice; sin ella, toca el globo o pulsa su número (1, 2, 3…)."
      icono={Target}
      color={COLOR}
      reglas={[`${maxVidas} vidas`, 'Teclado: 1, 2, 3…']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}

const ESTILOS = `
/* Tarjeta: casi invisible, la escena es lo único que se ve (en la vista previa y en la evaluación queda transparente). */
.tarjeta.ki-globos { padding: .35rem; border-radius: 1.6rem; background: #e0f2fe; border: 2px solid #7dd3fc; overflow: hidden; }
:root.oscuro .tarjeta.ki-globos { background: #111827; border-color: #1e3a5f; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-globos { background: transparent; border: 0; padding: .25rem; max-width: none; }
/* Pantalla completa: sin encabezado ni columna lateral; la escena llena TODO el espacio libre, sea cual sea su proporción. */
.modo-juego > .tarjeta.ki-globos:has(> .esc-camara) { display: flex; flex-direction: column; }
.modo-juego > .tarjeta.ki-globos > .esc-camara { grid-column: auto; grid-row: auto; }
.modo-juego > .tarjeta.ki-globos > .esc-camara > .esc-area > .escenario.gc-escena { width: 100cqw; height: 100cqh; aspect-ratio: auto; }
.ki-globos .gc-escena { border-radius: 1.4rem; box-shadow: 0 0 0 2px #7dd3fc; background: #bae6fd; }
:root.oscuro .ki-globos .gc-escena { box-shadow: 0 0 0 2px #1e3a5f; background: #0f172a; }
/* Cielo liso */
.ki-globos .gc-escena > .bg-gradient-to-br { background: #bae6fd; }
:root.oscuro .ki-globos .gc-escena > .bg-gradient-to-br { background: #0f172a; }

.gc-capa { position: absolute; inset: 0; z-index: 10; overflow: hidden; touch-action: none; }
/* Los globos se desvanecen al subir por detrás de la consigna */
.gc-globos { position: absolute; inset: 0; pointer-events: none; -webkit-mask-image: linear-gradient(to bottom, transparent calc(var(--zt) - 6px), #000 calc(var(--zt) + 34px)); mask-image: linear-gradient(to bottom, transparent calc(var(--zt) - 6px), #000 calc(var(--zt) + 34px)); }
.gc-g { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform; }
.gc-fig { position: absolute; left: 0; top: 0; transform-origin: 0 calc(var(--d) * 1.1); animation: gc-balancea 3.2s ease-in-out infinite; }
.gc-trozos { position: absolute; left: 0; top: 0; pointer-events: none; }
.gc-trozo { position: absolute; left: calc(var(--d) * -.09); top: calc(var(--d) * -.06); width: calc(var(--d) * .18); height: calc(var(--d) * .12); border-radius: 60% 10% 60% 10%; background: var(--c); opacity: 0; }
.gc-onda { position: absolute; left: calc(var(--d) * -.5); top: calc(var(--d) * -.5); width: var(--d); height: var(--d); border-radius: 50%; border: 4px solid var(--c); opacity: 0; }
.gc-cuerpo { position: absolute; left: calc(var(--d) / -2); top: calc(var(--d) * -.56); width: var(--d); height: calc(var(--d) * 1.12); display: flex; align-items: center; justify-content: center; text-align: center; border-radius: 50% 50% 50% 50% / 57% 57% 43% 43%; color: #fff; font-weight: 900; line-height: 1.05;
  background: radial-gradient(ellipse 34% 24% at 31% 21%, rgb(255 255 255 / .4), rgb(255 255 255 / 0)), var(--c);
  box-shadow: 0 0 0 0 transparent; transition: box-shadow .12s; animation: gc-infla .35s ease-out backwards; }
.gc-txt { padding: 0 7%; text-shadow: 0 1px 2px rgb(0 0 0 / .4); overflow-wrap: normal; word-break: keep-all; text-wrap: balance; }
.gc-num { position: absolute; bottom: 7%; left: 50%; translate: -50% 0; min-width: 1.5em; padding: 0 .3em; border-radius: 999px; background: rgb(255 255 255 / .28); font-size: .875rem; font-style: normal; font-weight: 800; line-height: 1.5; }
.gc-hilo { position: absolute; left: calc(var(--d) * -.1); top: calc(var(--d) * .54); width: calc(var(--d) * .2); height: calc(var(--d) * .64); overflow: visible; }
/* Globo bajo el dedo o el cursor: borde claro y oscuro (se ve sobre cualquier color) */
.gc-foco .gc-cuerpo { box-shadow: 0 0 0 4px #ffffff, 0 0 0 8px #0f172a; }
/* Tras un error, el globo correcto queda con borde verde */
.gc-resalta .gc-cuerpo { box-shadow: 0 0 0 4px #ffffff, 0 0 0 8px #15803d; }
/* Acierto: el globo sale; error: se desinfla y se atenúa */
.gc-fin-bien .gc-fig { animation: none; }
.gc-fin-bien .gc-cuerpo { animation: gc-pum .16s ease-out forwards; }
.gc-fin-bien .gc-hilo { transform-origin: 50% 0; animation: gc-hilo-cae .5s ease-in forwards; }
.gc-fin-bien .gc-trozo { animation: gc-trozo .5s cubic-bezier(.2,.7,.4,1) forwards; }
.gc-fin-bien .gc-onda { animation: gc-onda .4s ease-out forwards; }
.gc-fin-mal .gc-fig { transform-origin: 0 0; animation: gc-desinfla ${SALE_MAL_MS - 200}ms ease-in forwards; }

/* Marcador y consigna (estándar), dentro del cielo: fila de avance + corazones y, debajo, la cinta de la consigna. */
.gc-hud { position: absolute; z-index: 5; left: 0; right: 0; top: 0; display: flex; flex-direction: column; gap: .4rem; padding: .5rem .55rem 0; pointer-events: none; }
.gc-hud .gc-modo, .gc-hud .std-oir { pointer-events: auto; }
.gc-cinta { width: 100%; box-shadow: 0 10px 20px -12px rgba(15, 23, 42, .6); }
.gc-modo .chip { min-height: 2.75rem; min-width: 2.75rem; background: rgb(255 255 255 / .96); color: #0f2a5c; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, .65); }
.gc-modo .chip.bg-amber-100 { background: #fef3c7; color: #78350f; }
.gc-pill { display: inline-flex; align-items: center; min-height: 2.75rem; border-radius: 999px; padding: .15rem .8rem; background: rgb(255 255 255 / .96); color: #9d174d; font-size: .95rem; font-weight: 800; white-space: nowrap; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, .65); }
@container (max-height: 340px) {
  .gc-hud { flex-direction: row; align-items: center; padding-top: .4rem; }
  .gc-hud .std-fila { flex: none; }
  .gc-hud .std-prog { width: min(8rem, 22cqw); }
  .gc-cinta { flex: 1; width: auto; min-width: 0; }
}

/* Aviso: una sola línea corta, abajo */
.gc-aviso { position: absolute; z-index: 6; left: 50%; bottom: 4.2%; translate: -50% 0; max-width: 82%; margin: 0; padding: .3rem .95rem; border-radius: 999px; font-weight: 800; font-size: clamp(.95rem, 3.4cqw, 1.2rem); text-align: center; pointer-events: none; background: rgb(255 255 255 / .96); box-shadow: 0 0 0 2px #7dd3fc; }
.gc-aviso-vacio { display: none; }
.gc-aviso-ok { color: #047857; }
.gc-aviso-mal { color: #b91c1c; }
.gc-aviso-pista { color: #9d174d; }

@keyframes gc-infla { from { opacity: 0; transform: scale(.4) } to { opacity: 1; transform: none } }
@keyframes gc-pum { 0% { transform: scale(1); opacity: 1 } 45% { transform: scale(1.22); opacity: 1 } 100% { transform: scale(1.3); opacity: 0 } }
@keyframes gc-trozo { 0% { transform: translate(0, 0) rotate(0) scale(1); opacity: 1 } 100% { transform: translate(calc(var(--tx) * var(--d)), calc(var(--ty) * var(--d) + var(--d) * .35)) rotate(var(--rot)) scale(.5); opacity: 0 } }
@keyframes gc-onda { 0% { transform: scale(.5); opacity: .8 } 100% { transform: scale(1.6); opacity: 0 } }
@keyframes gc-hilo-cae { to { transform: translateY(calc(var(--d) * .5)) rotate(25deg); opacity: 0 } }
@keyframes gc-balancea { 0%, 100% { transform: rotate(-3.5deg) } 50% { transform: rotate(3.5deg) } }
@keyframes gc-desinfla { to { opacity: .25; transform: translateY(14%) scale(.5, .4) } }
@media (prefers-reduced-motion: reduce) {
  .gc-cuerpo, .gc-fig, .gc-fin-bien .gc-fig, .gc-fin-mal .gc-fig, .gc-fin-bien .gc-cuerpo, .gc-fin-bien .gc-hilo, .gc-trozo, .gc-onda { animation: none !important; }
  .gc-fin-bien .gc-cuerpo, .gc-fin-mal .gc-fig { opacity: 0; }
}
`;
