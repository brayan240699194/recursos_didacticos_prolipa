import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Flag, Hand, HandFist, LoaderCircle, Mountain, X } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { CintaPregunta } from '../games/Estandar.jsx';
import ErrorCamara from './ErrorCamara.jsx';
import ModoRostro, { ESTILOS_BASE, Estado, MarcadorEscena } from './RostroComun.jsx';
import { useHandTracking } from '../signs/useHandTracking.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { enModoEvaluacion } from '../../dominio/comun/modoEvaluacion.js';
import { aciertosNetos } from '../../dominio/camara/puntuacion.js';
import { ABIERTA_MIN_MS, PUNO_INICIAL, avanzarPuno, gestoMano, posicionMano, suavizar } from '../../dominio/camara/eleccionMano.js';
import { armarPartida, resbalar, rondasDe, subir } from '../../dominio/juegos/escaladaLogica.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Escalada del conocimiento (con la mano)
// Un escalador sube una montaña, un tramo por cada respuesta correcta. Con cámara: pasa la MANO ABIERTA sobre la
// respuesta que creas correcta y CIERRA LA MANO (puño) para agarrarla. Sin cámara: toca la respuesta (o teclas 1 a 4).
//
// { tipo: "camara-escalada", titulo, instruccion?, rondas: [{ pregunta, opciones: [2-4], correcta, explicacion? }] }
//
// Vidas: 3. Una respuesta equivocada es un resbalón: quita una vida y esa opción se descarta (la pregunta sigue).
// aciertos = tramos subidos − resbalones (nunca negativo); total = número de preguntas de la partida.
// Pensada para el proyector, por turnos con toda la clase.
//
// Diseño: la escena ocupa toda la pantalla (sin cabecera de texto): marcador mínimo y pregunta arriba, a la izquierda la
// pista de avance (un nodo por tramo) y a la derecha las respuestas (2 columnas en pantallas anchas, una columna en el
// celular vertical). La mano que elige se detecta por el lugar real de cada respuesta en pantalla: mientras está abierta
// sobre una, un anillo azul se llena y pasa a verde cuando ya se puede cerrar el puño. Si se pierde la mano, su marca
// queda tenue donde estaba.

const COLOR = '#c2410c'; // naranja vivo (-700: texto blanco con contraste ≥ 4,5:1)
const ACENTOS = ['#1d4ed8', '#6d28d9', '#0f766e', '#be185d']; // uno por respuesta: el número va en blanco (contraste ≥ 4,5:1)
const PAUSA_ACIERTO_MS = 1500;
const PAUSA_FIN_MS = 1200;
const PERDIDO_MS = 700; // sin ver la mano tanto tiempo: se avisa
const MARGEN_PX = 14; // la respuesta que ya tiene la mano encima no se suelta hasta salir un poco de su borde

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const maxVidas = vidasJuego(actividad, 3);
  const evaluacion = enModoEvaluacion();
  const partida = useMemo(() => armarPartida(actividad), [actividad]);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [altura, setAltura] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [errores, setErrores] = useState(0);
  const [descartadas, setDescartadas] = useState([]);
  const [acertada, setAcertada] = useState(null); // índice de la respuesta correcta ya agarrada
  const [sobre, setSobre] = useState(null); // respuesta bajo la mano abierta
  const [armada, setArmada] = useState(false); // ya se puede cerrar la mano para agarrarla
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [manoVisible, setManoVisible] = useState(true);

  const seguidas = useRef(0); // aciertos seguidos (interno: solo decide cuándo mostrar una frase de ánimo)
  const st = useRef({ idx: 0, descartadas: [], bloqueado: false, fin: false, vidas: maxVidas, altura: 0, puno: PUNO_INICIAL, mano: null, armada: false, gesto: null, xs: null, ys: null, visto: 0, cuerpo: true, sobre: null, camActiva: false });
  const nodos = useRef({}); // anillo de «mano abierta» de cada respuesta
  const botones = useRef({}); // botón de cada respuesta (para saber cuál queda bajo la mano)
  const escena = useRef(null);
  const figura = useRef(null);
  const responderRef = useRef(() => {});
  const temporizadores = useRef([]);
  const agendar = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  const alMano = useCallback((lm) => {
    const s = st.current;
    const pos = lm ? posicionMano(lm) : null;
    s.mano = pos ? { ...pos, gesto: gestoMano(lm) } : null;
    if (s.mano) s.visto = performance.now();
  }, []);
  const { videoRef, estado, error, iniciar, detener } = useHandTracking(alMano, { manos: 1 });

  useEffect(() => {
    st.current.camActiva = camara && estado === 'activo';
  }, [camara, estado]);
  useEffect(() => {
    if (camara) iniciar();
    return () => detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camara]);

  const ronda = partida[idx];

  const responder = (k) => {
    const s = st.current;
    if (s.bloqueado || s.fin || !ronda || s.descartadas.includes(k)) return;
    sonar('agarre');
    seguidas.current = seguidasTras(seguidas.current, k === ronda.correcta);
    if (k === ronda.correcta) {
      s.bloqueado = true;
      s.altura = subir(s.altura, n);
      agendar(() => sonar(s.altura >= n ? 'cima' : 'escalada'), 140);
      if (s.altura < n) agendar(() => sonar('correcto'), 420);
      vibrar([90, 60, 160]);
      setAcertada(k);
      setAltura(s.altura);
      setAviso({ tipo: 'ok', texto: `${s.altura >= n ? '¡Llegaste a la cima!' : animoPorSeguidas(seguidas.current) || '¡Subes un tramo!'}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      if (s.altura >= n) {
        s.fin = true;
        agendar(() => setFase('fin'), PAUSA_ACIERTO_MS);
      } else {
        agendar(() => {
          s.idx += 1;
          s.descartadas = [];
          s.bloqueado = false;
          s.puno = PUNO_INICIAL;
          s.sobre = null;
          s.armada = false;
          setIdx(s.idx);
          setDescartadas([]);
          setAcertada(null);
          setSobre(null);
          setArmada(false);
          setAviso(null);
        }, PAUSA_ACIERTO_MS);
      }
    } else {
      const r = resbalar({ vidas: s.vidas });
      s.vidas = r.vidas;
      s.descartadas = [...s.descartadas, k];
      s.puno = PUNO_INICIAL;
      agendar(() => sonar('resbalon'), 120);
      vibrar([100, 50, 100]);
      setVidas(r.vidas);
      setErrores((e) => e + 1);
      setDescartadas(s.descartadas);
      setAviso({ tipo: 'mal', texto: r.termina ? '¡Resbalaste y se acabaron las vidas!' : `¡Resbalaste! Esa no era. Te ${r.vidas === 1 ? 'queda 1 vida' : `quedan ${r.vidas} vidas`}.` });
      if (r.termina) {
        s.fin = true;
        s.bloqueado = true;
        agendar(() => setFase('fin'), PAUSA_FIN_MS);
      }
    }
  };
  responderRef.current = responder;

  // Respuesta que queda bajo un punto de la pantalla (con un margen para la que ya tiene la mano encima).
  const opcionEn = (px, py, actual, descartadasAhora, previa) => {
    for (let k = 0; k < actual.opciones.length; k++) {
      if (descartadasAhora.includes(k)) continue;
      const el = botones.current[k];
      if (!el) continue;
      const b = el.getBoundingClientRect();
      const m = k === previa ? MARGEN_PX : 0;
      if (px >= b.left - m && px <= b.right + m && py >= b.top - m && py <= b.bottom + m) return k;
    }
    return null;
  };

  // Bucle a 60 fps: mueve la mano en pantalla, detecta la respuesta bajo ella y el gesto abrir → cerrar sin re-render por cuadro.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let id;
    let previo = performance.now();
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const dt = t - previo;
      previo = t;
      if (document.hidden) return;
      const s = st.current;
      if (!s.camActiva || s.fin) return;
      const visible = performance.now() - s.visto < PERDIDO_MS;
      if (visible !== s.cuerpo) {
        s.cuerpo = visible;
        setManoVisible(visible);
      }
      const m = visible ? s.mano : null;
      if (m) {
        s.xs = suavizar(s.xs, m.x, 0.35);
        s.ys = suavizar(s.ys, m.y, 0.35);
      }
      const actual = partida[s.idx];
      let indice = null;
      const caja = escena.current?.getBoundingClientRect();
      if (m && s.xs != null && actual && !s.bloqueado && caja) {
        indice = opcionEn(caja.left + s.xs * caja.width, caja.top + (s.ys ?? 0.5) * caja.height, actual, s.descartadas, s.sobre);
      }
      s.puno = avanzarPuno(s.puno, { gesto: m ? m.gesto : null, indice }, dt);
      if (figura.current) {
        figura.current.style.opacity = m ? '1' : s.xs != null ? '.4' : '0';
        if (s.xs != null && caja) figura.current.style.transform = `translate3d(${s.xs * caja.width}px, ${(s.ys ?? 0.5) * caja.height}px, 0) translate(-50%, -50%)`;
        const g = !m ? 'perdida' : m.gesto === 'puno' ? 'puno' : 'abierta';
        if (g !== s.gesto) {
          s.gesto = g;
          figura.current.dataset.gesto = g;
        }
      }
      if (indice !== s.sobre) {
        s.sobre = indice;
        setSobre(indice);
      }
      if (s.puno.armado !== s.armada) {
        s.armada = s.puno.armado;
        if (s.armada) sonar('click'); // la mano ya está lista: se puede cerrar
        setArmada(s.puno.armado);
      }
      Object.entries(nodos.current).forEach(([k, el]) => {
        const grados = `${Math.round((Number(k) === indice ? Math.min(1, s.puno.abiertaMs / ABIERTA_MIN_MS) : 0) * 360)}deg`;
        if (el && el.dataset.grados !== grados) {
          el.dataset.grados = grados;
          el.style.setProperty('--prog', grados);
        }
      });
      if (s.puno.listo && s.puno.elegida != null) {
        const k = s.puno.elegida;
        s.puno = PUNO_INICIAL;
        responderRef.current(k);
      }
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, partida]);

  // Teclado: 1 a 4
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const alTeclar = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = Number(e.key) - 1;
      if (Number.isInteger(k) && k >= 0 && k < (partida[st.current.idx]?.opciones.length ?? 0)) responderRef.current(k);
    };
    window.addEventListener('keydown', alTeclar);
    return () => window.removeEventListener('keydown', alTeclar);
  }, [fase, partida]);

  if (!n) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas completas configuradas.</p>;

  if (fase === 'fin') {
    const aciertos = aciertosNetos(altura, errores);
    const cima = altura >= n;
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        mensaje={cima ? (errores === 0 ? '¡Llegaste a la cima sin resbalar!' : '¡Llegaste a la cima!') : vidas <= 0 ? '¡Resbalaste! Inténtalo otra vez.' : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { errores, tramos: altura, vidas, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const cargando = camara && estado === 'cargando';
  const camaraViva = camara && estado === 'activo';
  const ayuda = camara ? 'Abre la mano sobre la respuesta y ciérrala para elegirla.' : 'Toca la respuesta correcta (o usa las teclas 1 a 4).';
  const sinMano = camaraViva && !manoVisible;
  const texto = sinMano ? 'No veo tu mano. Muéstrala abierta.' : aviso?.texto || (camaraViva && armada && sobre != null ? 'Cierra el puño para elegir.' : evaluacion ? '' : ayuda);
  const tipo = sinMano ? 'info' : aviso?.tipo || (texto ? 'info' : null);

  return (
    <div className="tarjeta rs-carta overflow-hidden" style={{ '--std-color': COLOR, '--rs-fondo': '#ffedd5' }}>
      <h2 className="sr-only">{actividad.titulo || 'Escalada del conocimiento'}</h2>

      {/* La escena es lo único que se ve: index.css le da todo el alto libre. */}
      <div className="esc-camara">
        <div className="esc-area">
          <div ref={escena} className="escenario rs-escena rs-esc">
            {camara && (
              <>
                <video ref={videoRef} playsInline muted className={`rs-video ${camaraViva ? '' : 'invisible'}`} aria-hidden="true" />
                {camaraViva && <div className="rs-velo" aria-hidden="true" />}
              </>
            )}

            <div className="rs-dentro">
              <div className="rs-top">
                <MarcadorEscena hechas={altura} total={n} vidas={vidas} maxVidas={maxVidas} etiquetaProgreso={`Tramo ${altura} de ${n}`} volver={volver} sobreVideo={camaraViva} />
                <CintaPregunta key={`p${idx}`} texto={ronda.pregunta} className="rs-preg" />
              </div>

              <div className="rs-esc-cuerpo">
                {/* pista de avance: un nodo por tramo; la marca sube con cada acierto */}
                <div className={`rs-esc-pista ${altura >= n ? 'rs-cima' : ''}`} role="img" aria-label={`Tramo ${altura} de ${n}`}>
                  <Flag className="rs-esc-bandera" strokeWidth={2.4} aria-hidden="true" />
                  <div className="rs-esc-riel">
                    <span className="rs-esc-cuerda" />
                    {Array.from({ length: n + 1 }, (_, k) => (
                      <span key={k} className={`rs-esc-nodo ${k <= altura ? 'rs-hecho' : ''}`} style={{ bottom: `${(k / n) * 100}%` }} />
                    ))}
                    <span className="rs-esc-sube" style={{ bottom: `${(altura / n) * 100}%` }}>
                      <ArrowUp className="size-3/5" strokeWidth={3} aria-hidden="true" />
                    </span>
                  </div>
                </div>

                {/* respuestas: «agarres» de la pared */}
                <div className="rs-esc-ops" role="group" aria-label="Respuestas">
                  {ronda.opciones.map((o, k) => {
                    const descartada = descartadas.includes(k);
                    const ok = acertada === k;
                    const activa = sobre === k;
                    const lista = activa && armada; // mano abierta el tiempo suficiente: ya se puede cerrar
                    const largo = o.length;
                    return (
                      <button
                        key={`${idx}-${k}`}
                        ref={(el) => {
                          if (el) botones.current[k] = el;
                          else delete botones.current[k];
                        }}
                        type="button"
                        disabled={descartada || acertada != null}
                        onClick={() => responder(k)}
                        aria-label={`Respuesta ${k + 1}: ${o}${descartada ? ' (descartada)' : ''}`}
                        className={`rs-esc-op ${ok ? 'rs-ok' : ''} ${descartada ? 'rs-desc' : ''} ${lista ? 'rs-lista' : activa ? 'rs-sobre' : ''}`}
                        style={{ '--a': ACENTOS[k % ACENTOS.length], '--k': largo > 40 ? 3.2 : largo > 22 ? 3.9 : largo > 10 ? 4.8 : 6.2 }}
                      >
                        <span className="rs-esc-num" aria-hidden="true">{descartada ? <X className="size-full" strokeWidth={4} /> : k + 1}</span>
                        <span className="rs-esc-txt">{o}</span>
                        {/* anillo de espera: se llena (azul) mientras mantienes la mano abierta y pasa a verde cuando ya puedes cerrar el puño */}
                        {camara && (
                          <span
                            ref={(el) => {
                              if (el) nodos.current[k] = el;
                              else delete nodos.current[k];
                            }}
                            className="rs-esc-anillo"
                            style={{ '--prog': '0deg', opacity: activa ? 1 : 0 }}
                            aria-hidden="true"
                          >
                            <HandFist strokeWidth={2.6} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Estado tipo={tipo} texto={texto} />
            </div>

            {/* La mano del estudiante: abierta o cerrada, sigue a la mano real. */}
            {camaraViva && (
              <span ref={figura} className="rs-esc-mano" data-gesto="abierta" style={{ opacity: 0 }} aria-hidden="true">
                <Hand className="rs-esc-abierta" strokeWidth={2.4} />
                <HandFist className="rs-esc-puno" strokeWidth={2.4} />
              </span>
            )}

            {cargando && (
              <div className="rs-cubre" role="status">
                <p className="flex flex-col items-center gap-2 text-lg font-extrabold">
                  <LoaderCircle className="size-10 animate-girar" aria-hidden="true" />
                  Preparando la cámara…
                  <span className="text-sm font-bold text-[#cbd5e1]">Si el navegador pregunta, elige «Permitir».</span>
                </p>
              </div>
            )}
            {camara && estado === 'error' && <ErrorCamara enEscena error={error} onReintentar={() => iniciar()} onTocar={pasarATocar} />}
          </div>
        </div>
      </div>

      <style>{ESTILOS_BASE}</style>
      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
.rs-esc-cuerpo { position: relative; flex: 1; min-height: 0; display: flex; gap: max(.4rem, calc(1.6 * var(--u))); }

/* Pista de avance: cuerda con un nodo por tramo, la bandera arriba y la marca que sube. */
.rs-esc-pista { position: relative; flex: none; width: clamp(2.9rem, calc(11 * var(--u)), 5rem); border-radius: 1.1rem; background: rgba(255, 255, 255, .92); box-shadow: 0 12px 24px -14px rgba(15, 42, 92, .6); }
.rs-esc-bandera { position: absolute; top: .45rem; left: 50%; width: clamp(1.3rem, calc(5 * var(--u)), 2.1rem); height: clamp(1.3rem, calc(5 * var(--u)), 2.1rem); transform: translateX(-50%); color: var(--std-color); }
.rs-esc-riel { position: absolute; inset: clamp(2.2rem, calc(8.5 * var(--u)), 3.4rem) 0 clamp(1.3rem, calc(4.4 * var(--u)), 1.8rem); }
.rs-esc-cuerda { position: absolute; top: 0; bottom: 0; left: 50%; width: 4px; margin-left: -2px; border-radius: 4px; background: #fed7aa; }
.rs-esc-nodo { position: absolute; left: 50%; width: clamp(.6rem, calc(2.2 * var(--u)), .9rem); height: clamp(.6rem, calc(2.2 * var(--u)), .9rem); margin: 0 0 calc(clamp(.6rem, calc(2.2 * var(--u)), .9rem) / -2) calc(clamp(.6rem, calc(2.2 * var(--u)), .9rem) / -2); border-radius: 50%; background: #fff; border: 3px solid #fdba74; transition: background .3s, border-color .3s; }
.rs-esc-nodo.rs-hecho { background: var(--std-color); border-color: var(--std-color); }
.rs-esc-sube { position: absolute; left: 50%; display: grid; place-items: center; width: clamp(1.9rem, calc(7.5 * var(--u)), 3rem); aspect-ratio: 1; transform: translate(-50%, 50%); border-radius: 50%; background: var(--std-color); color: #fff; border: 3px solid #fff; box-shadow: 0 0 0 1.5px rgba(15, 42, 92, .45); transition: bottom .4s ease-out; }

/* Respuestas: 2 columnas en pantallas anchas, una columna en el celular vertical. */
.rs-esc-ops { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(0, 1fr); gap: max(.4rem, calc(1.6 * var(--u))); }
.rs-esc-ops > :last-child:nth-child(odd) { grid-column: 1 / -1; }
@container (max-aspect-ratio: 11/10) { .rs-esc-ops { grid-template-columns: minmax(0, 1fr); } .rs-esc-ops > :last-child:nth-child(odd) { grid-column: auto; } .rs-esc-txt { font-size: clamp(1rem, calc(var(--k) * 1.3 * var(--u)), 2.2rem); } }
.rs-esc-op { --a: #1a76fa; position: relative; overflow: hidden; display: flex; align-items: center; gap: max(.5rem, calc(2.4 * var(--u))); padding: .4rem max(.6rem, calc(2.4 * var(--u))); min-height: 3rem; border-radius: calc(3.4 * var(--u)); border: 3px solid var(--a); background: #fff; color: #0f2a5c; font-weight: 900; text-align: left; box-shadow: 0 12px 24px -16px rgba(15, 42, 92, .6); cursor: pointer; transition: box-shadow .15s, background .2s, border-color .2s, opacity .2s; }
.rs-esc-op:not(:disabled):active { transform: scale(.99); }
.rs-esc-op:focus-visible { outline: 3px solid #facc15; outline-offset: 2px; }
.rs-esc-num { flex: none; display: grid; place-items: center; width: clamp(1.9rem, calc(7 * var(--u)), 3rem); height: clamp(1.9rem, calc(7 * var(--u)), 3rem); border-radius: 50%; background: var(--a); color: #fff; font-size: clamp(.95rem, calc(3.6 * var(--u)), 1.6rem); font-weight: 900; }
.rs-esc-num > svg { padding: 22%; }
.rs-esc-txt { position: relative; flex: 1; min-width: 0; font-size: clamp(.95rem, calc(var(--k) * var(--u)), 2.2rem); line-height: 1.12; overflow-wrap: anywhere; hyphens: auto; }
.rs-esc-op.rs-sobre { border-color: var(--std-color); box-shadow: 0 0 0 4px color-mix(in srgb, var(--std-color) 40%, transparent), 0 12px 24px -16px rgba(15, 42, 92, .6); }
.rs-esc-op.rs-lista { border-color: #047857; background: #ecfdf5; box-shadow: 0 0 0 4px rgba(4, 120, 87, .4), 0 12px 24px -16px rgba(15, 42, 92, .6); }
.rs-esc-op.rs-ok { background: #047857; border-color: #047857; color: #fff; }
.rs-esc-op.rs-ok .rs-esc-num { background: #fff; color: #047857; }
.rs-esc-op.rs-desc { opacity: .42; box-shadow: none; }
.rs-esc-op.rs-desc .rs-esc-num { background: #be123c; }
.rs-esc-op.rs-desc .rs-esc-txt { text-decoration: line-through; }

/* Anillo de espera sobre la respuesta: azul mientras se llena, verde cuando ya se puede cerrar el puño. */
.rs-esc-anillo { --prog: 0deg; flex: none; position: relative; display: grid; place-items: center; width: clamp(2.5rem, calc(9 * var(--u)), 3.6rem); aspect-ratio: 1; border-radius: 50%; color: var(--std-color); background: conic-gradient(var(--std-color) var(--prog), #fed7aa 0); transition: opacity .1s; pointer-events: none; }
.rs-esc-anillo::before { content: ''; position: absolute; inset: 17%; border-radius: 50%; background: #fff; }
.rs-esc-anillo > svg { position: relative; width: 52%; height: 52%; }
.rs-esc-op.rs-lista .rs-esc-anillo { color: #047857; background: #047857; }

/* La mano del estudiante: abierta, cerrada o perdida (tenue y con borde punteado donde estaba). */
.rs-esc-mano { position: absolute; left: 0; top: 0; will-change: transform; z-index: 30; display: grid; place-items: center; width: clamp(2.6rem, calc(10 * var(--u)), 4rem); height: clamp(2.6rem, calc(10 * var(--u)), 4rem); transform: translate(-50%, -50%); border-radius: 50%; background: #fff; color: #0f2a5c; border: 3px solid var(--std-color); box-shadow: 0 0 0 1.5px rgba(15, 42, 92, .5), 0 8px 16px -8px rgba(15, 42, 92, .7); pointer-events: none; transition: opacity .15s; }
.rs-esc-mano > svg { width: 58%; height: 58%; grid-area: 1 / 1; }
.rs-esc-mano[data-gesto='abierta'] .rs-esc-puno, .rs-esc-mano[data-gesto='puno'] .rs-esc-abierta, .rs-esc-mano[data-gesto='perdida'] .rs-esc-puno { display: none; }
.rs-esc-mano[data-gesto='puno'] { background: var(--std-color); color: #fff; border-color: #fff; }
.rs-esc-mano[data-gesto='perdida'] { border-style: dashed; }
@media (prefers-reduced-motion: reduce) { .rs-esc-sube, .rs-esc-op, .rs-esc-mano, .rs-esc-anillo { transition: none; } }
/* Animaciones propias: el escalador sube con impulso, la cuerda se tensa, la cima destella y los agarres reaccionan. */
.rs-esc-sube { transition: bottom .6s cubic-bezier(.3, 1.5, .5, 1); animation: rs-esc-balanceo 2.4s ease-in-out infinite; }
.rs-esc-sube::after { content: ''; position: absolute; inset: -.35rem; border-radius: 50%; border: 2px solid var(--std-color); opacity: 0; animation: rs-esc-ondas 2.4s ease-out infinite; }
.rs-esc-nodo { transition: background .3s, border-color .3s, transform .45s cubic-bezier(.2, 1.8, .4, 1); }
.rs-esc-nodo.rs-hecho { transform: scale(1.35); }
.rs-esc-cuerda { background: repeating-linear-gradient(180deg, #fdba74 0 6px, #fed7aa 6px 10px); }
.rs-esc-bandera { transform-origin: 20% 100%; animation: rs-esc-ondea 1.8s ease-in-out infinite; }
.rs-esc-pista.rs-cima { animation: rs-esc-cima .7s ease-out; }
.rs-esc-op { animation: rs-esc-entra .4s cubic-bezier(.2, 1.3, .4, 1) backwards; }
.rs-esc-op:nth-child(2) { animation-delay: 60ms; } .rs-esc-op:nth-child(3) { animation-delay: 120ms; } .rs-esc-op:nth-child(4) { animation-delay: 180ms; }
.rs-esc-op.rs-ok { animation: rs-esc-agarre .55s cubic-bezier(.2, 1.5, .4, 1) forwards; }
.rs-esc-op.rs-ok::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle, rgba(255, 255, 255, .85), rgba(255, 255, 255, 0) 65%); animation: rs-esc-destello .7s ease-out forwards; }
.rs-esc-op.rs-desc { animation: rs-esc-resbala .45s ease-in-out; }
.rs-esc-op.rs-lista .rs-esc-anillo { animation: rs-esc-listo .6s ease-in-out infinite; }
.rs-esc-mano[data-gesto='puno'] > svg { animation: rs-esc-aprieta .25s ease-out; }
@keyframes rs-esc-balanceo { 0%, 100% { transform: translate(-50%, 50%) rotate(-5deg); } 50% { transform: translate(-50%, 50%) rotate(5deg); } }
@keyframes rs-esc-ondas { 0% { transform: scale(.8); opacity: .7; } 70%, 100% { transform: scale(1.5); opacity: 0; } }
@keyframes rs-esc-ondea { 0%, 100% { transform: translateX(-50%) skewX(0) rotate(0); } 50% { transform: translateX(-50%) skewX(-9deg) rotate(4deg); } }
@keyframes rs-esc-cima { 0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(250, 204, 21, .9); } 40% { transform: scale(1.06); } 100% { transform: scale(1); box-shadow: 0 0 0 1.4rem rgba(250, 204, 21, 0); } }
@keyframes rs-esc-entra { 0% { opacity: 0; transform: translateY(14px) scale(.96); } 100% { opacity: 1; transform: none; } }
@keyframes rs-esc-agarre { 0% { transform: scale(1); } 45% { transform: scale(1.06) translateY(-3px); } 100% { transform: scale(1.02); } }
@keyframes rs-esc-destello { 0% { opacity: 0; transform: scale(.3); } 35% { opacity: 1; } 100% { opacity: 0; transform: scale(1.8); } }
@keyframes rs-esc-resbala { 0%, 100% { transform: translateX(0) rotate(0); } 20% { transform: translateX(-6px) rotate(-1.2deg); } 45% { transform: translateX(6px) rotate(1.2deg); } 70% { transform: translateX(-3px); } }
@keyframes rs-esc-listo { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
@keyframes rs-esc-aprieta { 0% { transform: scale(1.35); } 100% { transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .rs-esc-sube, .rs-esc-sube::after, .rs-esc-bandera, .rs-esc-pista.rs-cima, .rs-esc-op, .rs-esc-op.rs-ok::after, .rs-esc-op.rs-lista .rs-esc-anillo, .rs-esc-mano > svg { animation: none !important; } .rs-esc-sube { transform: translate(-50%, 50%); } .rs-esc-bandera { transform: translateX(-50%); } }
@container (max-height: 330px) {
  .rs-esc-pista { width: 2.6rem; }
  .rs-esc-bandera { width: 1.2rem; height: 1.2rem; }
  .rs-esc-riel { top: 1.9rem; bottom: 1rem; }
  .rs-esc-op { min-height: 2.4rem; }
}
`;

export default function EscaladaConocimiento({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  if (!rondasDe(actividad).length) {
    return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas completas configuradas.</p>;
  }
  return (
    <ModoRostro
      actividad={actividad}
      etiqueta="Escalada del conocimiento"
      instruccion={actividad.instruccion || 'Sube a la cima respondiendo bien cada pregunta.'}
      icono={Mountain}
      color={COLOR}
      reglas={[`${maxVidas} vidas`, 'Cámara: mano abierta sobre la respuesta y puño para elegir', 'Tocando: toca la respuesta o usa las teclas 1 a 4']}
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} {...p} />}
    </ModoRostro>
  );
}
